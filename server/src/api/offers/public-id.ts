const PUBLIC_ID_ALPHABET =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

const PUBLIC_ID_LENGTH = 14

const BYTE_RANGE = 256

const UNBIASED_BYTE_CEILING =
  BYTE_RANGE - (BYTE_RANGE % PUBLIC_ID_ALPHABET.length)

export const PUBLIC_ID_PATTERN = `^[0-9A-Za-z]{${PUBLIC_ID_LENGTH}}$`

export function generateOfferPublicId(): string {
  let publicId = ""
  while (publicId.length < PUBLIC_ID_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(PUBLIC_ID_LENGTH))
    for (const byte of bytes) {
      if (byte >= UNBIASED_BYTE_CEILING) continue
      const character = PUBLIC_ID_ALPHABET[byte % PUBLIC_ID_ALPHABET.length]
      if (character === undefined) continue
      publicId += character
      if (publicId.length === PUBLIC_ID_LENGTH) break
    }
  }
  return publicId
}
