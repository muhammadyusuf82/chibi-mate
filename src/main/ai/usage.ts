import { z } from 'zod'
import type { JsonStore } from '../store'

export const usageSchema = z.object({ day: z.string(), tokens: z.number().min(0) })

/** Tokens spent today, by the local calendar. */
export class UsageMeter {
  #store: JsonStore<z.infer<typeof usageSchema>>
  #now: () => number

  constructor(store: JsonStore<z.infer<typeof usageSchema>>, now: () => number) {
    this.#store = store
    this.#now = now
  }

  today(): number {
    const u = this.#store.read()
    return u.day === this.#day() ? u.tokens : 0
  }

  add(tokens: number): void {
    this.#store.write({ day: this.#day(), tokens: this.today() + tokens })
  }

  #day(): string {
    return new Date(this.#now()).toLocaleDateString('sv-SE')
  }
}
