import { config } from "@server/config"
import { backoffDelayMs, delay } from "@server/core/delay"
import { isRecord, readNumber, readString } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { SECOND_MS } from "@shared/time"

const log = createLogger("llm")

const COMPLETION_TIMEOUT_MS = 180 * SECOND_MS
const MAX_ATTEMPTS = 3
const RETRY_BACKOFF = { baseMs: SECOND_MS, maxMs: 12 * SECOND_MS }
const MAX_LOGGED_BODY_CHARS = 200
const REJECTED_KEY_STATUSES = new Set([401, 403])
const ESCAPED_NULL = String.raw`\u0000`

const EVENT_DATA_PREFIX = "data:"
const EVENT_DONE = "[DONE]"

const CANCELLED_MESSAGE = "The generation was cancelled before it finished."
const TRANSPORT_FAILURE_MESSAGE =
  "The model request failed before it completed."
const EMPTY_RESPONSE_MESSAGE = "The model provider returned an empty response."
const UNFINISHED_MESSAGE = "The model request did not complete."

interface LlmCompletionRequest {
  systemPrompt: string
  userPrompt: string
  maxTokens: number
  temperature: number
  timeoutMs?: number
}

interface LlmUsage {
  promptTokens: number | null
  completionTokens: number | null
}

interface LlmCompletionResult {
  content: string
  usage: LlmUsage
  modelId: string
}

interface FailedAttempt {
  outcome: "failed"
  next: "retry" | "next-model" | "stop"
  message: string
}

type CompletionAttempt =
  | { outcome: "completed"; result: LlmCompletionResult }
  | FailedAttempt

interface StreamAccumulator {
  content: string
  usage: LlmUsage
  modelId: string | null
}

export const PRIMARY_MODEL = config.llm.models[0] ?? "unknown"

export class LlmError extends Error {
  override readonly name = "LlmError"
}

export function isLlmConfigured(): boolean {
  return config.llm.apiKey !== null
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.replaceAll(ESCAPED_NULL, "").trim()
  const objectStart = trimmed.indexOf("{")
  const objectEnd = trimmed.lastIndexOf("}")
  if (objectStart === -1 || objectEnd <= objectStart) return null
  try {
    return JSON.parse(trimmed.slice(objectStart, objectEnd + 1))
  } catch {
    return null
  }
}

function completionBody(request: LlmCompletionRequest, model: string): string {
  return JSON.stringify({
    model,
    messages: [
      { role: "system", content: request.systemPrompt },
      { role: "user", content: request.userPrompt },
    ],
    max_tokens: request.maxTokens,
    temperature: request.temperature,
    top_p: 1,
    stream: true,
    stream_options: { include_usage: true },
    ...(config.llm.disableThinking && {
      chat_template_kwargs: { enable_thinking: false },
    }),
  })
}

function deltaContentFrom(choices: unknown): string {
  if (!Array.isArray(choices)) return ""
  const [firstChoice] = choices
  if (!isRecord(firstChoice)) return ""
  const delta = firstChoice["delta"]
  if (!isRecord(delta)) return ""
  const content = delta["content"]
  return typeof content === "string" ? content : ""
}

function consumeEventLine(line: string, accumulator: StreamAccumulator): void {
  if (!line.startsWith(EVENT_DATA_PREFIX)) return
  const data = line.slice(EVENT_DATA_PREFIX.length).trim()
  if (data.length === 0 || data === EVENT_DONE) return
  let payload: unknown
  try {
    payload = JSON.parse(data)
  } catch {
    return
  }
  if (!isRecord(payload)) return

  accumulator.content += deltaContentFrom(payload["choices"])
  const usage = payload["usage"]
  if (isRecord(usage)) {
    accumulator.usage = {
      promptTokens: readNumber(usage["prompt_tokens"]),
      completionTokens: readNumber(usage["completion_tokens"]),
    }
  }
  accumulator.modelId = readString(payload["model"]) ?? accumulator.modelId
}

async function readCompletionStream(
  response: Response,
  model: string
): Promise<LlmCompletionResult | null> {
  if (response.body === null) return null
  const accumulator: StreamAccumulator = {
    content: "",
    usage: { promptTokens: null, completionTokens: null },
    modelId: null,
  }
  const decoder = new TextDecoder()
  let buffer = ""
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) consumeEventLine(line.trimEnd(), accumulator)
  }
  consumeEventLine(buffer.trimEnd(), accumulator)

  if (accumulator.content.length === 0) return null
  return {
    content: accumulator.content,
    usage: accumulator.usage,
    modelId: accumulator.modelId ?? model,
  }
}

function failedAttempt(
  message: string,
  next: FailedAttempt["next"]
): FailedAttempt {
  return { outcome: "failed", next, message }
}

function nextStepAfterStatus(status: number): FailedAttempt["next"] {
  if (REJECTED_KEY_STATUSES.has(status)) return "stop"
  return status === 429 || status >= 500 ? "retry" : "next-model"
}

async function attemptCompletion(
  request: LlmCompletionRequest,
  model: string,
  apiKey: string,
  signal: AbortSignal
): Promise<CompletionAttempt> {
  const startedAt = Date.now()
  const timeout = AbortSignal.timeout(
    request.timeoutMs ?? COMPLETION_TIMEOUT_MS
  )
  try {
    const response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: completionBody(request, model),
      signal: AbortSignal.any([timeout, signal]),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => "")
      log.warn("The model provider rejected a completion request", {
        model,
        status: response.status,
        body: body.slice(0, MAX_LOGGED_BODY_CHARS),
      })
      return failedAttempt(
        `The model provider returned an error (${response.status}).`,
        nextStepAfterStatus(response.status)
      )
    }

    const result = await readCompletionStream(response, model)
    if (result === null) {
      return failedAttempt(EMPTY_RESPONSE_MESSAGE, "retry")
    }
    log.debug("A completion finished", {
      model: result.modelId,
      durationMs: Date.now() - startedAt,
      completionTokens: result.usage.completionTokens,
    })
    return { outcome: "completed", result }
  } catch (error) {
    if (signal.aborted) return failedAttempt(CANCELLED_MESSAGE, "stop")
    log.warn("A completion request failed before it produced a response", {
      model,
      error,
    })
    return failedAttempt(
      TRANSPORT_FAILURE_MESSAGE,
      timeout.aborted ? "next-model" : "retry"
    )
  }
}

export async function completeLlmChat(
  request: LlmCompletionRequest,
  signal: AbortSignal
): Promise<LlmCompletionResult> {
  const apiKey = config.llm.apiKey
  if (apiKey === null) {
    throw new LlmError("The model provider is not configured.")
  }
  let lastMessage = UNFINISHED_MESSAGE

  for (const model of config.llm.models) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const attempted = await attemptCompletion(request, model, apiKey, signal)
      if (attempted.outcome === "completed") return attempted.result
      lastMessage = attempted.message
      if (attempted.next === "stop") throw new LlmError(lastMessage)
      if (attempted.next === "next-model" || attempt === MAX_ATTEMPTS) break
      await delay(backoffDelayMs(attempt, RETRY_BACKOFF), signal)
      if (signal.aborted) throw new LlmError(CANCELLED_MESSAGE)
    }
  }

  throw new LlmError(lastMessage)
}
