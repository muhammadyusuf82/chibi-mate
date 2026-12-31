import { createRoot } from 'react-dom/client'
import { OWN_ID, type OwnSheet } from '../../shared/characters'
import { CHARACTERS, FIGURES } from '../../shared/settings'
import { App } from './App'
import type { Figure } from './figure'

/** Only the chosen look is loaded: the flat one leaves the graphics card and 3D code alone. */
async function choose(): Promise<(canvas: HTMLCanvasElement) => Figure> {
  const query = new URLSearchParams(location.search)
  if (query.get('look') === '2d') {
    document.body.classList.add('flat')
    const [{ StickerScene }, { SHEETS, sheetOf }] = await Promise.all([import('./stickerScene'), import('./stickers')])
    const own = query.get('who') ?? ''
    if (OWN_ID.test(own)) {
      const sheet = sheetOf(await (await fetch(`/own/${own}/character.json`)).json() as OwnSheet)
      return canvas => new StickerScene(canvas, `/own/${own}`, sheet)
    }
    const who = CHARACTERS.find(c => c === query.get('who')) ?? 'hat'
    return canvas => new StickerScene(canvas, `/stickers/${who}`, SHEETS[who])
  }
  const { CharacterScene } = await import('./scene')
  const figure = FIGURES.find(f => f === query.get('who')) ?? 'robot'
  return canvas => new CharacterScene(canvas, figure)
}
void choose().then(draw => createRoot(document.getElementById('root')!).render(<App draw={draw} />))
