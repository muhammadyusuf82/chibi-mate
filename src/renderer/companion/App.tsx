import { useEffect, useRef, useState } from 'react'
import { Bubble } from './Bubble'
import type { Figure } from './figure'
import { Stage } from './stage'

export function App({ draw }: { draw: (canvas: HTMLCanvasElement) => Figure }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [bubble, setBubble] = useState<string | null>(null)
  useEffect(() => {
    const stage = new Stage(canvas.current!, draw(canvas.current!), setBubble)
    return () => stage.dispose()
  }, [draw])
  return (
    <>
      <canvas ref={canvas} />
      {bubble !== null && <Bubble text={bubble} />}
    </>
  )
}
