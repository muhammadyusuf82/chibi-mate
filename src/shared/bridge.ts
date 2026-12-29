/** What the companion page may do; implemented by the preload script. */
export interface MateBridge {
  test: boolean
  setHit(over: boolean): void
}
declare global {
  interface Window { mate: MateBridge }
}
