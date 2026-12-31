import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'
import { OWN_ID, type CharacterId } from '../shared/characters'
import { CHARACTERS, FIGURES, LOOKS, PERMISSIONS, type Allow, type Settings } from '../shared/settings'
import { MODEL_IDS } from '../shared/models'

export type { Settings }

const allowSchema = z.object(Object.fromEntries(PERMISSIONS.map(p => [p, z.boolean()])) as Record<keyof Allow, z.ZodBoolean>).strict()
export const settingsSchema: z.ZodType<Settings> & z.ZodObject = z.object({
  model: z.enum(MODEL_IDS),
  quiet: z.boolean(),
  dailyTokenLimit: z.number().int().min(0).max(100_000_000),
  micDeviceId: z.string().max(500).nullable(),
  look: z.enum(LOOKS),
  character: z.union([z.enum(CHARACTERS), z.string().regex(OWN_ID)]) as unknown as z.ZodType<CharacterId>,
  figure: z.enum(FIGURES),
  allow: allowSchema,
  metRobot: z.boolean()
})

export const DEFAULT_SETTINGS: Settings = {
  model: 'claude-haiku-5-5', quiet: false, dailyTokenLimit: 200_000, micDeviceId: null, look: '3d', character: 'hat', figure: 'robot', metRobot: true,
  // looking into the windows and locking the computer are for the user to switch on
  allow: { programs: true, sites: true, media: true, system: false, internet: true }
}

/** The new main character shows itself once to those who already had another one. */
const NEW_FACE: Partial<Settings> = { look: '3d', figure: 'robot' }

/** A file written by an older version lacks the newer settings; that is no reason to lose the rest. */
export const settingsFileSchema: z.ZodType<Settings> = z.preprocess(
  v => (v && typeof v === 'object'
    ? { ...DEFAULT_SETTINGS, ...v, ...(!('metRobot' in v) && NEW_FACE), allow: { ...DEFAULT_SETTINGS.allow, ...(v as Partial<Settings>).allow } } : v), settingsSchema)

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
      try { renameSync(this.#path, `${this.#path}.broken`) } catch (e) { console.error('Damaged file:', e) }
      return this.#fallback
    }
  }

  /**
   * Written aside and renamed, so a crash never leaves half a file. A file held by an antivirus or a backup
   * program is no reason to stop working: the value stays in memory and goes to disk with the next change.
   */
  write(value: T): void {
    const tmp = `${this.#path}.tmp`
    try {
      mkdirSync(dirname(this.#path), { recursive: true })
      writeFileSync(tmp, JSON.stringify(value))
      try { renameSync(tmp, this.#path) } catch { renameSync(tmp, this.#path) }
    } catch (e) {
      console.error('Not saved:', e)
    }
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
