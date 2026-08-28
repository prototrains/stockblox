import type { TSchema } from "@sinclair/typebox"
import { TypeCompiler, type TypeCheck } from "@sinclair/typebox/compiler"

export function lazyChecker<Schema extends TSchema>(
  schema: Schema
): () => TypeCheck<Schema> {
  let compiled: TypeCheck<Schema> | null = null
  return function resolveChecker() {
    compiled ??= TypeCompiler.Compile(schema)
    return compiled
  }
}
