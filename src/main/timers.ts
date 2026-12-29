const LATE_AFTER = 60_000

/** Keeps end times rather than countdowns, so timers survive the computer going to sleep. */
export class Timers {
  #ends: number[] = []
  #onDone: (late: boolean) => void
  #now: () => number

  constructor(onDone: (late: boolean) => void, now: () => number) {
    this.#onDone = onDone
    this.#now = now
  }

  start(ms: number): void {
    this.#ends.push(this.#now() + ms)
  }

  cancelAll(): number {
    const n = this.#ends.length
    this.#ends = []
    return n
  }

  /** Call about once a second. */
  check(): void {
    const now = this.#now()
    const due = this.#ends.filter(end => end <= now)
    this.#ends = this.#ends.filter(end => end > now)
    for (const end of due) this.#onDone(now - end > LATE_AFTER)
  }
}
