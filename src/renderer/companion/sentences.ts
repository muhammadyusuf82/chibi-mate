/** Splits off the sentences that are certainly finished: punctuation followed by a space. */
export function takeSentences(text: string): { sentences: string[]; rest: string } {
  const parts = text.split(/(?<=[.!?…])\s+/)
  const rest = parts.pop() ?? ''
  return { sentences: parts.filter(Boolean), rest }
}
