import type { SafeStorage } from 'electron'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Provider } from '../shared/models'

/** Enough to notice a key pasted into the wrong field. Google has two kinds of keys and promises no format. */
export const KEY_SHAPES: Record<Provider, RegExp> = {
  claude: /^sk-ant-[\w-]{8,}$/,
  openai: /^sk-(?!ant-)[\w-]{16,}$/,
  gemini: /^(?!sk-)[\w.-]{20,}$/
}

/** One API key of the user, encrypted by Windows for this account. */
export class KeyVault {
  #path: string
  #crypto: Pick<SafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>
  #shape: RegExp

  constructor(path: string, crypto: Pick<SafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>, shape: RegExp) {
    this.#path = path
    this.#crypto = crypto
    this.#shape = shape
  }

  save(key: string): 'saved' | 'invalid' | 'unavailable' {
    const k = key.trim()
    if (!this.#shape.test(k)) return 'invalid'
    if (!this.#crypto.isEncryptionAvailable()) return 'unavailable'
    mkdirSync(dirname(this.#path), { recursive: true })
    writeFileSync(this.#path, this.#crypto.encryptString(k))
    return 'saved'
  }

  load(): string | null {
    try {
      const k = this.#crypto.decryptString(readFileSync(this.#path))
      return this.#shape.test(k) ? k : null
    } catch {
      return null
    }
  }

  has(): boolean {
    return this.load() !== null
  }

  clear(): void {
    rmSync(this.#path, { force: true })
  }
}
