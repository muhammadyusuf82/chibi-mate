import { contextBridge, ipcRenderer } from 'electron'
import { SETTINGS_CH as CH } from '../shared/ipc'
import type { SettingsBridge } from '../shared/settings'

const bridge: SettingsBridge = {
  get: () => ipcRenderer.invoke(CH.get),
  set: change => ipcRenderer.invoke(CH.set, change),
  saveKey: (provider, key) => ipcRenderer.invoke(CH.saveKey, provider, key),
  clearKey: provider => ipcRenderer.invoke(CH.clearKey, provider),
  retrySpeech: () => ipcRenderer.send(CH.retrySpeech),
  openConsole: provider => ipcRenderer.send(CH.openConsole, provider),
  setProfile: (who, change) => ipcRenderer.invoke(CH.setProfile, who, change),
  saveCharacter: (id, draft) => ipcRenderer.invoke(CH.saveCharacter, id, draft),
  removeCharacter: id => ipcRenderer.invoke(CH.removeCharacter, id),
  tryVoice: voice => ipcRenderer.invoke(CH.tryVoice, voice),
  onChange: cb => {
    const listener = () => cb()
    ipcRenderer.on(CH.changed, listener)
    return () => ipcRenderer.off(CH.changed, listener)
  }
}
contextBridge.exposeInMainWorld('settings', bridge)
