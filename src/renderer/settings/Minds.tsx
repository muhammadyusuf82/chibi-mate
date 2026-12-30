import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { SettingsView } from '../../shared/settings'
import { modelName, modelsOf, PROVIDER_NAMES, providerOf, PROVIDERS, type ModelId, type Provider } from '../../shared/models'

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

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2>{title}</h2>{children}</section>
}

export function Minds({ view, onModel, onKey }: { view: SettingsView; onModel: (m: ModelId) => void; onKey: () => Promise<void> }) {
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

export function Limit({ value, spent, onSave }: { value: number; spent: number; onSave: (n: number) => void }) {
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
