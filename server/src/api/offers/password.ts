import { runMemoryHeavy } from "@server/core/memory-heavy"

export async function hashOfferPassword(password: string): Promise<string> {
  return runMemoryHeavy(() =>
    Bun.password.hash(password, { algorithm: "argon2id" })
  )
}

export async function verifyOfferPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  try {
    return await runMemoryHeavy(() =>
      Bun.password.verify(password, passwordHash)
    )
  } catch {
    return false
  }
}
