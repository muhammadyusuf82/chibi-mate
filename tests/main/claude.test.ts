import { buildRequest } from '../../src/main/ai/claude'
import type { ModelId } from '../../src/shared/models'
import type { MoodLevel } from '../../src/shared/types'
import { assistant, inTurn, question, tools, type Respond } from './assistantSetup'

const KEY = 'sk-ant-secret-123456'

const sse = (events: object[]) => events.map(e => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('')
const start = { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, cache_read_input_tokens: 20, cache_creation_input_tokens: 5, output_tokens: 1 } } }
const text = (s: string) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: s } })
const open = { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }
const end = (stop_reason: string, output_tokens = 30) => [
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { output_tokens } }, { type: 'message_stop' }]
const ok = (events: object[]) => new Response(sse(events), { headers: { 'content-type': 'text/event-stream' } })
const fail = (status: number, type: string) =>
  new Response(JSON.stringify({ type: 'error', error: { type, message: `nope ${KEY}` } }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } })

const setup = (respond: Respond, o: { key?: string | null; model?: ModelId; limit?: number } = {}) =>
  assistant(respond, { key: KEY, model: 'claude-haiku-5-5', ...o })
const r = (mood: MoodLevel) => question({ mood })

test('запрос Opus', () => {
  const q = buildRequest(question({ mood: 'offended', history: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] }), 'claude-opus-5-6')
  expect(q).toMatchObject({
    model: 'claude-opus-5-6', max_tokens: 4000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default'
  })
  expect(q.messages.slice(0, 3)).toEqual([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'Почему?' }])
  expect(q.messages.at(-1)).toMatchObject({ role: 'system' })
  expect(q).not.toHaveProperty('tools')
})
test('промпт не зависит от настроения, а последнее сообщение зависит', () => {
  const a = buildRequest(r('joyful'), 'claude-haiku-5-5'), b = buildRequest(r('offended'), 'claude-haiku-5-5')
  expect(a.system).toEqual(b.system)
  expect(a.messages.at(-1)).not.toEqual(b.messages.at(-1))
})
test('Haiku без fallbacks', () => {
  const q = buildRequest(r('neutral'), 'claude-haiku-5-5')
  expect(q).not.toHaveProperty('fallbacks')
  expect(q).not.toHaveProperty('betas')
})
test('ответ приходит по частям, токены считаются', async () => {
  const s = setup(() => ok([start, open, text('При'), text('вет'), ...end('end_turn')]))
  expect(await s.ask()).toEqual({ ok: true, text: 'Привет' })
  expect(s.seen).toEqual(['При', 'вет'])
  expect(s.usage.today()).toBe(155)
  s.nextDay()
  expect(s.usage.today()).toBe(0)
})
test('ключ уходит только в Anthropic, даже если окружение указывает другой адрес', async () => {
  vi.stubEnv('ANTHROPIC_BASE_URL', 'https://evil.example')
  vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'someone-else')
  const s = setup(() => ok([start, open, text('x'), ...end('end_turn')]))
  await s.ask()
  const [url, init] = s.fetch.mock.calls[0]!
  expect(new URL(String(url)).host).toBe('api.anthropic.com')
  expect(new Headers(init!.headers).get('authorization')).toBe(`Bearer ${KEY}`)
  expect(String(init!.body)).not.toContain(KEY)
  vi.unstubAllEnvs()
})
test('без ключа и сверх лимита сеть не трогаем', async () => {
  const a = setup(() => ok([]), { key: null })
  expect(await a.ask()).toEqual({ ok: false, reason: 'no-key' })
  const b = setup(() => ok([]), { limit: 100 })
  b.usage.add(100)
  expect(await b.ask()).toEqual({ ok: false, reason: 'daily-limit' })
  expect(a.fetch).not.toHaveBeenCalled()
  expect(b.fetch).not.toHaveBeenCalled()
})
test.each([[401, 'authentication_error', 'bad-key'], [403, 'permission_error', 'bad-key'], [402, 'billing_error', 'no-credit'], [429, 'rate_limit_error', 'rate-limit'], [400, 'invalid_request_error', 'failed']] as const)(
  '%i → %s → %s', async (status, type, reason) => {
    const result = await setup(() => fail(status, type)).ask()
    expect(result).toEqual({ ok: false, reason })
    expect(JSON.stringify(result)).not.toContain(KEY)
  })
test('нет связи', async () => {
  const s = setup(() => { throw new TypeError('fetch failed') })
  expect(await s.ask()).toEqual({ ok: false, reason: 'offline' })
}, 15_000)
test('обрыв посреди ответа: сообщает и учитывает входные токены', async () => {
  const s = setup(() => new Response(new ReadableStream({
    async start(c) {
      c.enqueue(new TextEncoder().encode(sse([start, open, text('Нача')])))
      await new Promise(f => setTimeout(f, 20))
      c.error(new TypeError('terminated'))
    }
  }), { headers: { 'content-type': 'text/event-stream' } }))
  expect(await s.ask()).toEqual({ ok: false, reason: 'offline' })
  expect(s.usage.today()).toBeGreaterThanOrEqual(125)
})
test('Claude отказался отвечать', async () =>
  expect(await setup(() => ok([start, open, ...end('refusal', 0)])).ask()).toEqual({ ok: false, reason: 'refused' }))

