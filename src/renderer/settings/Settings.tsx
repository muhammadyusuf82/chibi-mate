import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Settings as Values, SettingsView, SpeechState } from '../../shared/settings'
import { modelName, modelsOf, PROVIDER_NAMES, providerOf, PROVIDERS, type ModelId, type Provider } from '../../shared/models'
import { CHARACTER_INFO } from '../../shared/characters'

/** Dollars for a million tokens: question / answer. */
const ABOUT: Record<ModelId, { about: string; price: string }> = {
  'claude-haiku-5-5': { price: '$0,10 / $0,50', about: 'Быстрая и почти бесплатная. Хватает для разговоров.' },
  'claude-sonnet-5-6': { price: '$2 / $10', about: 'Умнее, для вопросов посложнее.' },
  'claude-opus-5-6': { price: '$4 / $20', about: 'Самая умная из трёх. Для этой модели Anthropic хранит запросы 30 дней.' },
  'gpt-6-luna': { price: '$0,10 / $0,50', about: 'Быстрая и почти бесплатная. Хватает для разговоров.' },
  'gpt-6.2-sol': { price: '$2 / $10', about: 'Умнее, для вопросов посложнее.' },
  'gpt-6.3-astra': { price: '$8 / $40', about: 'Самая умная и самая дорогая.' },
  'gemini-3.5-flash-lite': { price: '$0,30 / $2,50', about: 'Самая быстрая и дешёвая. Хватает для разговоров.' },
  'gemini-helium': { price: '$1,50 / $7,50', about: 'Умнее, для вопросов посложнее.' },
  'gemini-4-carbon': { price: '$4 / $20', about: 'Самая умная из трёх. Работает только с платным ключом.' }
}
const KEYS: Record<Provider, { placeholder: string; site: string; wrong: string; note?: string }> = {
  claude: { placeholder: 'sk-ant-…', site: 'platform.claude.com', wrong: 'он начинается с sk-ant-' },
  openai: { placeholder: 'sk-proj-…', site: 'platform.openai.com', wrong: 'он начинается с sk-proj- или sk-' },
  gemini: {
    placeholder: 'AQ.… или AIza…', site: 'aistudio.google.com', wrong: 'он длинный, без пробелов и не начинается с sk-',
    note: 'У Google есть бесплатный ключ, но тогда он может использовать твои вопросы для улучшения своих продуктов.'
  }
}
const number = new Intl.NumberFormat('ru-RU')

export function Settings() {
  const [view, setView] = useState<SettingsView | null>(null)
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    const asked = ++latest.current
    const fresh = await window.settings.get()
    if (asked === latest.current) setView(fresh) // otherwise something newer is on its way
  }, [])
  useEffect(() => {
    void refresh()
    // tokens are spent while the window stays open
    window.addEventListener('focus', refresh)
    const off = window.settings.onChange(refresh)
    return () => { off(); window.removeEventListener('focus', refresh) }
  }, [refresh])
  if (!view) return null

  const set = async (change: Partial<Values>) => {
    latest.current++
    setView({ ...view, ...change }) // shown at once, saved a moment later
    await window.settings.set(change)
    await refresh()
  }
  return (
    <main>
      <header>
        <h1>Mate</h1>
        <p>Нажми на персонажа и держи, пока говоришь. Перетащить можно мышкой, меню открывает правая кнопка.</p>
      </header>
      <Model state={view.speech} title="Слух" what="модель речи" mb={167} disk={420} after="После этого речь распознаётся без интернета." />
      <Model state={view.voice} title="Голос" what="голоса" mb={129} disk={290} after="Пока говорит голос Windows." />
      <Minds view={view} onModel={model => void set({ model })} onKey={refresh} />
      {view.characters.length > 0 && (
        <fieldset>
          <legend>Вид</legend>
          {view.characters.map(character => (
            <label key={character} className="check">
              <input type="radio" name="look" checked={view.look === '2d' && view.character === character} onChange={() => void set({ look: '2d', character })} />
              2D: {CHARACTER_INFO[character].name.ru}
            </label>
          ))}
          <p className="hint">2D: стикеры меняются по настроению и разговору. Сам не ходит, мышкой двигается влево и вправо.</p>
          <label className="check">
            <input type="radio" name="look" checked={view.look === '3d'} onChange={() => void set({ look: '3d' })} />
            3D, чиби
          </label>
          <p className="hint">Гуляет по панели задач, его можно поднять и уронить.</p>
        </fieldset>
      )}
      <Limit value={view.dailyTokenLimit} spent={view.tokensToday} onSave={dailyTokenLimit => void set({ dailyTokenLimit })} />
      <Section title="Звук">
        <Microphone value={view.micDeviceId} onChange={micDeviceId => void set({ micDeviceId })} />
        <label className="check">
          <input type="checkbox" checked={view.quiet} onChange={e => void set({ quiet: e.target.checked })} />
          Тихий режим
        </label>
        <p className="hint">Отвечает только облачком, без голоса.</p>
      </Section>
    </main>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2>{title}</h2>{children}</section>
}

