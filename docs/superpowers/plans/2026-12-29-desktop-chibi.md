# Mate, версия 1: план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Чиби-персонаж поверх рабочего стола Windows, который слушает голос, сам выполняет простые команды, обижается на грубость и передаёт сложные вопросы Claude по ключу пользователя.

**Architecture:** Вся логика (вежливость, настроение, команды, кеш, выбор слоя) лежит в `src/core` на чистом TypeScript без Electron и покрыта тестами. Главный процесс владеет окном, ключом, Claude, таймерами и распознаванием речи. Окно персонажа только рисует и передаёт жесты.

**Tech Stack:** Electron 45.8, electron-vite 6, Vite 8, React 19.3, TypeScript 7.1, three 0.188, @pixiv/three-vrm 3.7, sherpa-onnx-node 2.0.4, @anthropic-ai/sdk 1.25, zod 4.6, Vitest 5, @playwright/test 1.66, electron-builder 26.

**Spec:** [2026-12-29-desktop-chibi-design.md](../specs/2026-12-29-desktop-chibi-design.md)

## Global Constraints

- Только Windows 11 x64. Языки фраз: русский и английский.
- `src/core` не импортирует `electron`, `fs` и сеть. Время и случайность приходят параметрами `now: number` и `random: () => number`.
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Все данные IPC проверяются zod в главном процессе.
- API-ключ не покидает главный процесс, не пишется в логи и в открытом виде на диск.
- Claude: `claude-haiku-5-5` по умолчанию, на выбор `claude-sonnet-5-6` и `claude-opus-5-6`, смена голосом и в настройках, `effort: "low"`, `thinking: {type: "adaptive"}`, история только текстом, последние 12 реплик.
- Claude не получает инструментов. Его текст никогда не выполняется и показывается как обычный текст, не HTML.
- Регулярка `\b` не работает с кириллицей: слова сравниваем только после разбиения `tokenize`.
- Точные числа настроения берём из таблиц спецификации.

## Review Focus

1. Обычное слово похоже на мат («страховка», «употреблять», «команда», `class`, `assist`): персонаж не обижается. → Задача 2
2. Грубое слово с отрицанием («ты не дурак»): это не оскорбление. → Задача 2
3. Кнопку подержали молча или записался шум: настроение не меняется, запрос к AI не уходит. → Задачи 6 и 11
4. Интернет пропал посреди ответа: персонаж говорит об этом, обрывок не попадает в кеш и историю, потраченные токены учтены. → Задачи 6 и 9
5. Монитор отключили или панель задач переехала: персонаж оказывается на видимом экране. → Задача 4

## Файлы

| Путь | Ответственность |
|---|---|
| `src/shared/types.ts`, `src/shared/ipc.ts` | Общие типы; имена каналов и схемы zod |
| `src/core/text.ts` | `tokenize`, `detectLang` |
| `src/core/politeness.ts`, `src/core/lexicon.ts` | Сигналы вежливости; словари |
| `src/core/mood.ts` | Состояние и уровни настроения, отказы |
| `src/core/intents.ts`, `src/core/duration.ts` | Готовые команды; «пять минут» → мс |
| `src/core/answerCache.ts` | Кеш ответов |
| `src/core/brain.ts`, `src/core/replies.ts` | Выбор слоя; тексты реплик |
| `src/main/window.ts`, `src/main/motion.ts` | Окно персонажа; ходьба, падение |
| `src/main/store.ts`, `src/main/secrets.ts` | Настройки в JSON; ключ через `safeStorage` |
| `src/main/apps.ts`, `src/main/timers.ts` | Ярлыки «Пуска»; таймеры |
| `src/main/claude.ts` | Запросы к Claude |
| `src/main/speech/{model,recognizer,worker}.ts` | Загрузка модели; распознавание в отдельном процессе |
| `src/preload/index.ts` | Узкий мост `window.mate` |
| `src/renderer/companion/*` | Сцена, анимации, жесты, облачко, голос |
| `src/renderer/settings/*` | Окно настроек |

---

### Task 1: Каркас и прозрачное окно

