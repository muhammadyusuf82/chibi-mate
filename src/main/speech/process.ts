import { utilityProcess } from 'electron'
import { join } from 'node:path'
import type { Child } from './modelProcess'

export function spawnModelProcess<In, Out>(script: string, modelDir: string): Child<In, Out> {
  const child = utilityProcess.fork(join(__dirname, script), [modelDir], { serviceName: `Mate ${script}` })
  return {
    postMessage: m => child.postMessage(m),
    onMessage: cb => child.on('message', cb),
    onExit: cb => child.on('exit', cb),
    kill: () => child.kill()
  }
}
