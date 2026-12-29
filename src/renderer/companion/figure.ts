import type { ReplyKey } from '../../core/replies'
import type { Zone } from '../../shared/bridge'
import type { CharacterCue, MoodLevel } from '../../shared/types'

/** What the stage needs from the character, however it is drawn. */
export interface Figure {
  load(): Promise<void>
  setCue(cue: CharacterCue): void
  setMood(mood: MoodLevel): void
  setHeading(heading: -1 | 0 | 1): void
  setMouth(open: number): void
  /** The answer being given right now, if it is one of the ready-made ones. */
  setReply(key: ReplyKey | null): void
  /** What is under this point of the window; null where nothing is drawn. */
  hit(x: number, y: number): Zone | null
  dispose(): void
}
