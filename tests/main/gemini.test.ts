import type { ModelId } from '../../src/shared/models'
import { assistant, failure, inTurn, stream, tools, type Respond } from './assistantSetup'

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

describe('инструменты', () => {
  const begin = (index: number, step: object) => ({ event_type: 'step.start', index, step })
  const part = (index: number, d: object) => ({ event_type: 'step.delta', index, delta: d })
  const wants = { event_type: 'interaction.completed', interaction: { status: 'requires_action', usage: { total_input_tokens: 10, total_output_tokens: 5 } } }

  test('шаги собираются из кусочков и возвращаются вместе с подписями', async () => {
    const { box, deeds } = tools()
    const s = setup(inTurn(stream([
      begin(0, { type: 'thought' }), part(0, { type: 'thought_signature', signature: 'S1' }),
      begin(1, { type: 'function_call', id: 'f1', name: 'play_on_youtube', arguments: {}, signature: 'S2' }),
      part(1, { type: 'arguments_delta', arguments: '{"query":' }), part(1, { type: 'arguments_delta', arguments: '"Rihanna"}' }), wants
    ]), stream([begin(0, { type: 'model_output' }), part(0, { type: 'text', text: 'Включила.' }), completed])))
    expect(await s.ask({ tools: box })).toEqual({ ok: true, text: 'Включила.' })
    expect(deeds).toEqual([{ kind: 'play', query: 'Rihanna' }])
    expect(s.sent(1).input).toEqual([
      { type: 'user_input', content: [{ type: 'text', text: 'Почему?' }] },
      { type: 'thought', signature: 'S1' },
      { type: 'function_call', id: 'f1', name: 'play_on_youtube', arguments: { query: 'Rihanna' }, signature: 'S2' },
      { type: 'function_result', name: 'play_on_youtube', call_id: 'f1', result: [{ type: 'text', text: 'Done.' }] }
    ])
    expect(s.sent(1).tools).toEqual(s.sent(0).tools)
    expect(s.sent(0).tools).toContainEqual({ type: 'google_search' })
  })
  test('поиск делает ответ свежим', async () => {
    const s = setup(() => stream([begin(0, { type: 'google_search_call', id: 'g' }), part(0, { type: 'google_search_call', arguments: { queries: ['x'] }, signature: 'S' }), begin(1, { type: 'model_output' }), part(1, { type: 'text', text: 'По данным IGN, восемь.' }), completed]))
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'По данным IGN, восемь.', fresh: true })
  })
  test('бесплатный поиск кончился: отвечает без него', async () => {
    const s = setup(inTurn(failure(429, { error: { code: 'quota_exceeded' } }), stream([part(1, { type: 'text', text: 'Да.' }), completed])))
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'Да.' })
  })
  // a free key has no search at all, and Google says so with the same code as "too many questions"
  const busy = () => failure(429, { error: { code: 'too_many_requests', message: 'Resource has been exhausted' } })
  const yes = () => stream([part(1, { type: 'text', text: 'Да.' }), completed])
  const searches = (s: { sent(n: number): any }, n: number) => JSON.stringify(s.sent(n).tools).includes('google_search')
  test('у бесплатного ключа нет поиска: отвечает без него и больше его не просит', async () => {
    const s = setup(inTurn(busy(), yes(), yes()))
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'Да.' })
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: true, text: 'Да.' })
    expect(s.fetch).toHaveBeenCalledTimes(3)
    expect([0, 1, 2].map(n => searches(s, n))).toEqual([true, false, false])
    expect(s.sent(1).tools.length).toBeGreaterThan(3) // the hands stay
  })
  test('на другой день поиск пробуется снова: ключ мог стать платным', async () => {
    const s = setup(inTurn(busy(), yes(), yes()))
    await s.ask({ tools: tools().box })
    s.nextDay()
    await s.ask({ tools: tools().box })
    expect(searches(s, 2)).toBe(true)
  })
  test('вопросов и правда слишком много: говорит об этом после одной лишней попытки', async () => {
    const s = setup(busy)
    expect(await s.ask({ tools: tools().box })).toEqual({ ok: false, reason: 'rate-limit' })
    expect(s.fetch).toHaveBeenCalledTimes(2)
    await s.ask({ tools: tools().box })
    expect(searches(s, 2), 'поиск тут ни при чём, его не забываем').toBe(true)
  })
})