**Files:**
- Create: `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `.gitignore`, `src/main/index.ts`, `src/main/window.ts`, `src/preload/index.ts`, `src/shared/types.ts`, `src/shared/ipc.ts`, `src/renderer/companion/{index.html,main.tsx}`
- Test: `tests/e2e/window.spec.ts`

**Interfaces:**
- Produces: `createCompanionWindow(): BrowserWindow` (320×360, `transparent`, `frame: false`, `focusable: false`, `skipTaskbar: true`, `alwaysOnTop: true`, `hasShadow: false`, `resizable: false`); `setClickThrough(win: BrowserWindow, on: boolean): void`
- Produces в `types.ts`: `Lang = 'ru' | 'en'`; `MoodLevel = 'joyful' | 'friendly' | 'neutral' | 'grumpy' | 'offended'`; `Turn = { role: 'user' | 'assistant'; text: string }`; `ModelId` (три ID из Global Constraints); `CharacterCue = 'idle' | 'walk' | 'sit' | 'sleep' | 'listen' | 'think' | 'talk' | 'dance' | 'wave' | 'refuse' | 'hurt' | 'happy' | 'held' | 'fall'`

- [ ] **Step 1:** `git init`, создать `package.json` с версиями из Tech Stack и скриптами `dev`, `build`, `typecheck`, `test` (`vitest run`), `test:e2e` (`electron-vite build && playwright test`). В `.gitignore`: `node_modules`, `out`, `dist`, `test-results`, `.env*`.
- [ ] **Step 2: падающий e2e-тест**

```ts
test('окно прозрачное, поверх всех, без фокуса и с изоляцией', async () => {
  const app = await electron.launch({ args: ['.'] })
  await app.firstWindow()
  const s = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    const p = w.webContents.getLastWebPreferences()!
    return { top: w.isAlwaysOnTop(), focusable: w.isFocusable(), size: w.getSize(), bg: w.getBackgroundColor(),
             iso: p.contextIsolation, sandbox: p.sandbox, node: p.nodeIntegration }
  })
  expect(s).toEqual({ top: true, focusable: false, size: [320, 360], bg: '#00000000', iso: true, sandbox: true, node: false })
  await app.close()
})
```

- [ ] **Step 3:** `npm run test:e2e`, ожидается FAIL.
- [ ] **Step 4:** Реализовать окно. `setClickThrough` вызывает `win.setIgnoreMouseEvents(on, { forward: true })`. CSP в `index.html`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob:`. Запретить `window.open` и любую навигацию. Второй запуск программы не создаёт второго персонажа (`requestSingleInstanceLock`).
- [ ] **Step 5:** `npm run typecheck` и `npm run test:e2e`, ожидается PASS.
- [ ] **Step 6:** Commit `feat: transparent companion window`.

### Task 2: Вежливость

**Files:** Create `src/core/{text,lexicon,politeness}.ts`. Test: `tests/core/politeness.test.ts`

**Interfaces:**
- Produces: `tokenize(s: string): string[]` (нижний регистр, `ё`→`е`, только буквы и цифры); `detectLang(s: string): Lang` (кириллицы не меньше половины букв → `ru`)
- Produces: `PolitenessSignal = 'please' | 'thanks' | 'praise' | 'apology' | 'swear' | 'insult'`; `readPoliteness(s: string): Set<PolitenessSignal>`; `stripSocial(tokens: string[]): string[]` (убирает вежливые, грубые слова и слова-паразиты)

- [ ] **Step 1: падающие тесты**

```ts
const cases: [string, PolitenessSignal[]][] = [
  ['Поставь таймер, пожалуйста', ['please']],
  ['Спасибо большое, ты молодец', ['thanks', 'praise']],
  ['Извини, я был не прав', ['apology']],
  ['Thank you, could you please help', ['thanks', 'please']],
  ['Ты дурак', ['insult']], ['you are stupid', ['insult']], ['заткнись', ['insult']],
  ['Ты дурак, затыкнись.', ['insult']], // так это слово реально слышит модель
  ['Да блин, опять эта хрень сломалась', ['swear']],
  ['Ты не дурак', []], ['you are not stupid', []],
  ['Моя страховка от дурака', []], ['Не употреблять после еды', []],
  ['Команда для мандарина', []], ['assist the class', []], ['Scunthorpe', []],
  ['Который час', []], ['', []],
]
test.each(cases)('%s', (text, want) => expect(readPoliteness(text)).toEqual(new Set(want)))
```

- [ ] **Step 2:** `npx vitest run tests/core/politeness.test.ts`, ожидается FAIL.
- [ ] **Step 3:** Реализовать. Словарь хранит списки по языкам и категориям: точные слова, начала слов и фразы. Начала слов проверяются только с начала токена и с явным списком исключений. `insult` требует грубого слова и обращения (`ты`, `тебя`, `you`, `your` в пределах 3 токенов) либо грубого приказа из списка («заткнись», «shut up», «отвали»). Отрицание (`не`, `not`, `isn't`) до двух токенов перед словом снимает сигнал. При `insult` сигнал `swear` не добавляется.
- [ ] **Step 4:** Тест, ожидается PASS. Commit `feat: politeness detection`.

### Task 3: Настроение и отказы

**Files:** Create `src/core/mood.ts`. Test: `tests/core/mood.test.ts`

**Interfaces:**
- Consumes: `PolitenessSignal`
- Produces: `interface MoodState { politeness: number; updatedAt: number; lastThanksAt: number | null; lastPraiseAt: number | null; lastPetAt: number | null; fatigue: number }`
- Produces: `initialMood(now): MoodState`; `hear(s: MoodState, signals: Set<PolitenessSignal>, now): MoodState`; `pet(s, now): MoodState`; `tire(s, now): MoodState` (+2 усталости за танец, максимум 10, −1 в минуту); `moodScore(s, now): number`; `moodLevel(s, now): MoodLevel`; `refuses(level: MoodLevel, polite: boolean, random: () => number): boolean`

- [ ] **Step 1: падающие тесты**

