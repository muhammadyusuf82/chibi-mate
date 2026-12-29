/** Channel names shared by the main process and the preload scripts. */
export const CH = {
  ready: 'companion:ready',
  event: 'companion:event',
  hit: 'companion:hit',
  gesture: 'companion:gesture',
  speech: 'companion:speech',
  menu: 'companion:menu',
  say: 'companion:say' // handled in test mode only
} as const
