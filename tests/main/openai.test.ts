import type { ModelId } from '../../src/shared/models'
import { assistant, failure, stream, type Respond } from './assistantSetup'

const KEY = 'sk-proj-secret-1234567890abcdef'
const setup = (respond: Respond, o: { key?: string | null; model?: ModelId; limit?: number } = {}) =>
  assistant(respond, { key: KEY, model: 'gpt-6-luna', ...o })

const delta = (s: string) => ({ type: 'response.output_text.delta', delta: s })
const usage = { input_tokens: 100, output_tokens: 40 }
const completed = { type: 'response.completed', response: { status: 'completed', usage } }

test('запрос: модель, история, настроение, ничего не хранить', async () => {
  const s = setup(() => stream([delta('x'), completed]), { model: 'gpt-6.2-sol' })
  await s.ask({ mood: 'offended', history: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] })
  const [url, init] = s.fetch.mock.calls[0]!
  expect(String(url)).toBe('https://api.openai.com/v1/responses')
  expect(new Headers(init!.headers).get('authorization')).toBe(`Bearer ${KEY}`)
  expect(init!.redirect).toBe('error')
  expect(String(init!.body)).not.toContain(KEY)
  const body = JSON.parse(String(init!.body))
  expect(body).toMatchObject({ model: 'gpt-6.2-sol', stream: true, store: false, reasoning: { effort: 'low' }, max_output_tokens: 4000 })
  expect(body.instructions).toMatch(/GPT, made by OpenAI/)
  expect(body.instructions).not.toMatch(/Claude|Anthropic/)
  expect(body.input.slice(0, 3)).toEqual([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'Почему?' }])
  expect(body.input.at(-1)).toMatchObject({ role: 'developer', content: expect.stringMatching(/offended/) })
})
test('ответ приходит по частям, токены считаются', async () => {
  const s = setup(() => stream([{ type: 'response.created' }, delta('При'), delta('вет'), completed]))
  expect(await s.ask()).toEqual({ ok: true, text: 'Привет' })
  expect(s.seen).toEqual(['При', 'вет'])
  expect(s.usage.today()).toBe(140)
})
test('без ключа и сверх лимита сеть не трогаем', async () => {
  const a = setup(() => stream([]), { key: null }), b = setup(() => stream([]), { limit: 0 })
  expect([await a.ask(), await b.ask()]).toEqual([{ ok: false, reason: 'no-key' }, { ok: false, reason: 'daily-limit' }])
  expect([a.fetch.mock.calls.length, b.fetch.mock.calls.length]).toEqual([0, 0])
})
test.each([
  [401, 'invalid_api_key', 'bad-key'], [403, 'unsupported_country_region_territory', 'region'], [403, 'other', 'bad-key'],
  [404, 'model_not_found', 'no-model'], [429, 'rate_limit_exceeded', 'rate-limit'], [429, 'slow_down', 'rate-limit'],
  [429, 'insufficient_quota', 'no-credit'], [429, 'credit_balance_exhausted', 'no-credit'], [429, 'project_spend_limit_exceeded', 'no-credit'],
  [400, 'invalid_request', 'failed'], [500, 'server_error', 'failed']
] as const)('%i %s → %s', async (status, code, reason) => {
  const result = await setup(() => failure(status, { error: { message: `nope ${KEY}`, type: 'x', code } })).ask()
  expect(result).toEqual({ ok: false, reason })
})
test('сбой сервера повторяется один раз, ошибка ключа нет', async () => {
  let n = 0
  const s = setup(() => (n++ ? stream([delta('да'), completed]) : failure(503, {})))
  expect(await s.ask()).toEqual({ ok: true, text: 'да' })
  const bad = setup(() => failure(401, {}))
  await bad.ask()
  expect([s.fetch.mock.calls.length, bad.fetch.mock.calls.length]).toEqual([2, 1])
})
test('нет связи', async () => {
  const s = setup(() => { throw new TypeError('fetch failed') })
  expect(await s.ask()).toEqual({ ok: false, reason: 'offline' })
  expect(s.usage.today()).toBe(0)
})
test('обрыв посреди ответа и конец без завершения', async () => {
  const cut = setup(() => stream([delta('а'.repeat(900))], { cut: true, chunk: 500 }))
  expect(await cut.ask()).toEqual({ ok: false, reason: 'offline' })
  expect(cut.usage.today()).toBeGreaterThan(300)
  expect(await setup(() => stream([delta('Нача')])).ask()).toEqual({ ok: false, reason: 'offline' })
})
test('отказ, ошибка в потоке и обрезанный ответ', async () => {
  const refusal = [{ type: 'response.refusal.delta', delta: 'I cannot' }, completed]
  expect(await setup(() => stream(refusal)).ask()).toEqual({ ok: false, reason: 'refused' })
  expect(await setup(() => stream([{ type: 'response.failed', response: { error: { code: 'server_error' } } }])).ask()).toEqual({ ok: false, reason: 'failed' })
  expect(await setup(() => stream([{ type: 'error', code: 'rate_limit_exceeded' }])).ask()).toEqual({ ok: false, reason: 'rate-limit' })
  const incomplete = (reason: string) => ({ type: 'response.incomplete', response: { incomplete_details: { reason }, usage } })
  expect(await setup(() => stream([delta('Много'), incomplete('max_output_tokens')])).ask()).toEqual({ ok: true, text: 'Много' })
  expect(await setup(() => stream([incomplete('content_filter')])).ask()).toEqual({ ok: false, reason: 'refused' })
})
test('прерванный пользователем запрос останавливается и не повторяется', async () => {
  const stop = new AbortController()
  const s = setup(() => { stop.abort(); throw new DOMException('aborted', 'AbortError') })
  expect(await s.ask({}, stop.signal)).toEqual({ ok: false, reason: 'failed' })
  expect(s.fetch).toHaveBeenCalledTimes(1)
})
