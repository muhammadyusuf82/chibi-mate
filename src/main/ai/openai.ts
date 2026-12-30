import type { AiFailure } from '../../core/brain'
import type { AskProvider } from './assistant'
import { askOverHttp, type Step } from './http'
import { moodLine, personaFor } from './persona'

export const askOpenAi: AskProvider = (r, c) => {
  let refused = false
  const count = (u?: { input_tokens: number; output_tokens: number }) => {
    if (u) { c.spent.input = u.input_tokens; c.spent.output = u.output_tokens }
  }
  const onEvent = (e: any): Step => {
    switch (e.type) {
      case 'response.output_text.delta': return { text: e.delta }
      case 'response.refusal.delta': refused = true; return null
      case 'response.completed':
        count(e.response.usage)
        return { end: refused ? { ok: false, reason: 'refused' } : { ok: true, text: '' } }
      case 'response.incomplete': // too long: what has been said is still an answer
        count(e.response.usage)
        return { end: e.response.incomplete_details?.reason === 'content_filter' ? { ok: false, reason: 'refused' } : { ok: true, text: '' } }
      case 'response.failed': return { end: { ok: false, reason: reasonOf(0, e.response.error?.code ?? '') } }
      case 'error': return { end: { ok: false, reason: reasonOf(0, JSON.stringify(e)) } }
      default: return null
    }
  }
  return askOverHttp({
    url: 'https://api.openai.com/v1/responses',
    headers: { authorization: `Bearer ${c.apiKey}` },
    body: {
      model: c.model,
      instructions: personaFor('openai', r.name),
      input: [
        ...r.history.map(t => ({ role: t.role, content: t.text })),
        { role: 'user', content: r.text },
        { role: 'developer', content: moodLine(r.mood) }
      ],
      reasoning: { effort: 'low' },
      max_output_tokens: 4000,
      stream: true,
      store: false
    },
    onEvent, reasonOf
  }, c)
}

function reasonOf(status: number, body: string): AiFailure {
  if (/unsupported_country/.test(body)) return 'region'
  if (/insufficient_quota|credit_balance_exhausted|(spend|usage)_limit_exceeded/.test(body)) return 'no-credit'
  if (/model_not_found/.test(body)) return 'no-model'
  if (status === 401 || status === 403) return 'bad-key'
  if (status === 429 || /rate_limit|slow_down/.test(body)) return 'rate-limit'
  return 'failed'
}
