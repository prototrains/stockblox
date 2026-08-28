export async function hashOfferPassword(password: string): Promise<string> {
  return Bun.password.hash(password, { algorithm: "argon2id" })
}

export async function verifyOfferPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  try {
    return await Bun.password.verify(password, passwordHash)
  } catch {
    return false
  }
}
