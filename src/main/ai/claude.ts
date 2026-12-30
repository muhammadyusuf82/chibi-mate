import Anthropic from '@anthropic-ai/sdk'
import type { AiFailure } from '../../core/brain'
import type { ToolSpec } from '../../core/tools'
import type { ModelId } from '../../shared/models'
import type { Ask, Offer, OpenDialogue } from './assistant'
import { momentLine, personaFor } from './persona'

type Messages = Anthropic.Beta.BetaMessageParam[]

const toolsOf = ({ specs, web }: Offer): Anthropic.Beta.BetaToolUnion[] => [
  ...specs.map(({ name, description, parameters }: ToolSpec) => ({ name, description, input_schema: parameters as Anthropic.Beta.BetaTool.InputSchema, eager_input_streaming: true })),
  ...(web ? [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 2, allowed_callers: ['direct' as const] }] : [])
]

export function buildRequest(r: Ask, model: ModelId, offer: Offer = { specs: [], web: false }) {
  const tools = toolsOf(offer)
  const request = {
    model,
    max_tokens: 4000,
    thinking: { type: 'adaptive' as const },
    output_config: { effort: 'low' as const },
    system: [{ type: 'text' as const, text: personaFor('claude', r, { hands: offer.specs.length > 0, web: offer.web }), cache_control: { type: 'ephemeral' as const } }],
    messages: [
      ...r.history.map(t => ({ role: t.role, content: t.text })),
      { role: 'user' as const, content: r.text },
      { role: 'system' as const, content: momentLine(r.mood) }
    ] as Messages,
    ...(tools.length > 0 && { tools })
  }
  // Haiku has no server-side fallback for refusals
  return model === 'claude-haiku-5-5'
    ? request
    : { ...request, betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }
}

export const claude: OpenDialogue = (r, model, offer) => {
  const request = buildRequest(r, model, offer)
  const messages = [...request.messages]
  return {
    give: results => { messages.push({ role: 'user', content: results.map(({ call, text }) => ({ type: 'tool_result', tool_use_id: call.id, content: text })) }) },
    async round({ apiKey, fetch, signal, spent, onText, onPause }) {
      // Key and address are explicit: nothing from the environment may replace them or redirect the key.
      const client = new Anthropic({ apiKey, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: 1, timeout: 60_000, fetch })
      try {
        const stream = client.beta.messages.stream({ ...request, messages }, { signal })
        for await (const e of stream) {
          if (e.type === 'message_start') {
            const u = e.message.usage
            spent.input = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
            spent.output = u.output_tokens
          } else if (e.type === 'message_delta') spent.output = e.usage.output_tokens
          else if (e.type === 'content_block_start' && e.content_block.type !== 'text') onPause()
          else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') onText(e.delta.text)
        }
        const { content, stop_reason } = await stream.finalMessage()
        if (stop_reason === 'refusal') return { ok: false, reason: 'refused' }
        const searched = content.some(b => b.type === 'server_tool_use')
        const calls = stop_reason === 'tool_use' ? content.flatMap(b => (b.type === 'tool_use' ? [{ id: b.id, name: b.name, args: b.input }] : [])) : []
        const more = stop_reason === 'pause_turn'
        // untouched, thoughts included: the service checks its own words when they come back
        if (calls.length || more) messages.push({ role: 'assistant', content: content as Anthropic.Beta.BetaContentBlockParam[] })
        return { ok: true, calls, searched, more }
      } catch (error) {
        return { ok: false, reason: reasonOf(error) }
      }
    }
  }
}

function reasonOf(error: unknown): AiFailure {
  if (error instanceof Anthropic.APIUserAbortError) return 'failed'
  // an account may have the search switched off; the key is fine then
  if (error instanceof Anthropic.PermissionDeniedError && /web.?search/i.test(error.message)) return 'failed'
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'bad-key'
  if (error instanceof Anthropic.RateLimitError) return 'rate-limit'
  if (error instanceof Anthropic.APIConnectionError) return 'offline'
  if (error instanceof Anthropic.APIError) return error.status === 402 || /credit balance/i.test(error.message) ? 'no-credit' : 'failed'
  // a connection that drops mid-stream surfaces as a plain network error
  return 'offline'
}
