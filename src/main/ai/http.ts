import type { AiFailure, AiResult } from '../../core/brain'
import type { Call } from './assistant'

/** What one event of the stream means: a piece of text, the end, or nothing of interest. */
export type Step = { text: string } | { end: AiResult } | null

export interface Endpoint {
  url: string
  headers: Record<string, string>
  body: object
  onEvent(e: any): Step
  /** `body` is the raw text of the refusal; it may quote the key, so only the reason goes further. */
  reasonOf(status: number, body: string): AiFailure
}

const TIMEOUT = 60_000

/** Sends one question and reads the answer as it is being written. */
export async function askOverHttp(at: Endpoint, c: Call): Promise<AiResult> {
  const signal = AbortSignal.any([c.signal, AbortSignal.timeout(TIMEOUT)])
  const body = JSON.stringify(at.body)
  const send = () => c.fetch(at.url, {
    method: 'POST', headers: { 'content-type': 'application/json', ...at.headers }, body, signal,
    redirect: 'error' // the key must not follow a redirect
  })
  try {
    let res = await send().catch(e => { if (signal.aborted) throw e; return null })
    if (!res || res.status >= 500) { // overloaded servers and short network failures often pass at once
      await res?.body?.cancel()
      await new Promise(f => setTimeout(f, c.retryDelay))
      signal.throwIfAborted()
      res = await send()
    }
    if (!res.ok) return { ok: false, reason: at.reasonOf(res.status, await res.text()) }

    c.spent.input = Math.ceil(body.length / 3) // until the exact number arrives with the last event
    let text = ''
    for await (const e of events(res.body!)) {
      const step = at.onEvent(e)
      if (!step) continue
      if ('end' in step) return step.end.ok ? { ok: true, text } : step.end
      text += step.text
      c.onText(step.text)
    }
    return { ok: false, reason: 'offline' } // the stream stopped before the answer did
  } catch {
    return { ok: false, reason: c.signal.aborted ? 'failed' : 'offline' }
  }
}

/** The JSON payloads of a server-sent event stream. */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const chunk of body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n')
    rest = lines.pop()!
    for (const line of lines) {
      const data = /^data:\s*(\{.*\})\s*$/.exec(line)?.[1] // anything else is a name, a blank line or [DONE]
      if (data) yield JSON.parse(data)
    }
  }
}
