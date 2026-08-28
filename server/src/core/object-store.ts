import { config } from "@server/config"

const objectStore = config.objectStore

const bucket =
  objectStore === null
    ? null
    : new Bun.S3Client({
        endpoint: objectStore.endpoint,
        accessKeyId: objectStore.accessKeyId,
        secretAccessKey: objectStore.secretAccessKey,
        bucket: objectStore.bucket,
      })

export const objectStoreEnabled = bucket !== null

export async function storeObject(
  key: string,
  bytes: Uint8Array,
  contentType: string
): Promise<void> {
  if (bucket === null) return
  const object = bucket.file(key)
  if (await object.exists()) return
  await object.write(bytes, { type: contentType })
}

export function publicObjectUrl(key: string): string | null {
  if (objectStore === null) return null
  return `${objectStore.publicBaseUrl}/${key}`
}