```ts
const T = new Date(2026, 11, 29, 14).getTime(), MIN = 60_000, H = 60 * MIN
const at = (p: number): MoodState => ({ ...initialMood(T), politeness: p })
const say = (s: MoodState, x: PolitenessSignal[], t = T) => hear(s, new Set(x), t).politeness

test('начало', () => expect(initialMood(T).politeness).toBe(10))
test('таблица очков', () => {
  expect(say(at(0), ['please'])).toBe(4)
  expect(say(at(0), ['please', 'thanks'])).toBe(10)
  expect(say(at(0), ['praise'])).toBe(8)
  expect(say(at(-60), ['apology'])).toBe(-50)
  expect(say(at(20), ['apology'])).toBe(22)
  expect(say(at(0), ['swear'])).toBe(-8)
  expect(say(at(0), ['insult'])).toBe(-20)
})
test('без вежливости остывает только до нуля', () => {
  expect(say(at(5), [])).toBe(4); expect(say(at(0), [])).toBe(0); expect(say(at(-30), [])).toBe(-30)
})
test('частое спасибо не накручивает', () => {
  const a = hear(at(0), new Set(['thanks']), T)
  expect(say(a, ['thanks'], T + 30_000)).toBeCloseTo(6, 0)
  expect(say(a, ['thanks'], T + 61_000)).toBeCloseTo(12, 0)
})
test('возврат к нулю 4 в час; часы назад не ломают', () => {
  expect(moodScore(at(-80), T + 5 * H)).toBe(-60)
  expect(moodScore(at(-80), T + 48 * H)).toBe(0)
  expect(moodScore(at(-80), T - 5 * H)).toBe(-80)
})
test('без грубости не бывает ворчливым', () => {
  const night = new Date(2026, 11, 29, 2).getTime()
  let s: MoodState = { ...initialMood(night), politeness: 0 }
  for (let i = 0; i < 20; i++) s = tire(s, night)
  expect(moodScore(s, night)).toBe(-15); expect(moodLevel(s, night)).toBe('neutral')
})
test.each([[50, 'joyful'], [49, 'friendly'], [15, 'friendly'], [14, 'neutral'], [-15, 'neutral'], [-16, 'grumpy'], [-50, 'grumpy'], [-51, 'offended']])(
  '%i → %s', (p, l) => expect(moodLevel(at(p), T)).toBe(l))
test('отказы', () => {
  expect(refuses('friendly', false, () => 0)).toBe(false)
  expect(refuses('grumpy', false, () => 0.39)).toBe(true)
  expect(refuses('grumpy', false, () => 0.4)).toBe(false)
  expect(refuses('grumpy', true, () => 0)).toBe(false)
  expect(refuses('offended', true, () => 0.99)).toBe(true)
})
```

- [ ] **Step 2:** Запустить, ожидается FAIL. **Step 3:** Реализовать по таблицам спецификации: сначала затухание за `max(0, now - updatedAt)`, затем сигналы, затем предел −20 за фразу и границы ±100. **Step 4:** PASS. Commit `feat: mood driven by politeness`.

### Task 4: Ходьба, падение, мониторы

**Files:** Create `src/main/motion.ts`; modify `src/main/window.ts`. Test: `tests/main/motion.test.ts`

**Interfaces:**
- Produces: `Rect = { x; y; width; height }` (числа); `Motion = { mode: 'stand' | 'walk' | 'held' | 'fall'; x: number; y: number; vy: number; targetX: number | null }`; `stepMotion(m: Motion, area: Rect, size: { width: number; height: number }, dtMs: number): Motion`; `rescue(m: Motion, areas: Rect[], size): Motion`

- [ ] **Step 1: падающие тесты**

```ts
const A = { x: 0, y: 0, width: 1920, height: 1040 }, S = { width: 320, height: 360 }
const base: Motion = { mode: 'stand', x: 100, y: 680, vy: 0, targetX: null }
test('идёт 60 px/с и останавливается у цели', () => {
  expect(stepMotion({ ...base, mode: 'walk', targetX: 400 }, A, S, 1000).x).toBe(160)
  expect(stepMotion({ ...base, mode: 'walk', targetX: 110 }, A, S, 1000)).toMatchObject({ x: 110, mode: 'stand', targetX: null })
})
test('падает и встаёт на панель задач', () => {
  let m: Motion = { ...base, mode: 'fall', y: 0 }
  for (let i = 0; i < 300; i++) m = stepMotion(m, A, S, 16)
  expect(m).toMatchObject({ mode: 'stand', y: 680, vy: 0 })
})
test('монитор пропал: возвращается на видимый', () =>
  expect(rescue({ ...base, x: 2500, y: 300 }, [A], S)).toMatchObject({ x: 1600, mode: 'fall' }))
test('панель задач выросла: встаёт выше', () =>
  expect(stepMotion(base, { ...A, height: 1000 }, S, 16).y).toBe(640))
```

