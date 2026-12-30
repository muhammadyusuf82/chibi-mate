import type { ReactNode } from 'react'

const icon = (content: ReactNode) => () => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{content}</svg>
)
export const Sliders = icon(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>)
export const Swap = icon(<><path d="M4 9h14l-4-4M20 15H6l4 4" /></>)
export const Sound = icon(<><path d="M4 10v4h3l5 4V6L7 10z" /><path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a8 8 0 0 1 0 10" /></>)
export const Mute = icon(<><path d="M4 10v4h3l5 4V6L7 10z" /><path d="m16 10 4 4M20 10l-4 4" /></>)
export const Face = icon(<><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.5M15 9.5v.5" /></>)
export const Spark = icon(<path d="M12 3c.8 5 3 7.200 8 9-5 1.800-7.200 4-8 9-.8-5-3-7.200-8-9 5-1.800 7.200-4 8-9z" />)
export const Plus = icon(<path d="M12 5v14M5 12h14" />)
export const Cross = icon(<path d="m6 6 12 12M18 6 6 18" />)
export const Back = icon(<path d="M19 12H5l6-6M5 12l6 6" />)
export const Picture = icon(<><rect x="3" y="4" width="18" height="16" rx="4" /><circle cx="9" cy="10" r="1.500" /><path d="m4 18 5-4 3 2 4-4 4 4" /></>)
export const Hand = icon(<path d="M8 13V5.500a1.500 1.500 0 0 1 3 0V11V4a1.500 1.500 0 0 1 3 0v7V5.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7c-2.500 0-4-1-5.200-3l-2-3.500a1.500 1.500 0 0 1 2.600-1.500L8 15" />)
