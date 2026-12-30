import Anthropic from '@anthropic-ai/sdk'
import type { AiFailure } from '../../core/brain'
import type { ModelId } from '../../shared/models'
import type { Ask, AskProvider } from './assistant'
import { moodLine, personaFor } from './persona'

export function buildRequest(r: Ask, model: ModelId) {
  const request = {
    model,
    max_tokens: 4000,
    thinking: { type: 'adaptive' as const },
    output_config: { effort: 'low' as const },
    system: [{ type: 'text' as const, text: personaFor('claude', r.name), cache_control: { type: 'ephemeral' as const } }],
    messages: [
      ...r.history.map(t => ({ role: t.role, content: t.text })),
      { role: 'user' as const, content: r.text },
      { role: 'system' as const, content: moodLine(r.mood) }
    ]
  }
  // Haiku has no server-side fallback for refusals
  return model === 'claude-haiku-5-5'
    ? request
    : { ...request, betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }
}

export const askClaude: AskProvider = async (r, { model, apiKey, fetch, signal, spent, onText }) => {
  // Key and address are explicit: nothing from the environment may replace them or redirect the key.
  const client = new Anthropic({ apiKey, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: 1, timeout: 60_000, fetch })
  try {
    const stream = client.beta.messages.stream(buildRequest(r, model), { signal })
    for await (const e of stream) {
      if (e.type === 'message_start') {
        const u = e.message.usage
        spent.input = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
        spent.output = u.output_tokens
      } else if (e.type === 'message_delta') spent.output = e.usage.output_tokens
      else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') onText(e.delta.text)
    }
    const message = await stream.finalMessage()
    if (message.stop_reason === 'refusal') return { ok: false, reason: 'refused' }
    return { ok: true, text: message.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('') }
  } catch (error) {
    return { ok: false, reason: reasonOf(error) }
  }
}

function reasonOf(error: unknown): AiFailure {
  if (error instanceof Anthropic.APIUserAbortError) return 'failed'
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'bad-key'
  if (error instanceof Anthropic.RateLimitError) return 'rate-limit'
  if (error instanceof Anthropic.APIConnectionError) return 'offline'
  if (error instanceof Anthropic.APIError) return error.status === 402 || /credit balance/i.test(error.message) ? 'no-credit' : 'failed'
  // a connection that drops mid-stream surfaces as a plain network error
  return 'offline'
}
