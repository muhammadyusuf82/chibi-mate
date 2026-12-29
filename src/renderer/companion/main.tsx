import { createRoot } from 'react-dom/client'
import { App } from './App'
import type { Figure } from './figure'

/** Only the chosen look is loaded: the flat one leaves the graphics card and 3D code alone. */
async function choose(): Promise<(canvas: HTMLCanvasElement) => Figure> {
  if (new URLSearchParams(location.search).get('look') === '2d') {
    document.body.classList.add('flat')
    const { StickerScene } = await import('./stickerScene')
    return canvas => new StickerScene(canvas)
  }
  const { CharacterScene } = await import('./scene')
  return canvas => new CharacterScene(canvas)
}
void choose().then(draw => createRoot(document.getElementById('root')!).render(<App draw={draw} />))
