import { useEffect, useRef, useState } from 'react'
import { Bubble } from './Bubble'
import type { Figure } from './figure'
import { Hud, StatusBubble } from './Hud'
import { Stage, type View } from './stage'

export function App({ draw }: { draw: (canvas: HTMLCanvasElement) => Figure }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<View>({ bubble: null, status: null, near: false, quiet: false })
  useEffect(() => {
    const stage = new Stage(canvas.current!, draw(canvas.current!), change => setView(v => ({ ...v, ...change })))
    return () => stage.dispose()
  }, [draw])
  return (
    <>
      <canvas ref={canvas} />
      {view.bubble !== null ? <Bubble text={view.bubble} /> : view.status && <StatusBubble status={view.status} />}
      <Hud shown={view.near} quiet={view.quiet} />
    </>
  )
}
