import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Settings as Values, SettingsView, SpeechState } from '../../shared/settings'
import type { ModelId } from '../../shared/types'

const MODELS: { id: ModelId; name: string; about: string; price: string; note?: string }[] = [
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', about: 'Быстрая и почти бесплатная. Хватает для разговоров.', price: '$0,10 / $0,50' },
  { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', about: 'Умнее, для вопросов посложнее.', price: '$2 / $10' },
  { id: 'claude-opus-5-6', name: 'Opus 5.6', about: 'Самая умная из трёх.', price: '$4 / $20', note: 'Для этой модели Anthropic хранит запросы 30 дней.' }
]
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
      <Speech state={view.speech} />
      <Key saved={view.hasKey} onChange={refresh} />
      <fieldset>
        <legend>Модель Claude</legend>
        <p className="hint">Цена за миллион токенов: вход / ответ. Можно сменить и голосом: «переключись на Опус».</p>
        {MODELS.map(m => (
          <label key={m.id} className="model">
            <input type="radio" name="model" checked={view.model === m.id} onChange={() => void set({ model: m.id })} />
            <span className="model-name">{m.name}</span>
            <span className="price">{m.price}</span>
            <span className="hint">{m.about} {m.note}</span>
          </label>
        ))}
      </fieldset>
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

function Speech({ state }: { state: SpeechState }) {
  if (state.phase === 'ready') return null
  if (state.phase === 'failed') {
    return (
      <Section title="Слух">
        <p role="alert">Не удалось скачать модель речи. Проверь интернет и место на диске (нужно 420 МБ).</p>
        <button type="button" onClick={() => window.settings.retrySpeech()}>Попробовать ещё раз</button>
      </Section>
    )
  }
  const mb = (bytes: number) => Math.round(bytes / 1e6)
  return (
    <Section title="Слух">
      {state.phase === 'unpack'
        ? <><progress /><p className="hint">Распаковываю модель речи. Это займёт до минуты.</p></>
        : <><progress value={state.done} max={state.total} /><p className="hint">Скачиваю модель речи: {mb(state.done)} из {Math.max(167, mb(state.total))} МБ. После этого речь распознаётся без интернета.</p></>}
    </Section>
  )
}

const KEY_ERRORS = {
  invalid: 'Это не похоже на ключ Claude: он начинается с sk-ant-.',
  unavailable: 'Windows не смогла зашифровать ключ, поэтому он не сохранён.'
}

function Key({ saved, onChange }: { saved: boolean; onChange: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const result = await window.settings.saveKey(String(new FormData(form).get('key')))
    if (result !== 'saved') return setError(KEY_ERRORS[result])
    setError(null)
    form.reset()
    await onChange()
  }
  if (saved) {
    return (
      <Section title="Ключ">
        <div className="row">
          <p className="ok">Ключ сохранён и зашифрован Windows</p>
          <button type="button" onClick={() => void window.settings.clearKey().then(onChange)}>Удалить ключ</button>
        </div>
      </Section>
    )
  }
  return (
    <Section title="Ключ">
      <form onSubmit={submit}>
        <label htmlFor="key">API-ключ Claude</label>
        <div className="row">
          <input id="key" name="key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" aria-describedby="key-hint" />
          <button type="submit" className="primary">Сохранить</button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <p id="key-hint" className="hint">Без ключа работают время, таймер, программы и простые разговоры. Ключ нужен для сложных вопросов.</p>
      <p className="hint">
        <button type="button" className="link" onClick={() => window.settings.openConsole()}>Получить ключ на platform.claude.com</button>{' '}
        API оплачивается отдельно, подписка Claude или ChatGPT не подходит.
      </p>
    </Section>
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
