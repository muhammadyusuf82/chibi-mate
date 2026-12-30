import { useCallback, useEffect, useRef, useState } from 'react'
import type { Settings as Values, SettingsView, SpeechState } from '../../shared/settings'
import { is3d, whoIs, type OwnId, type Profile, type Who } from '../../shared/characters'
import type { MoodLevel } from '../../shared/types'
import { Face, Hand, Sound, Spark } from '../icons'
import { Access } from './Access'
import { Characters, Portrait } from './Characters'
import { Editor } from './Editor'
import { Limit, Minds, Section } from './Minds'

const TABS = [['who', 'Персонаж', Face], ['mind', 'Ум', Spark], ['access', 'Доступ', Hand], ['sound', 'Звук', Sound]] as const
type Tab = (typeof TABS)[number][0]

const MOODS: Record<MoodLevel, string> = {
  joyful: 'Мне сейчас так хорошо! Это всё твоя вежливость.', friendly: 'У меня хорошее настроение.', neutral: 'Всё спокойно. Поболтаем?',
  grumpy: 'Я немного не в духе. Доброе слово поможет.', offended: 'Мне обидно. Жду извинений.'
}

export function Settings() {
  const [view, setView] = useState<SettingsView | null>(null)
  const [tab, setTab] = useState<Tab>('who')
  /** null: closed; 'new' or who is being redrawn. */
  const [editing, setEditing] = useState<'new' | OwnId | null>(null)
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
    const next = { ...view, ...change }
    const flat = view.cast.flatMap(c => (is3d(c.who) ? [] : [c.who]))
    setView({ ...next, who: whoIs(next, flat) }) // shown at once, saved a moment later
    await window.settings.set(change)
    await refresh()
  }
  const setProfile = async (who: Who, change: Partial<Profile>) => {
    latest.current++
    setView(v => v && { ...v, cast: v.cast.map(c => (c.who === who ? { ...c, ...change } : c)) })
    await window.settings.setProfile(who, change)
    await refresh()
  }
  if (editing) {
    return <Editor key={editing} id={editing === 'new' ? null : editing} name={view.cast.find(c => c.who === editing)?.name ?? ''} onClose={() => { setEditing(null); void refresh() }} />
  }
  const me = view.cast.find(c => c.who === view.who)!
  const anyKey = Object.values(view.keys).some(Boolean)
  return (
    <main>
      <header className="hero">
        <Portrait card={me} />
        <div className="says">
          <h1>{me.name}</h1>
          <p>{MOODS[view.mood]}</p>
          <p className="hint">Нажми на меня и держи, пока говоришь. Наведи мышку, и рядом появятся кнопки.</p>
        </div>
      </header>
      <Model state={view.speech} title="Слух" what="модель речи" mb={167} disk={420} after="После этого речь распознаётся без интернета." />
      <Model state={view.voice} title="Голос" what="голоса" mb={129} disk={290} after="Пока говорит голос Windows." />
      <div role="tablist" aria-label="Настройки" className="tabs" onKeyDown={e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!step) return
        const next = TABS[(TABS.findIndex(t => t[0] === tab) + step + TABS.length) % TABS.length]![0]
        setTab(next)
        document.getElementById(`tab-${next}`)?.focus()
      }}>
        {TABS.map(([id, name, Icon]) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
            <Icon /> {name}{id === 'mind' && !anyKey && <span className="dot" title="Нет ключа" />}
          </button>
        ))}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="panel">
        {tab === 'who' && <Characters view={view} me={me} anyKey={anyKey} onChoose={change => void set(change)} onProfile={setProfile} onEdit={setEditing} onMind={() => setTab('mind')} />}
        {tab === 'mind' && <>
          <Minds view={view} onModel={model => void set({ model })} onKey={refresh} />
          <Limit value={view.dailyTokenLimit} spent={view.tokensToday} onSave={dailyTokenLimit => void set({ dailyTokenLimit })} />
        </>}
        {tab === 'access' && <Access allow={view.allow} onChange={allow => void set({ allow })} />}
        {tab === 'sound' && (
          <Section title="Звук">
            <Microphone value={view.micDeviceId} onChange={micDeviceId => void set({ micDeviceId })} />
            <label className="check">
              <input type="checkbox" checked={view.quiet} onChange={e => void set({ quiet: e.target.checked })} />
              Тихий режим
            </label>
            <p className="hint">Отвечает только облачком, без голоса. Сам голос выбирается во вкладке «Персонаж».</p>
          </Section>
        )}
      </div>
    </main>
  )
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
