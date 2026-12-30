import type { Reply } from './modelProcess'

/** The other end of ModelProcess: runs inside the Electron utility process and answers one request after another. */
export function serve<In, Out>(work: (input: In) => Out): void {
  process.parentPort.on('message', ({ data }: { data: { id: number; input: In } }) => {
    let reply: Reply<Out>
    try {
      reply = { id: data.id, output: work(data.input) }
    } catch (e) {
      reply = { id: data.id, error: String(e) }
    }
    process.parentPort.postMessage(reply)
  })
}
