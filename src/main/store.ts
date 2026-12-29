import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'
import { MODEL_IDS } from '../shared/types'

export const settingsSchema = z.object({
  model: z.enum(MODEL_IDS),
  quiet: z.boolean(),
  dailyTokenLimit: z.number().int().min(0).max(100_000_000),
  micDeviceId: z.string().max(500).nullable()
})
export type Settings = z.infer<typeof settingsSchema>

export const DEFAULT_SETTINGS: Settings = { model: 'claude-haiku-5-5', quiet: false, dailyTokenLimit: 200_000, micDeviceId: null }

/** A small JSON file. A damaged one is set aside as *.broken and replaced by the fallback. */
export class JsonStore<T> {
  #path: string
  #schema: z.ZodType<T>
  #fallback: T

  constructor(path: string, schema: z.ZodType<T>, fallback: T) {
    this.#path = path
    this.#schema = schema
    this.#fallback = fallback
  }

  read(): T {
    let text: string
    try {
      text = readFileSync(this.#path, 'utf8')
    } catch {
      return this.#fallback
    }
    try {
      return this.#schema.parse(JSON.parse(text))
    } catch {
      renameSync(this.#path, `${this.#path}.broken`)
      return this.#fallback
    }
  }

  /** Written aside and renamed, so a crash never leaves half a file. */
  write(value: T): void {
    mkdirSync(dirname(this.#path), { recursive: true })
    const tmp = `${this.#path}.tmp`
    writeFileSync(tmp, JSON.stringify(value))
    renameSync(tmp, this.#path)
  }
}