- [ ] **Step 2:** FAIL. **Step 3:** Реализовать: ускорение падения 2400 px/с², `workArea` берётся с монитора под центром окна, шаг 33 мс при движении и 500 мс в покое. `display-removed` и `display-metrics-changed` вызывают `rescue`. **Step 4:** PASS. Commit `feat: walking and falling`.

### Task 5: Готовые команды

**Files:** Create `src/core/{duration,intents}.ts`. Test: `tests/core/intents.test.ts`

**Interfaces:**
- Consumes: `tokenize`, `stripSocial`
- Produces: `parseDuration(tokens: string[]): number | null` (мс)
- Produces: `Intent = { kind: 'time' | 'date' | 'greet' | 'bye' | 'howAreYou' | 'thanks' | 'praise' | 'apology' | 'dance' | 'joke' | 'chat' | 'sleep' | 'wake' | 'help' | 'cancelTimer' } | { kind: 'timer'; ms: number } | { kind: 'timerNeedsDuration' } | { kind: 'switchModel'; model: ModelId | null } | { kind: 'whichModel' } | { kind: 'openApp'; name: string }`; `matchIntent(s: string): Intent | null`; `isWhim(i: Intent): boolean` (`dance`, `joke`, `chat`)

- [ ] **Step 1: падающие тесты**

```ts
test.each<[string, Intent | null]>([
  ['Который час?', { kind: 'time' }], ['what time is it please', { kind: 'time' }],
  ['Поставь таймер на пять минут', { kind: 'timer', ms: 300_000 }],
  ['Поставь таймер на 5 минут, пожалуйста.', { kind: 'timer', ms: 300_000 }], // модель пишет числа цифрами
  ['таймер на полтора часа', { kind: 'timer', ms: 5_400_000 }],
  ['таймер на полчаса', { kind: 'timer', ms: 1_800_000 }],
  ['set a timer for 1 hour 20 minutes', { kind: 'timer', ms: 4_800_000 }],
  ['таймер на двадцать пять секунд', { kind: 'timer', ms: 25_000 }],
  ['поставь таймер', { kind: 'timerNeedsDuration' }],
  ['Открой калькулятор, пожалуйста', { kind: 'openApp', name: 'калькулятор' }],
  ['open visual studio code', { kind: 'openApp', name: 'visual studio code' }],
  ['Переключись на Опус, пожалуйста', { kind: 'switchModel', model: 'claude-opus-5-6' }],
  ['смени модель на хайку', { kind: 'switchModel', model: 'claude-haiku-5-5' }],
  ['switch to sonnet', { kind: 'switchModel', model: 'claude-sonnet-5-6' }],
  ['смени модель', { kind: 'switchModel', model: null }], ['какая у тебя модель', { kind: 'whichModel' }],
  ['какая модель айфона лучше', null],
  ['станцуй', { kind: 'dance' }], ['расскажи шутку', { kind: 'joke' }],
  ['Спасибо!', { kind: 'thanks' }], ['Спасибо, который час', { kind: 'time' }],
  ['который час был в Токио, когда началась олимпиада', null],
  ['почему люди говорят спасибо', null], ['открой мне смысл этой книги своими словами', null],
])('%s', (s, want) => expect(matchIntent(s)).toEqual(want))
```

- [ ] **Step 2:** FAIL. **Step 3:** Реализовать. Команда срабатывает, только если после `stripSocial` шаблон покрывает всю фразу; лишние слова означают вопрос для AI. `openApp` принимает до 4 слов названия. Числа понимаются и цифрами, и словами до 59 на двух языках, предел таймера 24 часа. **Step 4:** PASS. Commit `feat: offline commands`.

### Task 6: Кеш и выбор слоя

**Files:** Create `src/core/{answerCache,replies,brain}.ts`. Test: `tests/core/answerCache.test.ts`, `tests/core/brain.test.ts`

**Interfaces:**
- Consumes: всё из задач 2, 3, 5
- Produces: `class AnswerCache { constructor(entries?: CacheEntry[]); get(q: string, now: number): string | null; put(q: string, answer: string, now: number): void; toJSON(): CacheEntry[] }`; `isCacheable(q: string): boolean`; `CacheEntry = { key: string; answer: string; at: number }`
- Produces: `AiFailure = 'no-key' | 'bad-key' | 'no-credit' | 'rate-limit' | 'offline' | 'refused' | 'daily-limit' | 'failed'`; `AiResult = { ok: true; text: string } | { ok: false; reason: AiFailure }`; `interface AiPort { ask(r: { text: string; lang: Lang; mood: MoodLevel; history: Turn[] }, onText: (delta: string) => void, signal: AbortSignal): Promise<AiResult> }`
- Produces: `interface ActionPort { startTimer(ms: number): void; cancelTimers(): number; openApp(name: string): Promise<'opened' | 'not-found'>; getModel(): ModelId; setModel(m: ModelId): void }`
- Produces: `BrainEvent = { type: 'cue'; cue: CharacterCue } | { type: 'text'; delta: string } | { type: 'done'; text: string; lang: Lang; source: 'local' | 'cache' | 'ai' }`; `class Brain { constructor(d: { ai: AiPort; actions: ActionPort; cache: AnswerCache; mood: MoodState; now: () => number; random: () => number; emit: (e: BrainEvent) => void }); hear(text: string): Promise<void>; pet(): void; readonly mood: MoodState }`
- Produces: `reply(key: ReplyKey, lang: Lang, level: MoodLevel, random: () => number, vars?: Record<string, string>): string`

