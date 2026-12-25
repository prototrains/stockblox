let previousTask: Promise<unknown> = Promise.resolve()

export function runMemoryHeavy<Result>(
  task: () => Promise<Result>
): Promise<Result> {
  const running = previousTask.then(task)
  previousTask = running.catch(() => null)
  return running
}
