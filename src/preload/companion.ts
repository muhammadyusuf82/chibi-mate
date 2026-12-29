import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { CompanionEvent, MateBridge } from '../shared/bridge'
import { CH } from '../shared/ipc'

const test = process.argv.includes('--mate-test')
const bridge: MateBridge = {
  test,
  ready: () => ipcRenderer.send(CH.ready),
  onEvent: cb => {
    const listener = (_: IpcRendererEvent, e: CompanionEvent) => cb(e)
    ipcRenderer.on(CH.event, listener)
    return () => ipcRenderer.off(CH.event, listener)
  },
  setHit: over => ipcRenderer.send(CH.hit, over),
  gesture: (e, zone) => ipcRenderer.send(CH.gesture, e, zone),
  speech: pcm => ipcRenderer.send(CH.speech, pcm),
  openMenu: () => ipcRenderer.send(CH.menu),
  ...(test && { say: (text: string) => ipcRenderer.send(CH.say, text) })
}
contextBridge.exposeInMainWorld('mate', bridge)
