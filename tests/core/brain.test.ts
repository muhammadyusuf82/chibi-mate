import { AnswerCache } from '../../src/core/answerCache'
import { Brain, type AiPort, type AiResult, type BrainEvent } from '../../src/core/brain'
import { initialMood } from '../../src/core/mood'
import type { Temper } from '../../src/shared/characters'
import type { Permission } from '../../src/shared/settings'
import type { ModelId, Provider } from '../../src/shared/models'

const T = new Date(2026, 11, 29, 14, 5).getTime()

function setup(politeness = 20, answer: AiResult = { ok: true, text: 'Потому что так.' }, keys: Provider[] = ['claude']) {
  let now = T
  let model: ModelId = 'claude-haiku-5-5'
  let name = { ru: 'Дань Хэн', en: 'Dan Heng' }
  let nature: { about: string; temper: Temper } = { about: '', temper: 'normal' }
  const events: BrainEvent[] = []
  const ask = vi.fn<AiPort['ask']>(async (_r, onText) => { onText('Потому '); return answer })
  const allow: Record<Permission, boolean> = { programs: true, sites: true, media: true, system: false, internet: true }
  const pc = {
    allowed: (p: Permission) => allow[p], openApp: vi.fn(async (n: string) => (n === 'калькулятор' ? 'opened' as const : 'not-found' as const)),
    openSite: vi.fn(async () => {}), playVideo: vi.fn(async (): Promise<'playing' | 'results'> => 'playing'), searchWeb: vi.fn(async () => {}), showSum: vi.fn(), media: vi.fn(async () => {}), system: vi.fn(async () => {})
  }
  const actions = {
    startTimer: vi.fn(), cancelTimers: vi.fn(() => 0),
    getModel: () => model, setModel: vi.fn((m: ModelId) => { model = m }),
    hasKey: (p: Provider) => keys.includes(p), getPersona: () => ({ name, ...nature }), pc
  }
  const cache = new AnswerCache()
  const brain = new Brain({
    ai: { ask }, actions, cache, mood: { ...initialMood(T), politeness }, now: () => now, random: () => 0, emit: e => events.push(e)
  })
  const cues = () => events.flatMap(e => (e.type === 'cue' ? [e.cue] : []))
  const done = () => events.flatMap(e => (e.type === 'done' ? [e] : []))
  return { pc, allow, brain, ask, actions, cache, events, cues, done, pass: (ms: number) => { now += ms }, rename: (ru: string, en: string) => { name = { ru, en } }, become: (n: Partial<typeof nature>) => { nature = { ...nature, ...n } } }
}