- [ ] **Step 1: падающие тесты кеша**

```ts
test('совпадает без вежливости и пунктуации', () => {
  const c = new AnswerCache(); c.put('Почему небо голубое?', 'Рассеяние', 0)
  expect(c.get('скажи пожалуйста, почему небо голубое', 1)).toBe('Рассеяние')
})
test('порядок и смысл важны', () => {
  const c = new AnswerCache(); c.put('кто победил Рим', 'X', 0)
  expect(c.get('кого победил Рим', 1)).toBeNull(); expect(c.get('Рим победил кто', 1)).toBeNull()
})
test('живёт 7 дней, не больше 500', () => {
  const c = new AnswerCache(); c.put('что такое атом', 'A', 0)
  expect(c.get('что такое атом', 7 * 86_400_000 + 1)).toBeNull()
  for (let i = 0; i < 501; i++) c.put(`что такое ${i}`, 'x', i)
  expect(c.toJSON()).toHaveLength(500)
})
test.each(['какая сегодня погода', 'курс доллара', 'latest news', 'а почему?', 'расскажи подробнее'])('не кешируем: %s', q => expect(isCacheable(q)).toBe(false))
```

- [ ] **Step 2: падающие тесты Brain** с поддельными `ai` и `actions`, каждый проверяет одно:
  - `'который час'`: `ai.ask` не вызван, `source: 'local'`.
  - Вопрос дважды: `ai.ask` вызван один раз, второй ответ `source: 'cache'`.
  - Второй вопрос сразу после первого уходит в `ai.ask` с `history` из двух реплик.
  - `politeness: -80`, «станцуй пожалуйста»: сигнал `refuse`, `dance` нет.
  - `politeness: -80`, «таймер на 5 минут»: `startTimer(300_000)` вызван.
  - `politeness: -80`, вопрос: `ai.ask` вызван с `mood: 'offended'`, ответ не попал в кеш.
  - `politeness: -80`, «переключись на опус»: `setModel('claude-opus-5-6')` вызван, `ai.ask` не вызван.
  - «ты дурак»: сигнал `hurt`, `ai.ask` не вызван, `politeness` упала на 20.
  - `''`, `'   '`, `'...'`: событий нет, настроение то же, `ai.ask` не вызван.
  - `ai` отдал часть текста и вернул `offline`: реплика об интернете, кеш и история пусты.
  - `no-key`: реплика просит добавить ключ в настройках.
  - Новый `hear` во время ответа отменяет прежний через `signal`, от старого событий больше нет.
- [ ] **Step 3:** FAIL. **Step 4:** Реализовать. Порядок в `hear`: пустая фраза → настроение → команда (для прихоти сначала `refuses`) → чисто социальная фраза → кеш → `think` и AI. История живёт 5 минут без общения. В кеш пишется только ответ `ok`, при пустой истории, `isCacheable` и уровне не ниже `neutral`. В `replies.ts` не меньше трёх вариантов на ключ, язык и группу настроения (тёплая, обычная, сухая). **Step 5:** PASS. Commit `feat: layered brain`.

### Task 7: Таймеры и запуск программ

**Files:** Create `src/main/{timers,apps}.ts`. Test: `tests/main/timers.test.ts`, `tests/main/apps.test.ts`

**Interfaces:**
- Produces: `class Timers { constructor(onDone: (late: boolean) => void, now: () => number); start(ms: number): void; cancelAll(): number; check(): void }`; `AppEntry = { name: string; path: string }`; `scanStartMenu(dirs: string[]): Promise<AppEntry[]>`; `findApp(q: string, apps: AppEntry[]): AppEntry | null`

- [ ] **Step 1: падающие тесты**

```ts
const apps = ['Google Chrome', 'Visual Studio Code', 'Visual Studio 2026', 'Telegram', 'Uninstall Telegram'].map(name => ({ name, path: name }))
test.each([['chrome', 'Google Chrome'], ['хром', 'Google Chrome'], ['телеграм', 'Telegram'], ['visual studio code', 'Visual Studio Code'], ['vs code', 'Visual Studio Code']])(
  '%s', (q, name) => expect(findApp(q, apps)?.name).toBe(name))
test.each(['uninstall telegram', '..\\..\\cmd', 'фывапр', ''])('не находит: %s', q => expect(findApp(q, apps)).toBeNull())
test('таймер после сна компьютера срабатывает один раз с late', () => {
  let t = 0; const done = vi.fn(); const x = new Timers(done, () => t)
  x.start(60_000); t = 3_600_000; x.check(); x.check()
  expect(done.mock.calls).toEqual([[true]])
})
```

