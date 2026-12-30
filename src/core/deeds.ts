import type { Permission } from '../shared/settings'
import type { Lang } from '../shared/types'
import type { Sum } from './calc'
import type { MediaAct, SystemAct } from './intents'
import type { ReplyKey } from './replies'
import { siteOf } from './sites'

/**
 * Everything the character can do with the computer. Nothing here deletes, sends, buys or types:
 * what the AI reads on the internet may try to talk it into something, so there must be nothing worth it.
 */
export interface PcPort {
  allowed(p: Permission): boolean
  openApp(name: string): Promise<'opened' | 'not-found'>
  /** Always the front page over https; `host` comes from siteOf. */
  openSite(host: string): Promise<void>
  /** Starts the first video found, or shows what was found. */
  playVideo(query: string): Promise<'playing' | 'results'>
  searchWeb(query: string): Promise<void>
  /** Shows the sum on the Windows calculator. */
  showSum(keys: string[]): void
  media(act: MediaAct): Promise<void>
  system(act: SystemAct): Promise<void>
}

export type Deed =
  | { kind: 'openApp'; name: string }
  | { kind: 'play'; query: string }
  | { kind: 'search'; query: string }
  | { kind: 'media'; act: MediaAct }
  | { kind: 'system'; act: SystemAct }
  | ({ kind: 'calc' } & Sum)

/** What came of it: which answer to give, and with what. */
export interface Outcome { key: ReplyKey; vars: Record<string, string>; ok: boolean }

const NAMES: Record<Permission, Record<Lang, string>> = {
  programs: { ru: 'открывать программы', en: 'open programs' }, sites: { ru: 'открывать сайты', en: 'open websites' },
  media: { ru: 'управлять звуком и музыкой', en: 'control sound and music' }, system: { ru: 'трогать окна и экран', en: 'touch the windows and the screen' },
  internet: { ru: 'искать в интернете', en: 'search the internet' }
}

/** The only way to the computer, for spoken commands and for the AI alike. */
export async function perform(d: Deed, pc: PcPort, lang: Lang): Promise<Outcome> {
  const done = (key: ReplyKey, vars: Record<string, string> = {}): Outcome => ({ key, vars, ok: true })
  const denied = (p: Permission): Outcome => ({ key: 'notAllowed', vars: { what: NAMES[p][lang] }, ok: false })
  try {
    switch (d.kind) {
      case 'openApp': {
        const site = siteOf(d.name)
        if (pc.allowed('programs')) {
          if (await pc.openApp(d.name) === 'opened') return done('opened', { name: d.name })
          if (!site) return { key: 'appNotFound', vars: { name: d.name }, ok: false }
        } else if (!site) return denied('programs')
        if (!pc.allowed('sites')) return denied('sites')
        await pc.openSite(site)
        return done('opened', { name: d.name })
      }
      case 'play':
        if (!pc.allowed('sites')) return denied('sites')
        return done(await pc.playVideo(d.query) === 'playing' ? 'playing' : 'videosFound', { name: d.query })
      case 'search':
        if (!pc.allowed('sites')) return denied('sites')
        await pc.searchWeb(d.query)
        return done('searchOpened', { name: d.query })
      case 'media':
        if (!pc.allowed('media')) return denied('media')
        await pc.media(d.act)
        return typeof d.act === 'number' ? done('volumeSet', { count: String(d.act) }) : done('mediaDone')
      case 'system':
        if (!pc.allowed('system')) return denied('system')
        await pc.system(d.act)
        return done(d.act)
      case 'calc': {
        if (d.value === null) return { key: 'calcImpossible', vars: {}, ok: false }
        // without the permission it still knows the answer, only the window stays closed
        if (d.keys && pc.allowed('programs')) pc.showSum(d.keys)
        return sumOutcome(d.value, lang)
      }
    }
  } catch (e) {
    console.error('Deed:', d.kind, e)
    return { key: 'deedFailed', vars: {}, ok: false }
  }
}

function sumOutcome(value: number, lang: Lang): Outcome {
  const rounded = Number(value.toFixed(Math.abs(value) < 1 ? 6 : 4))
  const result = new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 6, useGrouping: false }).format(rounded)
  return { key: rounded === value ? 'calculated' : 'calculatedRoughly', vars: { result }, ok: true }
}