test('время отвечает сам', async () => {
  const s = setup()
  await s.brain.hear('который час')
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.done()).toEqual([expect.objectContaining({ source: 'local', lang: 'ru', text: expect.stringContaining('14:05') })])
})
test('повторный вопрос берётся из кеша', async () => {
  const s = setup()
  await s.brain.hear('почему небо голубое')
  await s.brain.hear('Почему небо голубое, пожалуйста?')
  expect(s.ask).toHaveBeenCalledTimes(1)
  expect(s.done().map(e => e.source)).toEqual(['ai', 'cache'])
})
test('следующий вопрос помнит разговор, но не дольше 5 минут', async () => {
  const s = setup()
  await s.brain.hear('почему небо голубое')
  await s.brain.hear('а ночью какое')
  expect(s.ask.mock.calls[1]![0].history).toEqual([
    { role: 'user', text: 'почему небо голубое' }, { role: 'assistant', text: 'Потому что так.' }])
  s.pass(5 * 60_000 + 1)
  await s.brain.hear('кто построил Рим')
  expect(s.ask.mock.calls[2]![0].history).toEqual([])
})
test('в истории не больше 12 реплик, первая от пользователя', async () => {
  const s = setup()
  for (let i = 0; i < 10; i++) await s.brain.hear(`вопрос номер ${i}`)
  const h = s.ask.mock.calls.at(-1)![0].history
  expect(h).toHaveLength(12)
  expect(h[0]!.role).toBe('user')
})
test('обиженный отказывается танцевать даже вежливо', async () => {
  const s = setup(-80)
  await s.brain.hear('станцуй пожалуйста')
  expect(s.cues()).toContain('refuse')
  expect(s.cues()).not.toContain('dance')
})
test('в хорошем настроении танцует', async () => {
  const s = setup(30)
  await s.brain.hear('станцуй')
  expect(s.cues()).toContain('dance')
})
test('обиженный всё равно ставит таймер', async () => {
  const s = setup(-80)
  await s.brain.hear('таймер на 5 минут')
  expect(s.actions.startTimer).toHaveBeenCalledWith(300_000)
})
test('обиженный отвечает на вопрос, но в кеш это не попадает', async () => {
  const s = setup(-80)
  await s.brain.hear('почему небо голубое')
  expect(s.ask.mock.calls[0]![0].mood).toBe('offended')
  expect(s.cache.toJSON()).toEqual([])
})
test('обиженный меняет модель без обращения к AI', async () => {
  const s = setup(-80)
  await s.brain.hear('переключись на опус')
  expect(s.actions.setModel).toHaveBeenCalledWith('claude-opus-5-6')
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.done()[0]!.text).toContain('Opus')
})
test('смена модели без названия перечисляет варианты и ничего не меняет', async () => {
  const s = setup()
  await s.brain.hear('смени модель')
  expect(s.actions.setModel).not.toHaveBeenCalled()
  for (const n of ['Haiku', 'Sonnet', 'Opus', 'GPT', 'Gemini']) expect(s.done()[0]!.text).toContain(n)
})
test('переход на другой AI берёт его самую дешёвую модель', async () => {
  const s = setup(20, undefined, ['claude', 'gemini'])
  await s.brain.hear('переключись на джемини')
  expect(s.actions.setModel).toHaveBeenCalledWith('gemini-3.5-flash-lite')
  expect(s.done()[0]!.text).toContain('Gemini Flash-Lite')
  expect(s.done()[0]!.text).not.toMatch(/ключ/i)
})
test('переход на тот же AI не сбрасывает выбранную модель', async () => {
  const s = setup()
  await s.brain.hear('переключись на опус')
  await s.brain.hear('переключись на клод')
  expect(s.actions.getModel()).toBe('claude-opus-5-6')
  expect(s.done()[1]!.text).toContain('Opus')
})
test('без ключа переключает, но сразу говорит, чего не хватает', async () => {
  const s = setup()
  await s.brain.hear('switch to GPT')
  expect(s.actions.setModel).toHaveBeenCalledWith('gpt-6-luna')
  expect(s.done()[0]!.text).toMatch(/GPT-6 Luna.*key/)
})
test.each([['no-key', /GPT.*ключ|ключ.*GPT/i], ['bad-key', /GPT/], ['region', /GPT/], ['quota', /GPT/], ['no-model', /GPT-6 Luna/]] as const)(
  'об ошибке %s говорит, у какого AI она случилась', async (reason, want) => {
    const s = setup(20, { ok: false, reason }, ['openai'])
    s.actions.setModel('gpt-6-luna')
    await s.brain.hear('почему небо голубое')
    expect(s.done()[0]!.text).toMatch(want)
    expect(s.done()[0]!.text).not.toMatch(/Claude/)
  })