- [ ] **Step 2:** FAIL. **Step 3:** Реализовать. Таймер хранит время окончания, `check` вызывается раз в секунду, `late` значит опоздание больше минуты. Поиск: точное имя → все слова запроса → словарь русских названий (хром, телеграм, калькулятор, блокнот, проводник, ворд, эксель, стим, дискорд). Ярлыки с `uninstall`, `удалить`, `удаление` исключаются. Калькулятор, блокнот и проводник заданы фиксированными путями в `System32` и `Windows`. Запуск через `shell.openPath(entry.path)`. **Step 4:** PASS. Commit `feat: timers and app launcher`.

### Task 8: Настройки и ключ

**Files:** Create `src/main/{store,secrets}.ts`. Test: `tests/main/store.test.ts`, `tests/main/secrets.test.ts`

**Interfaces:**
- Produces: `Settings = { model: ModelId; quiet: boolean; dailyTokenLimit: number; micDeviceId: string | null }`; `class JsonStore<T> { constructor(path: string, schema: ZodType<T>, fallback: T); read(): T; write(v: T): void }`; `class KeyVault { constructor(path: string, crypto: Pick<SafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>); save(key: string): 'saved' | 'invalid' | 'unavailable'; load(): string | null; clear(): void; has(): boolean }`

- [ ] **Step 1: падающие тесты:** значения по умолчанию `claude-haiku-5-5`, `quiet: false`, `200_000`, `null`; битый JSON даёт значения по умолчанию, а файл переименован в `*.broken`; запись идёт через временный файл и `rename`; ключ на диске не содержит исходной строки; `save(' sk-ant-abc \n')` сохраняет без пробелов; `save('hello')` → `invalid`; без шифрования → `unavailable` и файла нет; нерасшифрованный файл → `load()` возвращает `null`.
- [ ] **Step 2:** FAIL. **Step 3:** Реализовать. Файлы в `app.getPath('userData')`: `settings.json`, `mood.json`, `cache.json`, `usage.json`, `key.bin`. Ключ принимается, если начинается с `sk-ant-`. **Step 4:** PASS. Commit `feat: settings and encrypted key`.

### Task 9: Claude

**Files:** Create `src/main/claude.ts`. Test: `tests/main/claude.test.ts`

**Interfaces:**
- Consumes: `AiPort`, `AiResult`, `KeyVault.load`, `Settings`
- Produces: `buildRequest(r, model: ModelId)`; `class ClaudeAi implements AiPort { constructor(d: { getKey: () => string | null; getSettings: () => Settings; usage: UsageMeter; fetch?: typeof fetch }) }`; `class UsageMeter { constructor(store: JsonStore<{ day: string; tokens: number }>, now: () => number); add(tokens: number): void; today(): number }`

- [ ] **Step 1: падающие тесты** через подменённый `fetch` с SSE-ответами:

```ts
test('запрос', () => {
  const q = buildRequest({ text: 'Почему?', lang: 'ru', mood: 'offended', history: [] }, 'claude-opus-5-6')
  expect(q).toMatchObject({ model: 'claude-opus-5-6', max_tokens: 4000, thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
  expect(q.messages.at(-2)).toEqual({ role: 'user', content: 'Почему?' })
  expect(q.messages.at(-1)).toMatchObject({ role: 'system' })
  expect(q).not.toHaveProperty('tools')
})
test('промпт не зависит от настроения', () =>
  expect(buildRequest(r('joyful'), m).system).toEqual(buildRequest(r('offended'), m).system))
test('Haiku без fallbacks', () => expect(buildRequest(r('neutral'), 'claude-haiku-5-5')).not.toHaveProperty('fallbacks'))
```

  Ошибки: нет ключа → `no-key` без сети; 401 → `bad-key`; 402 → `no-credit`; 429 → `rate-limit`; обрыв соединения → `offline`; `stop_reason: 'refusal'` → `refused`; достигнут лимит → `daily-limit` без сети; прочее → `failed`. Учёт: ввод, вывод и кеш складываются; при обрыве после `message_start` входные токены учтены; новый день обнуляет счёт. Ключ не встречается ни в одном результате и сообщении ошибки.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Реализовать через `client.beta.messages.stream` и `finalMessage()`. Клиент создаётся с явным `apiKey`, чтобы не подхватить чужие данные входа из окружения. Ошибки различаются классами SDK, `APIConnectionError` проверяется раньше `APIError`. Системный промпт постоянный, с `cache_control: { type: 'ephemeral' }`: характер чиби, до трёх предложений, без Markdown и эмодзи (текст читается вслух), язык пользователя, честно признаёт, что он AI, если спросили, не обещает действий на компьютере. Последнее системное сообщение: уровень настроения, как он влияет на тон, и требование отвечать верно и полезно при любом настроении.
- [ ] **Step 4:** PASS. Commit `feat: Claude client`.

### Task 10: Персонаж

**Files:** Create `resources/character/default.vrm`, `resources/character/LICENSE.md`, `src/renderer/companion/{scene,chibi,poses}.ts`. Test: `tests/renderer/poses.test.ts`, `tests/e2e/character.spec.ts`

