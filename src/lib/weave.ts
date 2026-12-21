/**
 * Every subject has its own cloth, drawn from hablon, the handwoven textile of Western Visayas.
 * The pattern is generated as a small SVG, so covers cost no downloads and work offline.
 */
interface Dye {
  label: string
  /** Dark enough for white text. */
  base: string
  thread: string
  accent: string
}

export const DYES: Record<string, Dye> = {
  crimson: { label: 'Crimson', base: '#9c1231', thread: '#ff8f6b', accent: '#ffc52e' },
  rust: { label: 'Rust', base: '#9a3b06', thread: '#ffb35c', accent: '#1f7a6d' },
  olive: { label: 'Olive', base: '#4f5a08', thread: '#c9d64a', accent: '#f4772e' },
  forest: { label: 'Forest', base: '#0c5434', thread: '#6fd08c', accent: '#ffc52e' },
  teal: { label: 'Teal', base: '#045c62', thread: '#5fd6cf', accent: '#ff7d5c' },
  ocean: { label: 'Ocean', base: '#074f8f', thread: '#62bdf5', accent: '#ffd24a' },
  indigo: { label: 'Indigo', base: '#2b3396', thread: '#8f9dff', accent: '#ffc52e' },
  violet: { label: 'Violet', base: '#54289c', thread: '#c59bff', accent: '#4fd8b8' },
  plum: { label: 'Plum', base: '#78196b', thread: '#f58ad8', accent: '#ffc52e' },
  rose: { label: 'Rose', base: '#aa1552', thread: '#ffa0bd', accent: '#39b6c9' },
  cocoa: { label: 'Cocoa', base: '#67391c', thread: '#e6b07a', accent: '#5cc2a0' },
  slate: { label: 'Slate', base: '#34465a', thread: '#a9c0d8', accent: '#ffb02e' },
}

export const dyeOf = (color: string | undefined): Dye => DYES[color ?? ''] ?? DYES.forest

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

type Stripe = readonly [at: number, width: number, color: string]
const cache = new Map<string, string>()

/** CSS background-image for a cloth. The same subject and seed always give the same cloth. */
export function weave(color: string | undefined, seed: string): string {
  const key = `${color}|${seed}`
  const known = cache.get(key)
  if (known) return known

  const { base, thread, accent } = dyeOf(color)
  let h = hash(seed)
  const pick = (n: number) => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
    return h % n
  }
  const size = 112 + pick(3) * 16
  const mid = size / 2
  // Half a stripe set, mirrored, the way a warp is laid out on the loom.
  const stripes = (): Stripe[] => {
    const a = 6 + pick(5) * 3
    const b = a + 8 + pick(4) * 3
    const half: Stripe[] = [[a, 2 + pick(4), thread], [b, 1.5, '#ffffff'], [b + 5 + pick(3) * 2, 4 + pick(5), accent]]
    return [...half, ...half.map(([x, w, c]) => [size - x - w, w, c] as const), [mid - 2, 4, pick(2) ? thread : '#ffffff']]
  }
  const warp = stripes().map(([x, w, c]) => `<rect x='${x}' width='${w}' height='${size}' fill='${c}'/>`).join('')
  const weft = stripes().map(([y, w, c]) => `<rect y='${y}' width='${size}' height='${w}' fill='${c}'/>`).join('')
  // Some cloths carry a row of diamonds, like a supplementary weft.
  const step = size / 8
  const diamonds = pick(3) === 0 ? '' :
    `<g fill='${pick(2) ? accent : '#ffffff'}'>${Array.from({ length: 8 }, (_, i) => `<path d='M${i * step + step / 2} ${mid - 6}l5 6-5 6-5-6z'/>`).join('')}</g>`
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>` +
    `<defs><pattern id='t' width='4' height='4' patternUnits='userSpaceOnUse'><path d='M-1 1l2-2M0 4l4-4M3 5l2-2' stroke='#fff' stroke-width='1.5'/></pattern>` +
    `<mask id='m'><rect width='${size}' height='${size}' fill='url(#t)'/></mask></defs>` +
    `<rect width='${size}' height='${size}' fill='${base}'/><g opacity='.62'>${warp}</g><g mask='url(#m)'>${weft}</g>${diamonds}` +
    `<rect width='${size}' height='${size}' fill='#000' opacity='.13' mask='url(#m)'/></svg>`
  const css = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  cache.set(key, css)
  return css
}
