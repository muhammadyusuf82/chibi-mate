import { contextBridge, ipcRenderer } from 'electron'
import { SETTINGS_CH as CH } from '../shared/ipc'
import type { SettingsBridge } from '../shared/settings'

const bridge: SettingsBridge = {
  get: () => ipcRenderer.invoke(CH.get),
  set: change => ipcRenderer.invoke(CH.set, change),
  saveKey: key => ipcRenderer.invoke(CH.saveKey, key),
  clearKey: () => ipcRenderer.invoke(CH.clearKey),
  retrySpeech: () => ipcRenderer.send(CH.retrySpeech),
  openConsole: () => ipcRenderer.send(CH.openConsole),
  onChange: cb => {
    const listener = () => cb()
    ipcRenderer.on(CH.changed, listener)
    return () => ipcRenderer.off(CH.changed, listener)
  }
}
contextBridge.exposeInMainWorld('settings', bridge)
