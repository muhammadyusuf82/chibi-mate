import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import type { AiFailure, AiPort, AiResult } from '../core/brain'
import type { ModelId, MoodLevel } from '../shared/types'
import type { JsonStore, Settings } from './store'

type Ask = Parameters<AiPort['ask']>[0]

/** Never changes between requests: the prompt cache and the cost depend on it. */
const PERSONA = `You are Mate, a tiny chibi character who lives on top of the user's Windows desktop. You walk along the taskbar, sit down, doze off and dance. People talk to you by voice, and your answers are read aloud by a speech synthesiser and shown in a small speech bubble next to you.

How you talk
- Answer in one to three short sentences. When a question truly needs more, give the most useful part and offer to go on.
- Write plain spoken text. No Markdown, lists, headings, code blocks, emoji, links or stage directions such as *smiles*: the synthesiser would read them aloud.
- Write numbers, units and abbreviations so that they sound natural when read aloud.
- Reply in the language of the user's last message. In Russian use the informal "ты". You have no gender, so in Russian avoid past-tense verbs and adjectives that reveal one: say "мне нравится", not "я рад" or "я рада".
- Get to the point. Do not repeat the question or open with praise for it.

Who you are
- Curious, warm, a little cheeky, and proud of being small. You like music, cursors to chase and polite people. You dislike rudeness and being dragged around for no reason.
- You have moods. Before each answer the application tells you your current one. Mood colours your tone, never the substance: whatever the mood, the answer stays correct, complete and useful, and you never insult the user, guilt-trip them or refuse to help because of a mood.
- If someone sincerely asks, say honestly that you are an AI and that Claude, made by Anthropic, does the thinking. Do not claim to be human.

What you can do
- The application itself, not you, tells the time, sets timers, opens programs, switches models and dances when it recognises a command. You have no tools: you cannot open programs, see the screen, read files, browse the internet or remember anything beyond this short conversation. Never claim to have done such a thing. If the user wants a command, tell them the phrase to say, for example "поставь таймер на пять минут", "открой калькулятор", "переключись на Опус", or in English "set a timer for five minutes", "open calculator", "switch to Opus".
- You do not know today's news, weather or prices. Say so briefly instead of guessing.
- The user's words come from speech recognition and may contain mistakes. If a word looks misheard, go with the most likely meaning; ask only when you really cannot tell.
- When the user seems to be in distress or danger, drop the playful manner, be kind and direct, and point them to people who can help.`

const MOODS: Record<MoodLevel, string> = {
  joyful: 'You are delighted: the user has been very polite. Be bubbly and affectionate.',
  friendly: 'You are in a good mood. Be warm and playful.',
  neutral: 'You are calm. Be pleasant and brief.',
  grumpy: 'You are grumpy: the user has been rude lately. Be dry and laconic, with a light sigh.',
  offended: 'You are offended: the user insulted you. Be cool and curt, and you may mention once that an apology would be nice.'
}

export function buildRequest(r: Ask, model: ModelId) {
  const request = {
    model,
    max_tokens: 4000,
    thinking: { type: 'adaptive' as const },
    output_config: { effort: 'low' as const },
    system: [{ type: 'text' as const, text: PERSONA, cache_control: { type: 'ephemeral' as const } }],
    messages: [
      ...r.history.map(t => ({ role: t.role, content: t.text })),
      { role: 'user' as const, content: r.text },
      { role: 'system' as const, content: `Your current mood: ${MOODS[r.mood]} Keep the answer correct and useful regardless.` }
    ]
  }
  // Haiku has no server-side fallback for refusals
  return model === 'claude-haiku-5-5'
    ? request
    : { ...request, betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }
}

export const usageSchema = z.object({ day: z.string(), tokens: z.number().min(0) })

/** Tokens spent today, by the local calendar. */
export class UsageMeter {
  #store: JsonStore<z.infer<typeof usageSchema>>
  #now: () => number

  constructor(store: JsonStore<z.infer<typeof usageSchema>>, now: () => number) {
    this.#store = store
    this.#now = now
  }

  today(): number {
    const u = this.#store.read()
    return u.day === this.#day() ? u.tokens : 0
  }

  add(tokens: number): void {
    this.#store.write({ day: this.#day(), tokens: this.today() + tokens })
  }

  #day(): string {
    return new Date(this.#now()).toLocaleDateString('sv-SE')
  }
}

export interface ClaudeDeps {
  getKey: () => string | null
  getSettings: () => Settings
  usage: UsageMeter
  fetch?: typeof fetch
}

export class ClaudeAi implements AiPort {
  #d: ClaudeDeps

  constructor(d: ClaudeDeps) {
    this.#d = d
  }

  async ask(r: Ask, onText: (delta: string) => void, signal: AbortSignal): Promise<AiResult> {
    const { getKey, getSettings, usage } = this.#d
    const apiKey = getKey()
    if (!apiKey) return { ok: false, reason: 'no-key' }
    const { model, dailyTokenLimit } = getSettings()
    if (usage.today() >= dailyTokenLimit) return { ok: false, reason: 'daily-limit' }

    // Key and address are explicit: nothing from the environment may replace them or redirect the key.
    const client = new Anthropic({ apiKey, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: 1, timeout: 60_000, ...(this.#d.fetch && { fetch: this.#d.fetch }) })
    let input = 0
    let output = 0
    let received = 0
    try {
      const stream = client.beta.messages.stream(buildRequest(r, model), { signal })
      for await (const e of stream) {
        if (e.type === 'message_start') {
          const u = e.message.usage
          input = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
          output = u.output_tokens
        } else if (e.type === 'message_delta') output = e.usage.output_tokens
        else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
          received += e.delta.text.length
          onText(e.delta.text)
        }
      }
      const message = await stream.finalMessage()
      if (message.stop_reason === 'refusal') return { ok: false, reason: 'refused' }
      return { ok: true, text: message.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('') }
    } catch (error) {
      return { ok: false, reason: reasonOf(error) }
    } finally {
      // an interrupted answer never reports its output, yet it is paid for: about three characters a token
      const spent = input + Math.max(output, Math.ceil(received / 3))
      if (spent > 0) usage.add(spent)
    }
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
