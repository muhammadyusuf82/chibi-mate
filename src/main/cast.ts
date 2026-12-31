import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import {
  BUILT_IN, FIGURE_WHO, MAX_ABOUT, MAX_NAME, MAX_PICTURES, OWN_ID, SLOTS, TEMPERS, VOICES,
  figureOf, is3d, type Card, type CharacterId, type Draft, type OwnId, type OwnSheet, type Persona, type Profile, type Who
} from '../shared/characters'
import { CHARACTERS } from '../shared/settings'
import { JsonStore } from './store'

const MAX_BYTES = 2_000_000

export const profileSchema: z.ZodType<Profile> & z.ZodObject = z.object({
  about: z.string().max(MAX_ABOUT), temper: z.enum(TEMPERS), voice: z.number().int().min(0).max(VOICES - 1)
})
const profilesSchema = z.record(z.string(), profileSchema)
const name = z.string().trim().min(1).max(MAX_NAME).regex(/[\p{L}\p{N}]/u)
const slots = z.object(Object.fromEntries(SLOTS.map(s => [s, z.array(z.number().int().min(0)).max(MAX_PICTURES)])) as Record<(typeof SLOTS)[number], z.ZodArray<z.ZodNumber>>)
const sheetSchema: z.ZodType<OwnSheet> = z.object({ name, count: z.number().int().min(1).max(MAX_PICTURES), slots, version: z.number() })
const isWebp = (b: Uint8Array) => Buffer.from(b.subarray(0, 4)).toString('latin1') === 'RIFF' && Buffer.from(b.subarray(8, 12)).toString('latin1') === 'WEBP'
const draftSchema: z.ZodType<Draft> = z.object({
  name,
  pictures: z.array(z.instanceof(Uint8Array).refine(b => b.length <= MAX_BYTES && isWebp(b), 'not a .webp picture')).min(1).max(MAX_PICTURES),
  slots
}).refine(d => Object.values(d.slots).flat().every(i => i < d.pictures.length), 'a picture that is not there')

export const whoSchema = z.union([z.enum(Object.values(FIGURE_WHO)), z.enum(CHARACTERS), z.string().regex(OWN_ID) as unknown as z.ZodType<OwnId>])
export const ownIdSchema = z.string().regex(OWN_ID) as unknown as z.ZodType<OwnId>

/** Everybody who can live on the desktop: those who came with the program and those the user has made. */
export class Cast {
  #stickers: string
  #dir: string
  #profiles: JsonStore<Record<string, Profile>>
  #changed: Record<string, Profile>
  #own: Map<OwnId, OwnSheet>
  #listeners = new Set<() => void>()

  /** `stickers` has a folder for each character of the program, `dataDir` keeps what the user makes. */
  constructor(stickers: string, dataDir: string) {
    this.#stickers = stickers
    this.#dir = join(dataDir, 'characters')
    this.#profiles = new JsonStore(join(dataDir, 'profiles.json'), profilesSchema, {})
    this.#changed = this.#profiles.read()
    this.#own = this.#load()
  }

  get dir(): string { return this.#dir }

  /** The flat ones. */
  present(): CharacterId[] {
    return [...CHARACTERS.filter(c => existsSync(join(this.#stickers, c))), ...this.#own.keys()]
  }

  persona(who: Who): Persona {
    const own = this.#own.get(who as OwnId)
    const base = own ? { name: { ru: own.name, en: own.name }, about: '', temper: 'normal' as const, voice: 0 } : BUILT_IN[who as keyof typeof BUILT_IN] ?? BUILT_IN['3d']
    return { ...base, ...this.#changed[who] }
  }

  /** Changes with the pictures, so that an edited character is drawn anew. */
  version(who: Who): number { return this.#own.get(who as OwnId)?.version ?? 0 }

  cards(): Card[] {
    return (['3d-robot', ...this.present(), '3d-boy', '3d'] as Who[]).map(who => {
      const { name, ...profile } = this.persona(who)
      const own = this.#own.get(who as OwnId)
      const first = own && (own.slots.calm[0] ?? 0)
      const picture = own ? `/own/${who}/${first}.webp?v=${own.version}` : is3d(who) ? `/character/${figureOf(who)}.webp` : `/stickers/${who}/${who === 'hat' ? 'calm' : 'guard'}.webp`
      return { who, name: name.ru, picture, own: !!own, ...profile }
    })
  }

  setProfile(who: Who, change: Partial<Profile>): void {
    const { name: _, ...now } = this.persona(who)
    this.#changed = { ...this.#changed, [who]: profileSchema.parse({ ...now, ...change }) }
    this.#profiles.write(this.#changed)
    this.#tell()
  }

  /** Makes a character, or replaces the pictures and the name of an existing one. Throws when it cannot be written. */
  save(id: OwnId | null, draft: unknown): OwnId {
    const { name, pictures, slots } = draftSchema.parse(draft)
    if (id && !this.#own.has(id)) throw new Error('No such character')
    const who: OwnId = id ?? `u-${randomBytes(4).toString('hex')}`
    const sheet: OwnSheet = { name, count: pictures.length, slots, version: Date.now() }
    // written aside first: a full disk must not cost the user the old pictures
    const folder = join(this.#dir, who), fresh = `${folder}.new`, old = `${folder}.old`
    rmSync(fresh, { recursive: true, force: true })
    mkdirSync(fresh, { recursive: true })
    pictures.forEach((p, i) => writeFileSync(join(fresh, `${i}.webp`), p))
    writeFileSync(join(fresh, 'character.json'), JSON.stringify(sheet))
    rmSync(old, { recursive: true, force: true })
    if (existsSync(folder)) renameSync(folder, old)
    renameSync(fresh, folder)
    rmSync(old, { recursive: true, force: true })
    this.#own.set(who, sheet)
    this.#tell()
    return who
  }

  remove(id: OwnId): void {
    if (!this.#own.has(id)) return
    rmSync(join(this.#dir, id), { recursive: true, force: true })
    this.#own.delete(id)
    const { [id]: _, ...rest } = this.#changed
    this.#changed = rest
    this.#profiles.write(rest)
    this.#tell()
  }

  onChange(f: () => void): void { this.#listeners.add(f) }

  #tell(): void { for (const f of this.#listeners) f() }

  #load(): Map<OwnId, OwnSheet> {
    const found: [OwnId, OwnSheet][] = []
    let names: string[] = []
    try { names = readdirSync(this.#dir) } catch { /* nobody has been made yet */ }
    // the program was stopped between the two renames: the old pictures are still there
    for (const n of names) if (n.endsWith('.old') && OWN_ID.test(n.slice(0, -4)) && !names.includes(n.slice(0, -4))) {
      try { renameSync(join(this.#dir, n), join(this.#dir, n.slice(0, -4))); names.push(n.slice(0, -4)) } catch (e) { console.error('Character:', e) }
    }
    for (const id of names.filter(n => OWN_ID.test(n))) {
      try {
        const sheet = sheetSchema.parse(JSON.parse(readFileSync(join(this.#dir, id, 'character.json'), 'utf8')))
        for (let i = 0; i < sheet.count; i++) if (!existsSync(join(this.#dir, id, `${i}.webp`))) throw new Error(`${i}.webp is missing`)
        found.push([id as OwnId, sheet])
      } catch (e) {
        console.error(`Character ${id}:`, e) // left on the disk, simply not shown
      }
    }
    return new Map(found.sort((a, b) => a[1].version - b[1].version))
  }
}
