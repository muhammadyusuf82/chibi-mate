import { useEffect, useRef } from 'react'

const START_AFTER_MS = 2000
const PX_PER_SECOND = 8 // a line in two and a half seconds, about the speed of the voice

/** What the companion says. Plain text: whatever the AI writes is never treated as markup. */
export function Bubble({ text }: { text: string }) {
  const box = useRef<HTMLParagraphElement>(null)
  // a long answer scrolls slowly, so that it can be read without a mouse
  useEffect(() => {
    const began = performance.now()
    const id = setInterval(() => {
      box.current!.scrollTop = Math.max(0, performance.now() - began - START_AFTER_MS) / 1000 * PX_PER_SECOND
    }, 50)
    return () => clearInterval(id)
  }, [])
  return <div className="bubble"><p ref={box} role="status">{text}</p></div>
}
