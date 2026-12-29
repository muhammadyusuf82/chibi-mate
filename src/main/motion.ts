export interface Rect { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
export interface Motion {
  mode: 'stand' | 'walk' | 'held' | 'fall'
  x: number
  y: number
  vy: number
  targetX: number | null
}

const WALK_SPEED = 60 // px/s
const GRAVITY = 2400 // px/s²

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** One step of the companion's body. `area` is the monitor without the taskbar; its bottom edge is the floor. */
export function stepMotion(m: Motion, area: Rect, size: Size, dtMs: number): Motion {
  if (m.mode === 'held') return m
  const dt = dtMs / 1000
  const floor = area.y + area.height - size.height
  const right = area.x + area.width - size.width
  const x = clamp(m.x, area.x, right)

  if (m.y < floor) {
    const vy = m.vy + GRAVITY * dt
    const y = m.y + vy * dt
    return y >= floor
      ? { mode: 'stand', x, y: floor, vy: 0, targetX: null }
      : { mode: 'fall', x, y, vy, targetX: null }
  }
  if (m.mode === 'walk' && m.targetX !== null) {
    const target = clamp(m.targetX, area.x, right)
    const step = WALK_SPEED * dt
    return Math.abs(target - x) <= step
      ? { mode: 'stand', x: target, y: floor, vy: 0, targetX: null }
      : { ...m, x: x + Math.sign(target - x) * step, y: floor, vy: 0 }
  }
  return { mode: 'stand', x, y: floor, vy: 0, targetX: null }
}

/** Brings the companion back when the monitor it stood on is gone. */
export function rescue(m: Motion, areas: Rect[], size: Size): Motion {
  const cx = m.x + size.width / 2, cy = m.y + size.height / 2
  const distance = (a: Rect) => Math.hypot(cx - clamp(cx, a.x, a.x + a.width), cy - clamp(cy, a.y, a.y + a.height))
  const nearest = [...areas].sort((a, b) => distance(a) - distance(b))[0]
  if (!nearest || distance(nearest) === 0) return m
  return {
    mode: 'fall',
    x: clamp(m.x, nearest.x, nearest.x + nearest.width - size.width),
    y: clamp(m.y, nearest.y, nearest.y + nearest.height - size.height),
    vy: 0,
    targetX: null
  }
}

/** Dragging the flat companion: along the lower edge of the screen only. */
export function slide(x: number, area: Rect, size: Size): Motion {
  return { mode: 'held', x: clamp(x, area.x, area.x + area.width - size.width), y: area.y + area.height - size.height, vy: 0, targetX: null }
}