test('ответ говорит, что это было: по этому выбирается стикер', async () => {
  const s = setup()
  await s.brain.hear('таймер на 5 минут')
  await s.brain.hear('почему небо голубое')
  expect(s.done().map(e => e.key)).toEqual(['timer', undefined])
})
test('оскорбление ранит и не тратит токены', async () => {
  const s = setup(20)
  await s.brain.hear('ты дурак')
  expect(s.cues()).toContain('hurt')
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.brain.mood.politeness).toBe(0)
})
test('оскорбление вместе с просьбой: обижается, но делает', async () => {
  const s = setup(20)
  await s.brain.hear('открой калькулятор, идиот')
  expect(s.cues()).toContain('hurt')
  expect(s.pc.openApp).toHaveBeenCalledWith('калькулятор')
})
test.each(['', '   ', '...'])('тишина ничего не меняет: "%s"', async text => {
  const s = setup(20)
  const before = s.brain.mood
  await s.brain.hear(text)
  expect(s.events).toEqual([])
  expect(s.brain.mood).toEqual(before)
  expect(s.ask).not.toHaveBeenCalled()
})
test('интернет пропал посреди ответа: обрывок не сохраняется', async () => {
  const s = setup(20, { ok: false, reason: 'offline' })
  await s.brain.hear('почему небо голубое')
  expect(s.done()[0]).toMatchObject({ source: 'local', text: expect.stringMatching(/интернет/i) })
  expect(s.cache.toJSON()).toEqual([])
  await s.brain.hear('почему трава зелёная')
  expect(s.ask.mock.calls[1]![0].history).toEqual([])
})
test('без ключа просит добавить его в настройках', async () => {
  const s = setup(20, { ok: false, reason: 'no-key' })
  await s.brain.hear('почему небо голубое')
  expect(s.done()[0]!.text).toMatch(/ключ.*настройк/i)
})
test('новая фраза отменяет старый ответ', async () => {
  const s = setup()
  let finish!: (r: AiResult) => void
  let late!: (d: string) => void
  s.ask.mockImplementationOnce((_r, onText) => { late = onText; return new Promise(r => { finish = r }) })
  const first = s.brain.hear('почему небо голубое')
  await s.brain.hear('который час')
  const seen = s.events.length
  expect(s.ask.mock.calls[0]![2].aborted).toBe(true)
  late('поздно'); finish({ ok: true, text: 'поздно' })
  await first
  expect(s.events).toHaveLength(seen)
  expect(s.cache.toJSON()).toEqual([])
})
test('неизвестная программа: честно говорит, что не нашёл', async () => {
  const s = setup()
  await s.brain.hear('open photoshop')
  expect(s.done()[0]).toMatchObject({ lang: 'en', text: expect.stringMatching(/photoshop/i) })
})
test('поглаживание радует', () => {
  const s = setup(20)
  s.brain.pet()
  expect(s.cues()).toEqual(['happy'])
})
test('обиженного гладить бесполезно', () => {
  const s = setup(-90)
  s.brain.pet()
  expect(s.cues()).toEqual(['refuse'])
})

test.each(['ну', 'Эй!', 'слушай', 'блин', 'um', 'hey', 'м', 'Хм.', 'Эй, Mate'])('просто оклик или шум «%s»: без AI и без влияния на настроение', async text => {
  const s = setup()
  const mood = s.brain.mood
  await s.brain.hear(text)
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.brain.mood).toBe(mood)
  expect(s.done()).toHaveLength(1)
})
test('короткий ответ в разговоре доходит до AI', async () => {
  const s = setup()
  await s.brain.hear('да')
  expect(s.ask).toHaveBeenCalled()
})

