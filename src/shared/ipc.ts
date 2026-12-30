/** Channel names shared by the main process and the preload scripts. */
export const CH = {
  ready: 'companion:ready',
  event: 'companion:event',
  hit: 'companion:hit',
  gesture: 'companion:gesture',
  speech: 'companion:speech',
  voice: 'companion:voice',
  menu: 'companion:menu',
  button: 'companion:button',
  reload: 'companion:reload',
  say: 'companion:say' // handled in test mode only
} as const

export const SETTINGS_CH = {
  get: 'settings:get',
  set: 'settings:set',
  saveKey: 'settings:save-key',
  clearKey: 'settings:clear-key',
  retrySpeech: 'settings:retry-speech',
  openConsole: 'settings:open-console',
  setProfile: 'settings:set-profile',
  saveCharacter: 'settings:save-character',
  removeCharacter: 'settings:remove-character',
  tryVoice: 'settings:try-voice',
  changed: 'settings:changed'
} as const
