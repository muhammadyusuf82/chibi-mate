import { contextBridge, ipcRenderer } from 'electron'
import { CH } from '../shared/ipc'

contextBridge.exposeInMainWorld('mate', {
  setHit: (over: boolean) => ipcRenderer.send(CH.hit, over)
})
