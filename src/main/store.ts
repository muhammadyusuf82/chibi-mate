import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'
import type { Settings } from '../shared/settings'
import { MODEL_IDS } from '../shared/types'

export type { Settings }

export const settingsSchema: z.ZodType<Settings> & z.ZodObject = z.object({
  model: z.enum(MODEL_IDS),
  quiet: z.boolean(),
  dailyTokenLimit: z.number().int().min(0).max(100_000_000),
  micDeviceId: z.string().max(500).nullable()
})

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

/** The user's settings: one copy for the menu, the voice commands and the settings window. */
export class Preferences {
  #store: JsonStore<Settings>
  #value: Settings
  #listeners = new Set<(s: Settings) => void>()

  constructor(store: JsonStore<Settings>) {
    this.#store = store
    this.#value = store.read()
  }

  get(): Settings { return this.#value }

  set(change: Partial<Settings>): void {
    this.#value = settingsSchema.parse({ ...this.#value, ...change })
    this.#store.write(this.#value)
    for (const f of this.#listeners) f(this.#value)
  }

  onChange(f: (s: Settings) => void): () => void {
    this.#listeners.add(f)
    return () => this.#listeners.delete(f)
  }
}