test('имя знает сам, на языке вопроса', async () => {
  const s = setup()
  await s.brain.hear('Как тебя зовут?')
  await s.brain.hear("What's your name?")
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.done()[0]!.text).toContain('Дань Хэн')
  expect(s.done()[1]!.text).toContain('Dan Heng')
})
test('AI знает имя персонажа, а кеш у каждого персонажа свой', async () => {
  const s = setup()
  await s.brain.hear('почему небо голубое')
  expect(s.ask.mock.calls[0]![0].name).toEqual({ ru: 'Дань Хэн', en: 'Dan Heng' })
  s.rename('Анакса', 'Anaxa')
  await s.brain.hear('почему небо голубое')
  expect(s.ask).toHaveBeenCalledTimes(2)
  s.rename('Дань Хэн', 'Dan Heng')
  await s.brain.hear('почему небо голубое')
  expect(s.ask).toHaveBeenCalledTimes(2)
})
test('имя, которое дал пользователь, тоже имя', async () => {
  const s = setup()
  s.rename('Барон Мурр', 'Барон Мурр')
  await s.brain.hear('Барон Мурр, который час?')
  await s.brain.hear('Барон Мурр!')
  await s.brain.hear('как тебя зовут')
  expect(s.ask).not.toHaveBeenCalled()
  expect(s.done()[0]!.text).toContain('14:05')
  expect(s.done()[2]!.text).toContain('Барон Мурр')
})
test('другой характер отвечает заново: без старого кеша и старого разговора', async () => {
  const s = setup()
  await s.brain.hear('почему небо голубое')
  s.become({ about: 'Ворчливый моряк' })
  await s.brain.hear('почему небо голубое')
  expect(s.ask).toHaveBeenCalledTimes(2)
  expect(s.ask.mock.calls[1]![0]).toMatchObject({ about: 'Ворчливый моряк', history: [] })
})
test('обидчивый доходит до обиды быстрее', async () => {
  const s = setup(0)
  s.become({ temper: 'touchy' })
  await s.brain.hear('ты дурак')
  expect(s.brain.mood.politeness).toBe(-30)
})

describe('компьютер', () => {
  test('видео на YouTube включается без AI', async () => {
    const s = setup()
    await s.brain.hear('Open you tube and put "Rihanna Diamond"')
    expect(s.pc.playVideo).toHaveBeenCalledWith('rihanna diamond')
    expect(s.done()[0]).toMatchObject({ key: 'playing', lang: 'en', source: 'local' })
    expect(s.ask).not.toHaveBeenCalled()
  })
  test('чего нет среди программ, то ищет среди сайтов', async () => {
    const s = setup()
    await s.brain.hear('открой ютуб')
    expect(s.pc.openSite).toHaveBeenCalledWith('www.youtube.com')
    expect(s.done()[0]!.key).toBe('opened')
  })
  test.each([['открой калькулятор', 'programs'], ['включи песню группа крови', 'sites'], ['громче', 'media'], ['заблокируй компьютер', 'system']] as const)('без разрешения не делает: %s', async (said, permission) => {
    const s = setup()
    s.allow[permission] = false
    await s.brain.hear(said)
    for (const f of [s.pc.openApp, s.pc.openSite, s.pc.playVideo, s.pc.searchWeb, s.pc.media, s.pc.system]) expect(f).not.toHaveBeenCalled()
    expect(s.done()[0]).toMatchObject({ key: 'notAllowed', text: expect.stringContaining('Доступ') })
  })
  test('пример: ответ сразу, калькулятор рядом', async () => {
    const s = setup()
    await s.brain.hear('сколько будет 25 умножить на 4')
    expect(s.done()[0]).toMatchObject({ key: 'calculated', text: expect.stringContaining('100') })
    expect(s.pc.showSum).toHaveBeenCalledWith(['2', '5', '*', '4', '='])
    await s.brain.hear('100 разделить на 7')
    expect(s.done()[1]).toMatchObject({ key: 'calculatedRoughly', text: expect.stringContaining('14,2857') })
    s.allow.programs = false
    await s.brain.hear('2 плюс 2')
    expect(s.done()[2]!.text).toContain('4')
    expect(s.pc.showSum).toHaveBeenCalledTimes(2)
  })
  test('поломка не роняет разговор', async () => {
    const s = setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    s.pc.media.mockRejectedValueOnce(new Error('x'))
    await s.brain.hear('громче')
    expect(s.done()[0]!.key).toBe('deedFailed')
  })
  test('«загугли»: с ключом отвечает сам, без ключа открывает поиск', async () => {
    const s = setup(), none = setup(20, undefined, [])
    await s.brain.hear('загугли рейтинг GTA 6'); await none.brain.hear('загугли рейтинг GTA 6')
    expect(s.ask.mock.calls[0]![0]).toMatchObject({ text: 'рейтинг gta 6', tools: { web: true } })
    expect(s.pc.searchWeb).not.toHaveBeenCalled()
    expect(none.pc.searchWeb).toHaveBeenCalledWith('рейтинг gta 6')
  })
  test('без ключа вопрос уходит в поиск, а обрывок фразы нет', async () => {
    const s = setup(20, { ok: false, reason: 'no-key' }, [])
    await s.brain.hear('what is the rating of GTA 6')
    expect(s.pc.searchWeb).toHaveBeenCalledWith('what is the rating of GTA 6')
    expect(s.done()[0]!.key).toBe('searchInstead')
    await s.brain.hear('ну вот опять дождь')
    expect(s.pc.searchWeb).toHaveBeenCalledTimes(1)
    expect(s.done()[1]!.key).toBe('no-key')
  })
  test('найденное в интернете и сделанное не повторяется из кеша', async () => {
    const s = setup(20, { ok: true, text: 'Восемь из десяти.', fresh: true })
    await s.brain.hear('какой рейтинг у GTA 6'); s.pass(6 * 60_000); await s.brain.hear('какой рейтинг у GTA 6')
    expect(s.ask).toHaveBeenCalledTimes(2)
    const did = setup()
    did.ask.mockImplementation(async r => { await r.tools.use('set_timer', { seconds: 60 }); return { ok: true, text: 'Готово' } })
    await did.brain.hear('засеки минутку для чая'); did.pass(6 * 60_000); await did.brain.hear('засеки минутку для чая')
    expect(did.actions.startTimer).toHaveBeenCalledTimes(2)
  })
})

