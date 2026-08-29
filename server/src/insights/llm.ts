import { config } from "@server/config"
import { backoffDelayMs, delay } from "@server/core/delay"
import { isRecord, readNumber, readString } from "@server/core/guards"
import { createLogger } from "@server/core/logger"
import { SECOND_MS } from "@shared/time"

const log = createLogger("llm")

const COMPLETION_TIMEOUT_MS = 180 * SECOND_MS
const MAX_ATTEMPTS = 5
const RETRY_BACKOFF = { baseMs: SECOND_MS, maxMs: 12 * SECOND_MS }
const MAX_LOGGED_BODY_CHARS = 200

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

type CompletionAttempt =
  | { outcome: "completed"; result: LlmCompletionResult }
  | { outcome: "failed"; retryable: boolean; message: string }

interface StreamAccumulator {
  content: string
  usage: LlmUsage
  modelId: string | null
}

export function isLlmConfigured(): boolean {
  return config.llm.apiKey !== null
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim()
  const objectStart = trimmed.indexOf("{")
  const objectEnd = trimmed.lastIndexOf("}")
  if (objectStart === -1 || objectEnd <= objectStart) return null
  try {
    return JSON.parse(trimmed.slice(objectStart, objectEnd + 1))
  } catch {
    return null
  }
}

function completionBody(request: LlmCompletionRequest): string {
  return JSON.stringify({
    model: config.llm.model,
    messages: [
      { role: "system", content: request.systemPrompt },
      { role: "user", content: request.userPrompt },
    ],
    max_tokens: request.maxTokens,
    temperature: request.temperature,
    top_p: 1,
    stream: true,
    stream_options: { include_usage: true },
    response_format: { type: "json_object" },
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
  response: Response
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
    modelId: accumulator.modelId ?? config.llm.model,
  }
}

async function attemptCompletion(
  request: LlmCompletionRequest,
  apiKey: string,
  signal: AbortSignal
): Promise<CompletionAttempt> {
  const startedAt = Date.now()
  try {
    const response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: completionBody(request),
      signal: AbortSignal.any([
        AbortSignal.timeout(request.timeoutMs ?? COMPLETION_TIMEOUT_MS),
        signal,
      ]),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => "")
      log.warn("The model provider rejected a completion request", {
        status: response.status,
        body: body.slice(0, MAX_LOGGED_BODY_CHARS),
      })
      return {
        outcome: "failed",
        retryable: response.status === 429 || response.status >= 500,
        message: `The model provider returned an error (${response.status}).`,
      }
    }

    const result = await readCompletionStream(response)
    if (result === null) {
      return {
        outcome: "failed",
        retryable: true,
        message: EMPTY_RESPONSE_MESSAGE,
      }
    }
    log.debug("A completion finished", {
      model: result.modelId,
      durationMs: Date.now() - startedAt,
      completionTokens: result.usage.completionTokens,
    })
    return { outcome: "completed", result }
  } catch (error) {
    if (signal.aborted) {
      return { outcome: "failed", retryable: false, message: CANCELLED_MESSAGE }
    }
    log.warn("A completion request failed before it produced a response", {
      error,
    })
    return {
      outcome: "failed",
      retryable: true,
      message: TRANSPORT_FAILURE_MESSAGE,
    }
  }
}

export async function completeLlmChat(
  request: LlmCompletionRequest,
  signal: AbortSignal
): Promise<LlmCompletionResult> {
  const apiKey = config.llm.apiKey
  if (apiKey === null) {
    throw new Error("The model provider is not configured.")
  }
  let lastMessage = UNFINISHED_MESSAGE

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const attempted = await attemptCompletion(request, apiKey, signal)
    if (attempted.outcome === "completed") return attempted.result
    lastMessage = attempted.message
    if (!attempted.retryable || attempt === MAX_ATTEMPTS) break
    await delay(backoffDelayMs(attempt, RETRY_BACKOFF), signal)
    if (signal.aborted) {
      lastMessage = CANCELLED_MESSAGE
      break
    }
  }

  throw new Error(lastMessage)
}