function Model({ state, title, what, mb: size, disk, after }: { state: SpeechState; title: string; what: string; mb: number; disk: number; after: string }) {
  if (state.phase === 'ready') return null
  if (state.phase === 'failed') {
    return (
      <Section title={title}>
        <p role="alert">Не удалось скачать {what}. Проверь интернет и место на диске (нужно {disk} МБ).</p>
        <button type="button" onClick={() => window.settings.retrySpeech()}>Попробовать ещё раз</button>
      </Section>
    )
  }
  const mb = (bytes: number) => Math.round(bytes / 1e6)
  return (
    <Section title={title}>
      {state.phase === 'unpack'
        ? <><progress /><p className="hint">Распаковываю {what}. Это займёт до минуты.</p></>
        : <><progress value={state.done} max={state.total} /><p className="hint">Скачиваю {what}: {mb(state.done)} из {Math.max(size, mb(state.total))} МБ. {after}</p></>}
    </Section>
  )
}

function Minds({ view, onModel, onKey }: { view: SettingsView; onModel: (m: ModelId) => void; onKey: () => Promise<void> }) {
  const current = providerOf(view.model)
  const [open, setOpen] = useState<Provider | null>(current)
  useEffect(() => setOpen(current), [current]) // switched by voice or by the first key
  return (
    <Section title="Кто отвечает на сложные вопросы">
      <p className="hint">Без ключа работают время, таймер, программы и простые разговоры. Для остального хватит одного ключа, любого из трёх.</p>
      {PROVIDERS.map(p => (
        <details key={p} className="mind" open={open === p}>
          <summary onClick={e => { e.preventDefault(); setOpen(open === p ? null : p) }}>
            <span className="mind-name">{PROVIDER_NAMES[p]}</span>
            {p === current && <span className="hint">сейчас {modelName(view.model)}</span>}
            <span className={view.keys[p] ? 'ok' : 'hint'}>{view.keys[p] ? 'ключ есть' : 'нет ключа'}</span>
          </summary>
          <Key provider={p} saved={view.keys[p]} onChange={onKey} />
          <fieldset>
            <legend>Модель {PROVIDER_NAMES[p]}</legend>
            <p className="hint">Цена за миллион токенов: вход / ответ. Можно сменить и голосом: «{SAY[p]}».</p>
            {modelsOf(p).map(m => (
              <label key={m.id} className="model">
                <input type="radio" name="model" checked={view.model === m.id} onChange={() => onModel(m.id)} />
                <span className="model-name">{m.name}</span>
                <span className="price">{ABOUT[m.id].price}</span>
                <span className="hint">{ABOUT[m.id].about}</span>
              </label>
            ))}
          </fieldset>
        </details>
      ))}
    </Section>
  )
}
const SAY: Record<Provider, string> = { claude: 'переключись на Опус', openai: 'переключись на GPT', gemini: 'переключись на Джемини' }

function Key({ provider, saved, onChange }: { provider: Provider; saved: boolean; onChange: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null)
  const name = PROVIDER_NAMES[provider]
  const { placeholder, site, wrong, note } = KEYS[provider]
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const result = await window.settings.saveKey(provider, String(new FormData(form).get('key')))
    if (result === 'invalid') return setError(`Это не похоже на ключ ${name}: ${wrong}.`)
    if (result === 'unavailable') return setError('Windows не смогла зашифровать ключ, поэтому он не сохранён.')
    setError(null)
    form.reset()
    await onChange()
  }
  if (saved) {
    return (
      <div className="row">
        <p className="ok">Ключ сохранён и зашифрован Windows</p>
        <button type="button" onClick={() => void window.settings.clearKey(provider).then(onChange)}>Удалить ключ</button>
      </div>
    )
  }
  const id = `key-${provider}`
  return (
    <>
      <form onSubmit={submit}>
        <label htmlFor={id}>API-ключ {name}</label>
        <div className="row">
          <input id={id} name="key" type="password" autoComplete="off" spellCheck={false} placeholder={placeholder} aria-describedby={`${id}-hint`} />
          <button type="submit" className="primary">Сохранить</button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <p id={`${id}-hint`} className="hint">
        <button type="button" className="link" onClick={() => window.settings.openConsole(provider)}>Получить ключ на {site}</button>{' '}
        API оплачивается отдельно, подписка на чат не подходит. {note}
      </p>
    </>
  )
}

function Limit({ value, spent, onSave }: { value: number; spent: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const save = () => {
    const n = Number(text)
    if (text.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 100_000_000) { if (n !== value) onSave(n) }
    else setText(String(value))
  }
  return (
    <Section title="Расход">
      <div className="row">
        <label htmlFor="limit">Дневной лимит токенов</label>
        <input id="limit" type="number" min={0} max={100_000_000} step={10_000} value={text}
          onChange={e => setText(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') save() }} />
      </div>
      <p className="hint">Сегодня потрачено {number.format(spent)}. Ноль выключает вопросы к AI.</p>
    </Section>
  )
}

function Microphone({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const load = async () => setDevices((await navigator.mediaDevices.enumerateDevices())
      .filter(d => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label))
    void load()
    navigator.mediaDevices.addEventListener('devicechange', load)
    return () => navigator.mediaDevices.removeEventListener('devicechange', load)
  }, [])
  return (
    <div className="row">
      <label htmlFor="mic">Микрофон</label>
      <select id="mic" value={devices.some(d => d.deviceId === value) ? value! : ''} onChange={e => onChange(e.target.value || null)}>
        <option value="">Как в Windows</option>
        {devices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
      </select>
    </div>
  )
}
