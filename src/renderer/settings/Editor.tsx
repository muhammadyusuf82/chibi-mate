import { useEffect, useRef, useState, type DragEvent } from 'react'
import { MAX_NAME, MAX_PICTURES, SLOTS, type OwnId, type OwnSheet, type Slot, type Slots } from '../../shared/characters'
import { Back, Cross, Picture } from '../icons'
import { erase, SIDE, type Raw } from './cutter'
import { Section } from './Minds'
import { loadOwn, readImage, toPic, toPics, toWebp, type Pic } from './pictures'
import { guess, noSlots, SLOT_NAMES, toggled, without } from './slots'

interface Source { name: string; raw: Raw }
const MAX_GRID = 10

/** Makes a character out of pictures, or changes one that was made before. */
export function Editor({ id, name: oldName, onClose }: { id: OwnId | null; name: string; onClose: () => void }) {
  const [name, setName] = useState(oldName)
  const [sources, setSources] = useState<Source[]>([])
  const [pics, setPics] = useState<Pic[]>([])
  const [slots, setSlots] = useState<Slots>(noSlots)
  const [sure, setSure] = useState(true)
  const [grid, setGrid] = useState<{ columns: number; rows: number } | null>(null)
  const [keepBackground, setKeepBackground] = useState(false)
  const [slot, setSlot] = useState<Slot>('calm')
  const [fixing, setFixing] = useState<Pic | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!id) return
    void (async () => {
      const sheet = await (await fetch(`/own/${id}/character.json`)).json() as OwnSheet
      setPics(await loadOwn(id, sheet.count, sheet.version))
      setSlots(sheet.slots)
    })().catch(() => setError('Не получилось открыть картинки этого персонажа. Добавь их заново.'))
  }, [id])

  /** Cuts these files and puts the result after `before`, whose moods stay as they are. */
  const cutAfter = async (before: Pic[], moods: Slots, from: Source[], options: { grid: typeof grid; keepBackground: boolean }) => {
    setBusy('Вырезаю…')
    setError(null)
    await new Promise(done => setTimeout(done, 30)) // lets the page say so first
    try {
      const made = from.flatMap(s => toPics(s.raw, s.name, { keepBackground: options.keepBackground, ...(options.grid && { grid: options.grid }) }))
      if (made.length === 0) return setError('Не нашёл на картинке персонажа. Попробуй «По сетке» или картинку с ровным фоном.')
      const all = [...before, ...made]
      if (all.length > MAX_PICTURES) setError(`Картинок получилось ${all.length}, взял первые ${MAX_PICTURES}.`)
      const kept = all.slice(0, MAX_PICTURES)
      setPics(kept)
      if (before.length > 0) return setSlots(moods) // the new ones wait to be chosen
      const first = guess(kept.map(p => p.from))
      setSlots(first.slots)
      setSure(first.sure)
      setSlot('calm')
    } catch (e) {
      console.error(e)
      setError('Не получилось разрезать картинку. Попробуй другую.')
    } finally {
      setBusy(null)
    }
  }
  const add = async (files: Iterable<File>) => {
    const images = [...files].filter(f => f.type.startsWith('image/'))
    if (images.length === 0) return setError('Нужны картинки: PNG, JPG или WebP.')
    setBusy('Открываю…')
    const read: Source[] = [], bad: string[] = []
    for (const f of images) {
      try { read.push({ name: f.name, raw: await readImage(f) }) } catch { bad.push(f.name) }
    }
    setBusy(null)
    if (read.length > 0) {
      setSources([...sources, ...read])
      await cutAfter(pics, slots, read, { grid, keepBackground })
    }
    if (bad.length > 0) setError(`Не открылось: ${bad.join(', ')}.`)
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { if (e.clipboardData?.files.length) { e.preventDefault(); void add(e.clipboardData.files) } }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  const recut = (options: { grid: typeof grid; keepBackground: boolean }) => {
    setGrid(options.grid)
    setKeepBackground(options.keepBackground)
    // pictures saved earlier come first and are not cut again
    const saved = pics.filter(p => p.from === '')
    const moods = Object.fromEntries(SLOTS.map(s => [s, slots[s].filter(i => i < saved.length)])) as unknown as Slots
    void cutAfter(saved, moods, sources, options)
  }
  const drop = (i: number) => { setPics(pics.filter((_, n) => n !== i)); setSlots(without(slots, i)) }
  const fixed = (pic: Pic) => { setPics(pics.map(p => (p.id === fixing!.id ? pic : p))); setFixing(null) }

  const save = async () => {
    if (!name.trim()) { setError('Дай персонажу имя.'); return document.getElementById('name')?.focus() }
    if (!/[\p{L}\p{N}]/u.test(name)) return setError('В имени нужна хотя бы одна буква.')
    setBusy('Сохраняю…')
    setError(null)
    try {
      await window.settings.saveCharacter(id, { name: name.trim(), pictures: await Promise.all(pics.map(toWebp)), slots })
      onClose()
    } catch (e) {
      console.error(e)
      setError('Не получилось сохранить. Проверь место на диске и попробуй ещё раз.')
      setBusy(null)
    }
  }
  const dropped = (e: DragEvent) => { e.preventDefault(); void add(e.dataTransfer.files) }

  return (
    <main onDragOver={e => e.preventDefault()} onDrop={dropped}>
      <header className="row start">
        <button type="button" className="round" aria-label="Назад" onClick={onClose}><Back /></button>
        <h1>{id ? oldName : 'Новый персонаж'}</h1>
      </header>
      <Section title="1. Имя">
        <input id="name" type="text" aria-label="Имя персонажа" maxLength={MAX_NAME} value={name} onChange={e => setName(e.target.value)} placeholder="Как его зовут?" />
      </Section>
      <Section title="2. Картинки">
        <button type="button" className="drop" onClick={() => input.current!.click()}>
          <Picture />
          <span>{pics.length ? 'Добавить ещё картинки' : 'Выбери, перетащи или вставь картинки (Ctrl+V)'}</span>
          <span className="hint">Подойдёт лист со стикерами или отдельные файлы. Вырежу и уберу фон сам, всё остаётся на компьютере.</span>
        </button>
        <input ref={input} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif" data-testid="files"
          onChange={e => { const files = [...e.target.files!]; e.target.value = ''; void add(files) }} />
        {sources.length > 0 && (
          <div className="row start">
            <div role="radiogroup" aria-label="Как резать" className="segments">
              <label><input type="radio" name="cut" checked={!grid} onChange={() => recut({ grid: null, keepBackground })} />Сам найди</label>
              <label><input type="radio" name="cut" checked={!!grid} onChange={() => recut({ grid: { columns: 4, rows: 1 }, keepBackground })} />По сетке</label>
            </div>
            {grid && (['columns', 'rows'] as const).map(k => (
              <label key={k} className="check">{k === 'columns' ? 'столбцов' : 'рядов'}
                <input type="number" className="small" min={1} max={MAX_GRID} value={grid[k]} onChange={e => {
                  const n = Math.min(MAX_GRID, Math.max(1, Math.round(Number(e.target.value)) || 1))
                  recut({ grid: { ...grid, [k]: n }, keepBackground })
                }} />
              </label>
            ))}
            <label className="check"><input type="checkbox" checked={keepBackground} onChange={e => recut({ grid, keepBackground: e.target.checked })} />Оставить фон</label>
            <button type="button" className="link end" onClick={() => { setSources([]); setPics([]); setSlots(noSlots()) }}>Убрать всё</button>
          </div>
        )}
        {busy && <p role="status">{busy}</p>}
        {pics.length > 0 && (
          <>
            <div className="pics">
              {pics.map((p, i) => (
                <div key={p.id} className="pic">
                  <button type="button" aria-label={`Подправить картинку ${i + 1}`} onClick={() => setFixing(p)}><img src={p.url} alt="" draggable={false} /></button>
                  {pics.length > 1 && <button type="button" className="round x" aria-label={`Убрать картинку ${i + 1}`} onClick={() => drop(i)}><Cross /></button>}
                </div>
              ))}
            </div>
            <p className="hint">Остался кусочек фона? Нажми на картинку и сотри его.</p>
          </>
        )}
      </Section>
      {pics.length > 0 && (
        <Section title="3. Когда что показывать">
          {!sure && <p className="note">Я расставил картинки по порядку, наугад. Проверь каждое настроение.</p>}
          <div className="slots" role="radiogroup" aria-label="Настроение">
            {SLOTS.map(s => (
              <label key={s} className="card">
                <input type="radio" name="slot" checked={slot === s} onChange={() => setSlot(s)} />
                <span className="portrait">{slots[s].length > 0 ? <img src={pics[slots[s][0]!]?.url} alt="" /> : <span className="hint">сам</span>}{slots[s].length > 1 && <em>+{slots[s].length - 1}</em>}</span>
                <span>{SLOT_NAMES[s].name}</span>
              </label>
            ))}
          </div>
          <p><b>{SLOT_NAMES[slot].name}</b>: {SLOT_NAMES[slot].when}. Выбери одну картинку или несколько, тогда они будут чередоваться.</p>
          <div className="pics choose">
            {pics.map((p, i) => (
              <button key={p.id} type="button" aria-pressed={slots[slot].includes(i)} aria-label={`Картинка ${i + 1}`} onClick={() => setSlots(toggled(slots, slot, i))}><img src={p.url} alt="" draggable={false} /></button>
            ))}
          </div>
          <p className="hint">Пустое настроение возьмёт самую похожую картинку.</p>
        </Section>
      )}
      <footer>
        {error && <p role="alert">{error}</p>}
        <div className="row start">
          <button type="button" className="primary" disabled={!!busy || pics.length === 0} onClick={() => void save()}>{id ? 'Сохранить' : 'Поселить на стол'}</button>
          <button type="button" onClick={onClose}>Отмена</button>
        </div>
      </footer>
      {fixing && <Eraser pic={fixing} onDone={fixed} onClose={() => setFixing(null)} />}
    </main>
  )
}

function Eraser({ pic, onDone, onClose }: { pic: Pic; onDone: (p: Pic) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [steps, setSteps] = useState<Pic[]>([pic])
  const now = steps.at(-1)!
  useEffect(() => { dialog.current!.showModal() }, [])
  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Стереть лишнее">
      <p>Нажми на лишнее пятно, и оно исчезнет.</p>
      <img className="erase" src={now.url} alt="Картинка для правки" draggable={false} onClick={e => {
        const box = e.currentTarget.getBoundingClientRect()
        const next = erase(now.raw, (e.clientX - box.left) / box.width * SIDE, (e.clientY - box.top) / box.height * SIDE)
        if (next) setSteps([...steps, toPic(next, pic.from)])
      }} />
      <div className="row start">
        <button type="button" className="primary" onClick={() => onDone(now)}>Готово</button>
        <button type="button" disabled={steps.length < 2} onClick={() => setSteps(steps.slice(0, -1))}>Вернуть</button>
        <button type="button" onClick={onClose}>Отмена</button>
      </div>
    </dialog>
  )
}
