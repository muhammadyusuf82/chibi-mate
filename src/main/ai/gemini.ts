import type { AiFailure } from '../../core/brain'
import type { Ask, Offer, OpenDialogue, ToolCall } from './assistant'
import { askOverHttp, type Step } from './http'
import { momentLine, personaFor } from './persona'

const toolsOf = ({ specs, web }: Offer): object[] => [
  ...specs.map(({ name, description, parameters: { additionalProperties: _, ...parameters } }) => ({ type: 'function', name, description, parameters })),
  ...(web ? [{ type: 'google_search' }] : [])
]

type GeminiStep = Record<string, any> & { type: string }

/** The stream brings a step in pieces, and it has to go back whole, signatures included. */
class Steps {
  #all = new Map<number, { step: GeminiStep; json: string }>()

  start(index: number, step: GeminiStep): void { this.#all.set(index, { step: { ...step }, json: '' }) }

  add(index: number, { type, ...d }: Record<string, any>): void {
    const at = this.#all.get(index)
    if (!at) return
    if (type === 'arguments_delta') at.json += d.arguments ?? ''
    else if (type === 'text') {
      const last = at.step.content?.at(-1)
      if (last?.type === 'text') last.text += d.text
      else at.step.content = [...(at.step.content ?? []), { type: 'text', text: d.text }]
    } else if (type === 'thought_summary') at.step.summary = [...(at.step.summary ?? []), d.content]
    else Object.assign(at.step, d)
  }

  finish(): GeminiStep[] {
    return [...this.#all].sort(([a], [b]) => a - b).map(([, { step, json }]) => {
      if (!json) return step
      try { return { ...step, arguments: JSON.parse(json) } } catch { return step }
    })
  }
}

export const gemini: OpenDialogue = (r, model, offer) => {
  const tools = toolsOf(offer)
  const system = `${personaFor('gemini', r, { hands: offer.specs.length > 0, web: offer.web })}\n\n${momentLine(r.mood)}`
  const question = withHistory(r)
  const since: object[] = []
  return {
    give: results => { since.push(...results.map(({ call, text }) => ({ type: 'function_result', name: call.name, call_id: call.id, result: [{ type: 'text', text }] }))) },
    async round(c) {
      const steps = new Steps()
      const onEvent = (e: any): Step => {
        switch (e.event_type) {
          case 'step.start':
            steps.start(e.index, e.step)
            if (e.step.type !== 'model_output') c.onPause()
            return null
          case 'step.delta':
            steps.add(e.index, e.delta)
            return e.delta.type === 'text' ? { text: e.delta.text } : null
          case 'error': return { end: { ok: false, reason: reasonOf(0, JSON.stringify(e.error)) } }
          case 'interaction.completed': {
            const u = e.interaction.usage
            if (u) {
              c.spent.input = u.total_input_tokens ?? c.spent.input
              c.spent.output = (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0)
            }
            return { end: e.interaction.status === 'failed' ? { ok: false, reason: 'failed' } : { ok: true } }
          }
          default: return null
        }
      }
      const end = await askOverHttp({
        url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
        headers: { 'x-goog-api-key': c.apiKey },
        body: {
          model,
          system_instruction: system,
          input: since.length ? [{ type: 'user_input', content: [{ type: 'text', text: question }] }, ...since] : question,
          ...(tools.length > 0 && { tools }),
          generation_config: { thinking_level: 'low', max_output_tokens: 4000 },
          stream: true,
          store: false
        },
        onEvent, reasonOf
      }, c)
      if (!end.ok) return end
      const all = steps.finish()
      since.push(...all)
      const calls: ToolCall[] = all.flatMap(s => (s.type === 'function_call' ? [{ id: s.id, name: s.name, args: s.arguments }] : []))
      return { ok: true, calls, searched: all.some(s => s.type === 'google_search_call') }
    }
  }
}

/**
 * Gemini wants its own turns back together with its signed thoughts, and an answer from the cache or from
 * another AI has none. So the earlier conversation goes along as plain text.
 */
function withHistory(r: Ask): string {
  if (r.history.length === 0) return r.text
  const said = r.history.map(t => `${t.role === 'user' ? 'User' : 'You'}: ${t.text}`).join('\n')
  return `Earlier in this conversation:\n${said}\n\nNow the user says:\n${r.text}`
}

/** Goes by the text: the live service answers a wrong key with code 400, and wraps some errors differently than documented. */
function reasonOf(status: number, body: string): AiFailure {
  if (/location is not supported/i.test(body)) return 'region'
  if (/API_KEY_INVALID|API key not valid/i.test(body)) return 'bad-key'
  if (status === 402 || /payment_required|failed_precondition/i.test(body)) return 'no-credit'
  if (status === 401 || status === 403 || /"(authentication|permission_denied)"/.test(body)) return 'bad-key'
  // "limit: 0" is how a free key learns that the model is for paying accounts only
  if (status === 404 || /model_not_found|limit: 0\b/.test(body)) return 'no-model'
  if (/quota_exceeded|PerDay/.test(body)) return 'quota'
  if (status === 429 || /rate_limit_exceeded|too_many_requests/.test(body)) return 'rate-limit'
  if (/"(safety|recitation|language|prohibited_content|spii|blocklist|content_blocked)"/.test(body)) return 'refused'
  return 'failed'
}
