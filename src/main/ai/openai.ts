import type { AiFailure } from '../../core/brain'
import type { Offer, OpenDialogue, ToolCall } from './assistant'
import { askOverHttp, type Step } from './http'
import { momentLine, personaFor } from './persona'

const toolsOf = ({ specs, web }: Offer): object[] => [
  ...specs.map(s => ({ type: 'function', ...s, strict: true })),
  ...(web ? [{ type: 'web_search', search_context_size: 'low' }] : [])
]

/** What the AI wrote as arguments; the toolbox tells it when they make no sense. */
function parsed(json: string): unknown {
  try { return JSON.parse(json) } catch { return null }
}

export const openAi: OpenDialogue = (r, model, offer) => {
  const tools = toolsOf(offer)
  const input: object[] = [
    ...r.history.map(t => ({ role: t.role, content: t.text })),
    { role: 'user', content: r.text },
    { role: 'developer', content: momentLine(r.mood) }
  ]
  return {
    give: results => { input.push(...results.map(({ call, text }) => ({ type: 'function_call_output', call_id: call.id, output: text }))) },
    async round(c) {
      let refused = false, searched = false
      const calls: ToolCall[] = [], output: object[] = []
      const count = (u?: { input_tokens: number; output_tokens: number }) => {
        if (u) { c.spent.input = u.input_tokens; c.spent.output = u.output_tokens }
      }
      const onEvent = (e: any): Step => {
        switch (e.type) {
          case 'response.output_text.delta': return { text: e.delta }
          case 'response.refusal.delta': refused = true; return null
          case 'response.output_item.done':
            output.push(e.item)
            if (e.item.type === 'function_call') calls.push({ id: e.item.call_id, name: e.item.name, args: parsed(e.item.arguments) })
            else if (e.item.type === 'web_search_call') searched = true
            if (e.item.type !== 'message') c.onPause()
            return null
          case 'response.completed':
            count(e.response.usage)
            return { end: refused ? { ok: false, reason: 'refused' } : { ok: true } }
          case 'response.incomplete': // too long: what has been said is still an answer
            count(e.response.usage)
            calls.length = 0
            return { end: e.response.incomplete_details?.reason === 'content_filter' ? { ok: false, reason: 'refused' } : { ok: true } }
          case 'response.failed': return { end: { ok: false, reason: reasonOf(0, e.response.error?.code ?? '') } }
          case 'error': return { end: { ok: false, reason: reasonOf(0, JSON.stringify(e)) } }
          default: return null
        }
      }
      const end = await askOverHttp({
        url: 'https://api.openai.com/v1/responses',
        headers: { authorization: `Bearer ${c.apiKey}` },
        body: {
          model,
          instructions: personaFor('openai', r, { hands: offer.specs.length > 0, web: offer.web }),
          input,
          ...(tools.length > 0 && { tools }),
          ...(offer.web && { max_tool_calls: 3 }),
          reasoning: { effort: 'low' },
          max_output_tokens: 4000,
          stream: true,
          store: false
        },
        onEvent, reasonOf
      }, c)
      if (!end.ok) return end
      input.push(...output) // nothing is stored there, so all of it goes back, thoughts included
      return { ok: true, calls, searched }
    }
  }
}

function reasonOf(status: number, body: string): AiFailure {
  if (/unsupported_country/.test(body)) return 'region'
  if (/insufficient_quota|credit_balance_exhausted|(spend|usage)_limit_exceeded/.test(body)) return 'no-credit'
  if (/model_not_found/.test(body)) return 'no-model'
  if (status === 401 || status === 403) return 'bad-key'
  if (status === 429 || /rate_limit|slow_down/.test(body)) return 'rate-limit'
  return 'failed'
}