**Interfaces:**
- Consumes: `CharacterCue`, `MoodLevel`
- Produces: `applyChibi(vrm: VRM): void`; `poseAt(cue: CharacterCue, t: number): Pose` (`Pose` хранит углы нормализованных костей и смещение таза); `class CharacterScene { constructor(canvas: HTMLCanvasElement); load(url: string): Promise<void>; setCue(c: CharacterCue): void; setMood(l: MoodLevel): void; setMouth(open: number): void; hit(x: number, y: number): 'head' | 'body' | null; dispose(): void }`

- [ ] **Step 1:** Скачать `packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm` из `pixiv/three-vrm`, записать автора (pixiv Inc.) и ссылку https://vrm.dev/licenses/1.0/ в `LICENSE.md`.
- [ ] **Step 2: падающие тесты:** для каждого `CharacterCue` все углы `poseAt` конечны и не больше π на отрезке 0–10 с; `idle`, `walk`, `dance`, `sleep` непрерывны (скачок угла за 16 мс меньше 0,2 рад). E2E: после загрузки в кадре есть непрозрачные пиксели, угол кадра прозрачный, высота фигуры 180–220 px, отношение роста к голове 2,3–3,2.
- [ ] **Step 3:** FAIL. **Step 4:** Реализовать. `applyChibi` ставит масштаб сырым костям (`getRawBoneNode`): `hips` 0,55, `head` 2,1; затем ступни ставятся на пол и вызывается `springBoneManager.reset()`. Между позами плавный переход 250 мс. Эмоции: joyful → `happy`, grumpy → `angry` 0,5, offended → `angry` и поворот спиной на 140°, `hurt` → `sad`. Моргание раз в 2–6 с. Частота 30 кадров/с, во сне 10, при скрытом окне 0.
- [ ] **Step 5:** PASS. Снять по скриншоту на каждый `CharacterCue` в `test-results/cues/`, просмотреть их глазами и поправить позы, где тело пересекает само себя. Commit `feat: chibi character`.

### Task 11: Мышь и речь

**Files:** Create `src/renderer/companion/{gesture,mic}.ts`, `src/main/speech/{model,recognizer,worker}.ts`. Test: `tests/renderer/gesture.test.ts`, `tests/main/speech.test.ts`, `tests/fixtures/{ru,en}.wav`

**Interfaces:**
- Produces: `GestureEvent = 'click' | 'dragStart' | 'dragEnd' | 'talkStart' | 'talkEnd'`; `class Gesture { constructor(emit: (e: GestureEvent) => void); down(x: number, y: number, t: number): void; move(x: number, y: number, t: number): void; up(t: number): void; tick(t: number): void }`
- Produces: `ensureModel(dir: string, onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<string>`; `class Recognizer { constructor(modelDir: string); transcribe(pcm: Float32Array): Promise<string>; dispose(): void }` (16 кГц, моно)

- [ ] **Step 1: падающие тесты жестов**

```ts
const run = (f: (g: Gesture) => void) => { const e: GestureEvent[] = []; f(new Gesture(x => e.push(x))); return e }
test('клик', () => expect(run(g => { g.down(0, 0, 0); g.up(200) })).toEqual(['click']))
test('голос', () => expect(run(g => { g.down(0, 0, 0); g.tick(350); g.up(2000) })).toEqual(['talkStart', 'talkEnd']))
test('перенос', () => expect(run(g => { g.down(0, 0, 0); g.move(6, 0, 100); g.tick(400); g.up(900) })).toEqual(['dragStart', 'dragEnd']))
test('дрожание руки не мешает говорить', () => expect(run(g => { g.down(0, 0, 0); g.move(5, 0, 100); g.tick(350); g.move(40, 0, 900); g.up(1500) })).toEqual(['talkStart', 'talkEnd']))
```

- [ ] **Step 2: падающие тесты речи:** `ru.wav` содержит «таймер» и «пожалуйста»; `en.wav` содержит `calculator`; 2 с тишины и запись короче 300 мс дают `''`; неверная контрольная сумма удаляет файл и бросает ошибку; прерванная загрузка продолжается с того же байта; путь к модели с кириллицей и пробелом работает.
- [ ] **Step 3:** FAIL. **Step 4:** Реализовать.
  - Архив: `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-transducer-punct-giga-am-v4-ru-en-2026-11-28.tar.bz2`, SHA-256 `e4221f872c942dd8b552df3c855eb7a7a01ab11893a0aceae7578bef2b5b2b23`.
  - Распаковка через `%SystemRoot%\System32\tar.exe` (понимает bz2 и диск `C:`) с отдельной надписью «Распаковываю»: это может занять больше минуты. На диске нужно около 420 МБ на время установки и 250 МБ после, свободное место проверяется до загрузки. Архив после распаковки удаляется.
  - Настройки `OfflineRecognizer`: `transducer` из `encoder.int8.onnx`, `decoder.onnx`, `joiner.onnx`, `tokens.txt`, `modelType: 'nemo_transducer'`, `numThreads: 4`, `provider: 'cpu'`, `featureDim: 80`. Проверено 2026-12-29 в Node 24: загрузка 2,3 с, фраза 0,2 с, память около 340 МБ. В Electron это ещё не проверялось, поэтому с этого и начать задачу.
  - Распознавание идёт в `utilityProcess`, модель загружается при первом разговоре и выгружается через 10 минут простоя.
  - Тишина отсекается по громкости (RMS ниже 0,005) до распознавания.
  - Микрофон открывается по `talkStart` и закрывается по `talkEnd`, запись не длиннее 30 с. Разрешение `media` даётся только окну персонажа и только на звук.
