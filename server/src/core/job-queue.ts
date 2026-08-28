import { createLogger } from "@server/core/logger"

const log = createLogger("job-queue")

type JobTask = (signal: AbortSignal) => Promise<void>

interface KeyedJobQueueOptions {
  concurrency: number
  timeoutMs: number
}

interface WaitingJob {
  key: string
  task: JobTask
  release: () => void
}

export class KeyedJobQueue {
  readonly #concurrency: number
  readonly #timeoutMs: number
  readonly #active = new Map<string, Promise<void>>()
  readonly #waiting: WaitingJob[] = []
  #running = 0

  constructor(options: KeyedJobQueueOptions) {
    this.#concurrency = options.concurrency
    this.#timeoutMs = options.timeoutMs
  }

  isActive(key: string): boolean {
    return this.#active.has(key)
  }

  enqueue(key: string, task: JobTask): Promise<void> {
    const active = this.#active.get(key)
    if (active !== undefined) return active
    const { promise, resolve } = Promise.withResolvers<void>()
    this.#active.set(key, promise)
    this.#waiting.push({
      key,
      task,
      release: () => {
        resolve()
      },
    })
    this.#startWaitingJobs()
    return promise
  }

  runNested(
    key: string,
    parentSignal: AbortSignal,
    task: JobTask
  ): Promise<void> {
    const active = this.#active.get(key)
    if (active === undefined) {
      const running = this.#runTask(key, task, parentSignal)
      this.#active.set(key, running)
      return running
    }
    const adopted = this.#takeWaitingJob(key)
    if (adopted !== null) {
      void this.#runTask(key, adopted.task, parentSignal).finally(
        adopted.release
      )
    }
    return active
  }

  #takeWaitingJob(key: string): WaitingJob | null {
    const index = this.#waiting.findIndex((job) => job.key === key)
    if (index === -1) return null
    const [job] = this.#waiting.splice(index, 1)
    return job ?? null
  }

  #startWaitingJobs(): void {
    while (this.#running < this.#concurrency) {
      const job = this.#waiting.shift()
      if (job === undefined) return
      this.#running += 1
      void this.#runTask(job.key, job.task, null).finally(() => {
        this.#running -= 1
        job.release()
        this.#startWaitingJobs()
      })
    }
  }

  async #runTask(
    key: string,
    task: JobTask,
    parentSignal: AbortSignal | null
  ): Promise<void> {
    const controller = new AbortController()
    const abortJob = (): void => {
      controller.abort()
    }
    const deadline = setTimeout(abortJob, this.#timeoutMs)
    parentSignal?.addEventListener("abort", abortJob, { once: true })
    try {
      await task(controller.signal)
    } catch (error) {
      log.error("A queued job failed unexpectedly", { key, error })
    } finally {
      clearTimeout(deadline)
      parentSignal?.removeEventListener("abort", abortJob)
      this.#active.delete(key)
    }
  }
}