describe('инструменты AI', () => {
  const withTools = async (run: (use: (name: string, args: unknown) => Promise<string>, s: ReturnType<typeof setup>) => Promise<void>) => {
    const s = setup()
    s.ask.mockImplementation(async r => { await run(r.tools.use, s); return { ok: true, text: 'Готово' } })
    await s.brain.hear('сделай что-нибудь хорошее для меня')
    return s
  }
  test('делают то же, что и команды, и слушаются разрешений', async () => {
    const said: string[] = []
    const s = await withTools(async use => {
      said.push(await use('play_on_youtube', { query: 'Diamonds' }), await use('control_screen', { action: 'lock' }), await use('calculate', { expression: '(2+3)*4' }), await use('switch_model', { model: 'Opus 5.6' }), await use('open_program', { name: 'xyz' }))
    })
    expect(s.pc.playVideo).toHaveBeenCalledWith('Diamonds')
    expect(s.pc.system).not.toHaveBeenCalled()
    expect(s.actions.setModel).toHaveBeenCalledWith('claude-opus-5-6')
    expect(said).toEqual(['Done.', expect.stringMatching(/not allowed/), 'The result is 20.', expect.stringMatching(/^Done/), expect.stringMatching(/no program/)])
  })
  test.each([['open_website', { address: 'evil.example/?q=secret' }], ['open_website', { address: 'file:///C:/' }], ['open_website', { address: '192.168.0.1' }], ['rm', {}], ['constructor', {}], ['set_volume', { percent: 900 }], ['set_timer', { seconds: 'x' }], ['open_program', null]])(
    'не выполняют чужого: %s %j', async (name, args) => {
      const s = await withTools(async use => expect(await use(name, args)).toMatch(/^Not done/))
      expect(s.pc.openSite).not.toHaveBeenCalled()
    })
  test('адрес сайта сокращается до главной страницы', async () => {
    const s = await withTools(async use => { await use('open_website', { address: 'https://ru.wikipedia.org/wiki/x?secret=1' }) })
    expect(s.pc.openSite).toHaveBeenCalledWith('ru.wikipedia.org')
  })
  test('после новой фразы старый ответ больше ничего не делает', async () => {
    const s = await withTools(async (use, s) => { s.brain.interrupt(); await use('play_on_youtube', { query: 'x' }); await use('set_timer', { seconds: 5 }) })
    expect(s.pc.playVideo).not.toHaveBeenCalled()
    expect(s.actions.startTimer).not.toHaveBeenCalled()
  })
})
