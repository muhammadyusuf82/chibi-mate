import type { AiFailure } from '../../core/brain'
import type { Ask, AskProvider } from './assistant'
import { askOverHttp, type Step } from './http'
import { moodLine, personaFor } from './persona'

export const askGemini: AskProvider = (r, c) => {
  const onEvent = (e: any): Step => {
    if (e.event_type === 'step.delta') return e.delta.type === 'text' ? { text: e.delta.text } : null
    if (e.event_type === 'error') return { end: { ok: false, reason: reasonOf(0, JSON.stringify(e.error)) } }
    if (e.event_type !== 'interaction.completed') return null
    const u = e.interaction.usage
    if (u) {
      c.spent.input = u.total_input_tokens ?? c.spent.input
      c.spent.output = (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0)
    }
    return { end: e.interaction.status === 'failed' ? { ok: false, reason: 'failed' } : { ok: true, text: '' } }
  }
  return askOverHttp({
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: { 'x-goog-api-key': c.apiKey },
    body: {
      model: c.model,
      system_instruction: `${personaFor('gemini', r.name)}\n\n${moodLine(r.mood)}`,
      input: withHistory(r),
      generation_config: { thinking_level: 'low', max_output_tokens: 4000 },
      stream: true,
      store: false
    },
    onEvent, reasonOf
  }, c)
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