test('пустой баланс приходит и с кодом 400', async () => {
  const body = { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }
  const s = setup(() => new Response(JSON.stringify(body), { status: 400, headers: { 'content-type': 'application/json' } }))
  expect(await s.ask()).toEqual({ ok: false, reason: 'no-credit' })
})
test('прерванный ответ тоже считается потраченным', async () => {
  const s = setup(() => new Response(new ReadableStream({
    async start(c) {
      c.enqueue(new TextEncoder().encode(sse([start, open, text('а'.repeat(900))])))
      await new Promise(f => setTimeout(f, 20))
      c.error(new TypeError('terminated'))
    }
  }), { headers: { 'content-type': 'text/event-stream' } }))
  await s.ask()
  expect(s.usage.today()).toBeGreaterThanOrEqual(125 + 300)
})

describe('инструменты', () => {
  const at = (index: number, content_block: object) => ({ type: 'content_block_start', index, content_block })
  const d = (index: number, delta: object) => ({ type: 'content_block_delta', index, delta })
  const stop = (index: number) => ({ type: 'content_block_stop', index })
  const finish = (stop_reason: string) => [{ type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 10 } }, { type: 'message_stop' }]
  const wantsVideo = () => ok([start,
    at(0, { type: 'thinking', thinking: '', signature: '' }), d(0, { type: 'signature_delta', signature: 'SIG' }), stop(0),
    at(1, { type: 'text', text: '' }), d(1, { type: 'text_delta', text: 'Ищу.' }), stop(1),
    at(2, { type: 'tool_use', id: 'tu_1', name: 'play_on_youtube', input: {} }), d(2, { type: 'input_json_delta', partial_json: '{"query":"Riha' }), d(2, { type: 'input_json_delta', partial_json: 'nna"}' }), stop(2),
    ...finish('tool_use')])
  const answer = (s: string) => ok([start, open, text(s), ...end('end_turn', 10)])

  test('делает и рассказывает; размышления возвращаются нетронутыми', async () => {
    const { box, deeds } = tools()
    const s = setup(inTurn(wantsVideo(), answer('Включила.')))
    expect(await s.ask({ tools: box })).toMatchObject({ ok: true, text: 'Ищу. Включила.' })
    expect(deeds).toEqual([{ kind: 'play', query: 'Rihanna' }])
    const { messages, tools: offered } = s.sent(1)
    expect(messages.at(-2)).toMatchObject({ role: 'assistant', content: [{ type: 'thinking', signature: 'SIG' }, { type: 'text', text: 'Ищу.' }, { type: 'tool_use', id: 'tu_1', input: { query: 'Rihanna' } }] })
    expect(messages.at(-1)).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu_1', content: 'Done.' }] })
    expect(messages.slice(0, -2)).toEqual(s.sent(0).messages)
    expect(offered).toContainEqual({ type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct'] })
    expect(s.usage.today()).toBe(2 * 135)
  })
  test('без разрешения на интернет поиска нет', async () => {
    const s = setup(() => answer('x'))
    await s.ask({ tools: tools(false).box })
    expect(JSON.stringify(s.sent(0).tools)).not.toContain('web_search')
    expect(s.sent(0).tools.length).toBeGreaterThan(5)
  })
  test('ответ из интернета помечен свежим, пауза сервера не конец ответа', async () => {
    const searching = ok([start, at(0, { type: 'server_tool_use', id: 'st', name: 'web_search', input: {} }), stop(0), ...finish('pause_turn')])
    const s = setup(inTurn(searching, answer('По данным IGN, восемь из десяти.')))
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'По данным IGN, восемь из десяти.', fresh: true })
    expect(s.sent(1).messages.at(-1)).toMatchObject({ role: 'assistant' })
  })
  test('поиск запрещён в кабинете: отвечает без него, а не ругает ключ', async () => {
    const off = () => new Response(JSON.stringify({ type: 'error', error: { type: 'permission_error', message: 'Web search is not enabled for this organization.' } }), { status: 403, headers: { 'x-should-retry': 'false' } })
    const s = setup(inTurn(off(), answer('Да.')))
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'Да.' })
    expect(JSON.stringify(s.sent(1).tools)).not.toContain('web_search')
  })
  test('бесконечно просить инструменты нельзя', async () => {
    const s = setup(wantsVideo)
    await s.ask({ tools: tools().box })
    expect(s.fetch.mock.calls.length).toBe(5)
  })
})