- [ ] **Step 5:** PASS. Commit `feat: push-to-talk speech recognition`.

### Task 12: Сборка всего вместе

**Files:** Create `src/renderer/companion/{App.tsx,Bubble.tsx,voice.ts}`, `src/main/companion.ts`; modify `src/main/index.ts`, `src/preload/index.ts`, `src/shared/ipc.ts`. Test: `tests/e2e/conversation.spec.ts`

**Interfaces:**
- Consumes: `Brain`, `ClaudeAi`, `Timers`, `findApp`, `CharacterScene`, `Gesture`, `Recognizer`, `stepMotion`
- Produces: `window.mate: { onEvent(cb: (e: BrainEvent | StatusEvent) => void): () => void; gesture(e: GestureEvent, zone: 'head' | 'body'): void; speech(pcm: Float32Array): void; setHit(over: boolean): void; openMenu(): void }`; `StatusEvent = { type: 'mood'; level: MoodLevel } | { type: 'model'; done: number; total: number }`; `class Voice { speak(text: string, lang: Lang): void; stop(): void; onMouth: (open: number) => void }`

- [ ] **Step 1: падающие e2e-тесты** с переменной `MATE_TEST=1`, которая включает поддельный AI и канал ввода текста (в собранной программе канал отсутствует):
  - «который час» показывает облачко с текущим временем.
  - «ты дурак» меняет настроение, оно сохраняется после перезапуска.
  - Ответ AI `<img src=x onerror=alert(1)>` виден как текст.
  - Когда курсор над прозрачной зоной, окно пропускает клики, над персонажем ловит.
  - Меню по правой кнопке содержит: Настройки, Тихий режим, Скрыть, Выход.
- [ ] **Step 2:** FAIL. **Step 3:** Реализовать.
  - Сам по себе персонаж раз в 20–60 с гуляет, садится или осматривается; через 5 минут без общения спит; радостный машет рукой раз в 5–10 минут. Обиженный не гуляет.
  - Клик по голове вызывает `Brain.pet()` и `happy`, по телу только реакцию. Обиженный на клики отворачивается.
  - `Brain.mood` и кеш сохраняются в `mood.json` и `cache.json` после каждого изменения.
  - `hit` читает прозрачность пикселя под курсором не чаще 30 раз в секунду.
  - `Voice` использует `speechSynthesis` с голосом языка ответа, высота 1,5. Нет голоса для языка: только облачко.
  - Начало разговора останавливает речь. Облачко исчезает через `max(4 с, 60 мс × число символов)`.
  - Скрытого персонажа возвращает значок в трее с тем же меню.
- [ ] **Step 4:** PASS. Проверить руками на настоящем рабочем столе: клик сквозь прозрачное место попадает в окно под ним; ввод текста в другом окне не прерывается; голос, перенос и падение работают. Commit `feat: living companion`.

### Task 13: Настройки и установщик

**Files:** Create `src/renderer/settings/{index.html,main.tsx,Settings.tsx}`, `src/main/settingsWindow.ts`, `electron-builder.yml`, `README.md`. Test: `tests/e2e/settings.spec.ts`

**Interfaces:**
- Consumes: `KeyVault`, `JsonStore<Settings>`, `UsageMeter`, `ensureModel`
- Produces: `window.settings: { get(): Promise<Settings & { hasKey: boolean; tokensToday: number }>; set(p: Partial<Settings>): Promise<void>; saveKey(k: string): Promise<'saved' | 'invalid' | 'unavailable'>; clearKey(): Promise<void> }`

- [ ] **Step 1: падающие e2e-тесты:** при первом запуске окно настроек открывается само; сохранённый ключ не возвращается в окно, видно только «Ключ сохранён»; `hello` показывает ошибку формата; модель и лимит сохраняются после перезапуска; у каждой модели подписана цена из спецификации; без ключа видно, что простые команды всё равно работают.
- [ ] **Step 2:** FAIL. **Step 3:** Реализовать. Рядом с Opus 5.6 указать, что для этой модели Anthropic хранит данные 30 дней. В окне есть выбор микрофона, тихий режим и ход загрузки речевой модели. Ссылка на https://platform.claude.com открывается в браузере через проверенный список адресов. Сборка NSIS x64, `asarUnpack` для `sherpa-onnx-*`, `default.vrm` в `extraResources`.
- [ ] **Step 4:** PASS. `npx electron-builder --win`, установить, проверить запуск, распознавание и удаление. Commit `feat: settings and installer`.
