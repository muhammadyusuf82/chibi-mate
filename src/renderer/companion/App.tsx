import { useEffect, useRef } from 'react'
import { CharacterScene } from './scene'

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const scene = new CharacterScene(canvas.current!)
    if (window.mate.test) Object.assign(window, { __mateScene: scene })
    void scene.load('/character/default.vrm')
    return () => scene.dispose()
  }, [])
  return <canvas ref={canvas} />
}
