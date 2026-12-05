/**
 * The two text markers of the content files: *word* (serif accent) and
 * _word_ (hand-lettered). Split into pieces for components/Rich.tsx.
 */
export type Part = { text: string; style: 'accent' | 'hand' | null }

export function splitMarked(text: string): Part[] {
  return text
    .split(/(\*[^*]+\*|_[^_]+_)/)
    .filter(Boolean)
    .map((piece) => {
      if (/^\*[^*]+\*$/.test(piece)) return { text: piece.slice(1, -1), style: 'accent' as const }
      if (/^_[^_]+_$/.test(piece)) return { text: piece.slice(1, -1), style: 'hand' as const }
      return { text: piece, style: null }
    })
}
