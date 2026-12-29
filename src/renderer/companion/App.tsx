import { useEffect, useRef, useState } from 'react'
import { Bubble } from './Bubble'
import { Stage } from './stage'

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [bubble, setBubble] = useState<string | null>(null)
  useEffect(() => {
    const stage = new Stage(canvas.current!, setBubble)
    return () => stage.dispose()
  }, [])
  return (
    <>
      <canvas ref={canvas} />
      {bubble !== null && <Bubble text={bubble} />}
    </>
  )
}
