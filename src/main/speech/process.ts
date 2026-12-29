import { utilityProcess } from 'electron'
import { join } from 'node:path'
import type { Child } from './recognizer'

export function spawnSpeechProcess(modelDir: string): Child {
  const child = utilityProcess.fork(join(__dirname, 'speech.js'), [modelDir], { serviceName: 'Mate speech' })
  return {
    postMessage: m => child.postMessage(m),
    onMessage: cb => child.on('message', cb),
    onExit: cb => child.on('exit', cb),
    kill: () => child.kill()
  }
}
