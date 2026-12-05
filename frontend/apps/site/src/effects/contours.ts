/**
 * Faint contour lines behind the page, like a topographic map (or rings of
 * coffee). Made once from a smooth random height field with "marching
 * squares", and drawn as an SVG in `currentColor`, so they follow each
 * section's colours.
 */
export function contourSvg({
  width = 1600,
  height = 1000,
  cell = 14,
  levels = 9,
  seed = 7,
} = {}): string {
  const cols = Math.ceil(width / cell) + 1
  const rows = Math.ceil(height / cell) + 1
  const random = mulberry32(seed)
  // a few soft "hills" added together make a smooth landscape
  const hills = Array.from({ length: 14 }, () => ({
    x: random() * width,
    y: random() * height,
    r: 180 + random() * 420,
    h: random() < 0.5 ? -1 : 1,
  }))
  const field: number[][] = []
  for (let j = 0; j < rows; j++) {
    const row: number[] = []
    for (let i = 0; i < cols; i++) {
      const x = i * cell
      const y = j * cell
      let v = 0
      for (const hill of hills) {
        const d2 = ((x - hill.x) ** 2 + (y - hill.y) ** 2) / (hill.r * hill.r)
        v += hill.h * Math.exp(-d2)
      }
      row.push(v)
    }
    field.push(row)
  }
  const paths: string[] = []
  for (let k = 1; k <= levels; k++) {
    const level = -1.2 + (k / (levels + 1)) * 2.4
    let d = ''
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = field[j][i]
        const b = field[j][i + 1]
        const c = field[j + 1][i + 1]
        const e = field[j + 1][i]
        const x = i * cell
        const y = j * cell
        // where the level crosses each side of the square
        const top = cross(a, b, level) && [x + lerp(a, b, level) * cell, y]
        const right = cross(b, c, level) && [x + cell, y + lerp(b, c, level) * cell]
        const bottom = cross(e, c, level) && [x + lerp(e, c, level) * cell, y + cell]
        const left = cross(a, e, level) && [x, y + lerp(a, e, level) * cell]
        const points = [top, right, bottom, left].filter((p): p is number[] => Array.isArray(p))
        for (let p = 0; p + 1 < points.length; p += 2) {
          d += `M${points[p][0].toFixed(1)} ${points[p][1].toFixed(1)}L${points[p + 1][0].toFixed(1)} ${points[p + 1][1].toFixed(1)}`
        }
      }
    }
    paths.push(`<path d="${d}"/>`)
  }
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"
    fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke">${paths.join('')}</svg>`
}

const cross = (a: number, b: number, level: number) => a < level !== b < level
const lerp = (a: number, b: number, level: number) => (level - a) / (b - a)

/** A small random number generator with a seed: the same lines on every build. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
