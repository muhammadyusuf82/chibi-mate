import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AiPort } from '../../src/core/brain'
import { toolbox, type Toolbox } from '../../src/core/tools'
import type { Deed } from '../../src/core/deeds'
import { Assistant } from '../../src/main/ai/assistant'
import { UsageMeter, usageSchema } from '../../src/main/ai/usage'
import { DEFAULT_SETTINGS, JsonStore } from '../../src/main/store'
import { providerOf, type ModelId } from '../../src/shared/models'

type Ask = Parameters<AiPort['ask']>[0]
export type Respond = () => Response | Promise<Response>

const noTools: Toolbox = { specs: [], web: false, use: async () => 'Not done.' }
/** Real tools with a pretended computer. */
export function tools(web = true) {
  const deeds: Deed[] = []
  const box = toolbox({ perform: async d => { deeds.push(d); return { key: 'playing', vars: {}, ok: true } }, startTimer: () => {}, cancelTimers: () => 0, switchModel: () => 'Done.' }, web, () => {})
  return { box, deeds }
}

export const question = (o: Partial<Ask> = {}): Ask => ({ text: 'Почему?', lang: 'ru', mood: 'neutral', name: { ru: 'Мейт', en: 'Mate' }, about: '', history: [], tools: noTools, ...o })

/** An assistant with one key, for the provider of the chosen model, and a network that answers as told. */
export function assistant(respond: Respond, o: { key: string | null; model: ModelId; limit?: number }) {
  let now = new Date(2026, 11, 29, 12).getTime()
  const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => respond())
  const usage = new UsageMeter(new JsonStore(join(mkdtempSync(join(tmpdir(), 'mate-ai-')), 'u.json'), usageSchema, { day: '', tokens: 0 }), () => now)
  const ai = new Assistant({
    getKey: p => (p === providerOf(o.model) ? o.key : null), usage, fetch: fetch as typeof globalThis.fetch, retryDelay: 1, now: () => now,
    getSettings: () => ({ ...DEFAULT_SETTINGS, model: o.model, dailyTokenLimit: o.limit ?? 200_000 })
  })
  const seen: string[] = []
  const ask = (q: Partial<Ask> = {}, signal = new AbortController().signal) => ai.ask(question(q), d => seen.push(d), signal)
  const sent = (n: number) => JSON.parse(String(fetch.mock.calls[n]![1]!.body))
  return { sent, ask, fetch, usage, seen, nextDay: () => { now += 86_400_000 } }
}

/** A stream of server-sent events, cut into pieces at awkward places. */
export function stream(events: (object | string)[], o: { cut?: boolean; chunk?: number } = {}): Response {
  const text = events.map(e => `event: x\r\ndata: ${typeof e === 'string' ? e : JSON.stringify(e)}\r\n\r\n`).join('')
  const bytes = new TextEncoder().encode(text)
  const size = o.chunk ?? 7
  return new Response(new ReadableStream({
    async start(c) {
      for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size))
      if (!o.cut) return c.close()
      await new Promise(f => setTimeout(f, 20))
      c.error(new TypeError('terminated'))
    }
  }), { headers: { 'content-type': 'text/event-stream' } })
}
export const failure = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
/** One response after another. */
export function inTurn(...all: Response[]): Respond {
  return () => all.shift() ?? failure(500, {})
}
