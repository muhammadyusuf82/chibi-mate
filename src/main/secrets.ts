import type { SafeStorage } from 'electron'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const KEY_SHAPE = /^sk-ant-[\w-]{8,}$/

/** The user's Claude key, encrypted by Windows for this account. */
export class KeyVault {
  #path: string
  #crypto: Pick<SafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>

  constructor(path: string, crypto: Pick<SafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>) {
    this.#path = path
    this.#crypto = crypto
  }

  save(key: string): 'saved' | 'invalid' | 'unavailable' {
    const k = key.trim()
    if (!KEY_SHAPE.test(k)) return 'invalid'
    if (!this.#crypto.isEncryptionAvailable()) return 'unavailable'
    mkdirSync(dirname(this.#path), { recursive: true })
    writeFileSync(this.#path, this.#crypto.encryptString(k))
    return 'saved'
  }

  load(): string | null {
    try {
      const k = this.#crypto.decryptString(readFileSync(this.#path))
      return KEY_SHAPE.test(k) ? k : null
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
