import { contextBridge, ipcRenderer } from 'electron'
import type { MateBridge } from '../shared/bridge'
import { CH } from '../shared/ipc'

const bridge: MateBridge = {
  test: process.argv.includes('--mate-test'),
  setHit: over => ipcRenderer.send(CH.hit, over)
}
contextBridge.exposeInMainWorld('mate', bridge)
