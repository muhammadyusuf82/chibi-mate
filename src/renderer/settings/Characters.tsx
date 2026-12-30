import { useEffect, useRef, useState } from 'react'
import { choiceOf, MAX_ABOUT, VOICES, type Card, type OwnId, type Profile, type Temper, type Who } from '../../shared/characters'
import type { Settings, SettingsView } from '../../shared/settings'
import { playClip } from '../companion/player'
import { Picture, Plus } from '../icons'
import { Section } from './Minds'

export function Portrait({ card }: { card: Card }) {
  return <span className="portrait">{card.picture ? <img src={card.picture} alt="" draggable={false} /> : <b>3D</b>}</span>
}

type SetProfile = (who: Who, change: Partial<Profile>) => Promise<void>
interface Props {
  view: SettingsView
  me: Card
  anyKey: boolean
  onChoose: (change: Partial<Settings>) => void
  onProfile: SetProfile
  onEdit: (who: 'new' | OwnId) => void
  onMind: () => void
}

export function Characters({ view, me, anyKey, onChoose, onProfile, onEdit, onMind }: Props) {
  return (
    <>
      <fieldset>
        <legend>Кто живёт на столе</legend>
        <div className="cast">
          {view.cast.map(card => (
            <label key={card.who} className="card">
              <input type="radio" name="who" checked={card.who === me.who} onChange={() => onChoose(choiceOf(card.who))} />
              <Portrait card={card} />
              <span>{card.name}</span>
            </label>
          ))}
          <button type="button" className="card add" onClick={() => onEdit('new')}>
            <span className="portrait"><Plus /></span>
            <span>Добавить</span>
          </button>
        </div>
        <p className="hint">{me.who === '3d' ? 'Гуляет по панели задач, его можно поднять и уронить.' : 'Меняет картинки по настроению и разговору. Мышкой двигается влево и вправо.'}</p>
        {me.own && <Own key={me.who} me={me} onEdit={() => onEdit(me.who as OwnId)} />}
      </fieldset>
      <Nature key={me.who} me={me} anyKey={anyKey} onProfile={onProfile} onMind={onMind} />
      <VoiceOf me={me} onProfile={onProfile} ready={view.voice.phase === 'ready'} />
    </>
  )
}

function Own({ me, onEdit }: { me: Card; onEdit: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <div className="row start">
      <button type="button" onClick={onEdit}><Picture /> Имя и картинки</button>
      {sure
        ? <>
            <button type="button" className="danger" onClick={() => void window.settings.removeCharacter(me.who as OwnId)}>Да, удалить навсегда</button>
            <button type="button" onClick={() => setSure(false)}>Оставить</button>
          </>
        : <button type="button" onClick={() => setSure(true)}>Удалить</button>}
    </div>
  )
}

/** Ready-made descriptions to start from. */
const IDEAS: [string, string][] = [
  ['Заботливый', 'Мягкий и внимательный. Спрашивает, как прошёл день, напоминает пить воду и отдыхать, хвалит за мелочи.'],
  ['Дерзкий', 'Острый на язык, подшучивает надо мной и над собой, но по-доброму. Не любит скучных вопросов и говорит об этом вслух.'],
  ['Мудрый', 'Спокойный и немногословный. Говорит взвешенно, иногда короткими притчами, никогда не суетится.'],
  ['Застенчивый', 'Стесняется, говорит тихо и немного запинается, но очень старается помочь и радуется, когда его хвалят.']
]
const TEMPER_NAMES: [Temper, string, string][] = [
  ['calm', 'Отходчивый', 'Грубость задевает его вдвое слабее.'], ['normal', 'Обычный', 'Обижается на грубость, отходит от извинений.'], ['touchy', 'Обидчивый', 'Грубость задевает его в полтора раза сильнее.']
]
const SAVE_MS = 600

function Nature({ me, anyKey, onProfile, onMind }: { me: Card; anyKey: boolean; onProfile: SetProfile; onMind: () => void }) {
  const [about, setAbout] = useState(me.about)
  const [saved, setSaved] = useState(true)
  const waiting = useRef<string | null>(null)
  const set = (change: Partial<Profile>) => onProfile(me.who, change)
  const save = async () => {
    const text = waiting.current
    if (text === null) return
    waiting.current = null
    await set({ about: text })
    setSaved(waiting.current === null)
  }
  const write = (text: string) => { setAbout(text); setSaved(false); waiting.current = text }
  useEffect(() => {
    if (saved) return
    const id = setTimeout(() => void save(), SAVE_MS)
    return () => clearTimeout(id)
  }, [about, saved])
  useEffect(() => () => void save(), []) // another character was chosen or the tab was left before the pause was over

  return (
    <Section title={`Характер: ${me.name}`}>
      <label htmlFor="about">Опиши, как он себя ведёт</label>
      <textarea id="about" rows={5} maxLength={MAX_ABOUT} value={about} onChange={e => write(e.target.value)} onBlur={() => void save()} aria-describedby="about-hint"
        placeholder="Например: гордый страж библиотеки, говорит коротко, обожает чай и зовёт меня «капитан». Сейчас характер обычный: любопытный, тёплый, немного дерзкий." />
      <div className="row start">
        {IDEAS.map(([name, text]) => <button key={name} type="button" className="chip" onClick={() => write(text)}>{name}</button>)}
        {about && <button type="button" className="chip" onClick={() => write('')}>Как обычно</button>}
        <span className="hint end" role="status">{saved ? (about ? 'Сохранено' : '') : 'Сохраняю…'}</span>
      </div>
      <p id="about-hint" className="hint">
        Описание меняет ответы AI: манеру, слова, интересы. Готовые фразы вроде «который час» остаются прежними.
        {!anyKey && <> Сейчас ключа AI нет, поэтому описание пока не слышно. <button type="button" className="link" onClick={onMind}>Добавить ключ</button></>}
      </p>
      <div role="radiogroup" aria-label="Обидчивость" className="segments">
        {TEMPER_NAMES.map(([temper, name]) => (
          <label key={temper}><input type="radio" name="temper" checked={me.temper === temper} onChange={() => void set({ temper })} />{name}</label>
        ))}
      </div>
      <p className="hint">{TEMPER_NAMES.find(t => t[0] === me.temper)![2]} Это работает и без ключа.</p>
    </Section>
  )
}

function VoiceOf({ me, onProfile, ready }: { me: Card; onProfile: SetProfile; ready: boolean }) {
  const [busy, setBusy] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  const listen = async (voice: number) => {
    stop.current?.()
    stop.current = null
    setBusy(true)
    const clip = await window.settings.tryVoice(voice)
    setBusy(false)
    if (clip) stop.current = playClip(clip, () => { stop.current = null })
  }
  return (
    <Section title="Голос">
      <div className="row">
        <label htmlFor="voice">Голос персонажа</label>
        <select id="voice" value={me.voice} onChange={e => { const voice = Number(e.target.value); void onProfile(me.who, { voice }); if (ready) void listen(voice) }}>
          {Array.from({ length: VOICES }, (_, i) => <option key={i} value={i}>{i + 1}, {i < 5 ? 'высокий' : 'низкий'}</option>)}
        </select>
        <button type="button" disabled={!ready || busy} onClick={() => void listen(me.voice)}>{busy ? 'Готовлю…' : 'Послушать'}</button>
      </div>
      {!ready && <p className="hint">Послушать можно будет, когда скачаются голоса.</p>}
    </Section>
  )
}
