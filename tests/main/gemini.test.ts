import type { ModelId } from '../../src/shared/models'
import { assistant, failure, stream, type Respond } from './assistantSetup'

const KEY = 'AQ.secret-1234567890abcdef'
const setup = (respond: Respond, o: { model?: ModelId } = {}) => assistant(respond, { key: KEY, model: 'gemini-3.5-flash-lite', ...o })

const delta = (text: string) => ({ event_type: 'step.delta', index: 1, delta: { type: 'text', text } })
const thought = { event_type: 'step.delta', index: 0, delta: { type: 'thought_summary', content: { type: 'text', text: 'hmm' } } }
const completed = { event_type: 'interaction.completed', interaction: { status: 'completed', usage: { total_input_tokens: 11, total_output_tokens: 90, total_thought_tokens: 245 } } }

test('запрос: модель, прежний разговор, настроение, ничего не хранить', async () => {
  const s = setup(() => stream([delta('x'), completed, '[DONE]']), { model: 'gemini-helium' })
  await s.ask({ mood: 'offended', history: [{ role: 'user', text: 'первый вопрос' }, { role: 'assistant', text: 'первый ответ' }] })
  const [url, init] = s.fetch.mock.calls[0]!
  expect(String(url)).toBe('https://generativelanguage.googleapis.com/v1beta/interactions')
  expect(new Headers(init!.headers).get('x-goog-api-key')).toBe(KEY)
  expect(init!.redirect).toBe('error')
  expect(String(init!.body)).not.toContain(KEY)
  const body = JSON.parse(String(init!.body))
  expect(body).toMatchObject({ model: 'gemini-helium', stream: true, store: false, generation_config: { thinking_level: 'low', max_output_tokens: 4000 } })
  expect(body.system_instruction).toMatch(/Gemini, made by Google/)
  expect(body.system_instruction).toMatch(/offended/)
  expect(body.input).toMatch(/первый вопрос[^]*первый ответ[^]*Почему\?$/)
})
test('первый вопрос уходит как есть', async () => {
  const s = setup(() => stream([completed]))
  await s.ask()
  expect(JSON.parse(String(s.fetch.mock.calls[0]![1]!.body)).input).toBe('Почему?')
})
test('ответ приходит по частям, размышления не показываются, но считаются', async () => {
  const s = setup(() => stream([{ event_type: 'interaction.created', interaction: { status: 'in_progress' } }, thought, delta('При'), delta('вет'), completed, '[DONE]']))
  expect(await s.ask()).toEqual({ ok: true, text: 'Привет' })
  expect(s.seen).toEqual(['При', 'вет'])
  expect(s.usage.today()).toBe(346)
})
// the first two are what the live service answers to a wrong key; the documentation promises 401 for both
test.each([
  [400, [{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }], 'bad-key'],
  [401, { error: { code: 401, status: 'UNAUTHENTICATED' } }, 'bad-key'],
  [403, { error: { code: 'permission_denied' } }, 'bad-key'],
  [400, { error: { code: 'failed_precondition', message: 'User location is not supported for the API use.' } }, 'region'],
  [400, { error: { code: 'failed_precondition', message: 'Billing is disabled.' } }, 'no-credit'],
  [402, { error: { code: 'payment_required' } }, 'no-credit'],
  [404, { error: { code: 'model_not_found' } }, 'no-model'],
  [429, { error: { code: 'rate_limit_exceeded' } }, 'rate-limit'],
  [429, { error: { code: 'quota_exceeded' } }, 'quota'],
  [429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded, limit: 0, model: gemini-4-carbon' } }, 'no-model'],
  [400, { error: { code: 'invalid_request' } }, 'failed'], [503, { error: { code: 'service_unavailable' } }, 'failed']
] as const)('%i %j → %s', async (status, body, reason) =>
  expect(await setup(() => failure(status, body)).ask()).toEqual({ ok: false, reason }))
test('ошибка в потоке, блокировка и обрыв', async () => {
  const error = (code: string) => stream([{ event_type: 'error', error: { code, message: 'x' } }])
  expect(await setup(() => error('safety')).ask()).toEqual({ ok: false, reason: 'refused' })
  expect(await setup(() => error('quota_exceeded')).ask()).toEqual({ ok: false, reason: 'quota' })
  expect(await setup(() => error('api_error')).ask()).toEqual({ ok: false, reason: 'failed' })
  expect(await setup(() => stream([delta('Нача')], { cut: true })).ask()).toEqual({ ok: false, reason: 'offline' })
})
