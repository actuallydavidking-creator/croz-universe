const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const lum = (h: string) => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
/** WCAG 2 contrast ratio, 1 to 21. */
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
const hex = (c: number[]) => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')

/** Finds the main colours of a picture: group a small copy finely, then keep groups that are large, vivid and unlike each other. */
export function pickColors(px: Uint8ClampedArray, n: number): string[] {
  const p: number[][] = []
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) p.push([px[i], px[i + 1], px[i + 2]])
  if (!p.length) return []
  const d = (a: number[], b: number[]) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2
  const count = new Map<string, { c: number[]; n: number }>()
  for (const c of p) { const k = c.map(x => x >> 4).join(); const e = count.get(k); e ? e.n++ : count.set(k, { c, n: 1 }) }
  const top = [...count.values()].sort((a, b) => b.n - a.n), seeds = [top[0].c]
  while (seeds.length < 24 && seeds.length < top.length) { let best = top[0], s = -1; for (const t of top) { const v = Math.min(...seeds.map(x => d(x, t.c))) * Math.sqrt(t.n); if (v > s) { s = v; best = t } } if (s <= 0) break; seeds.push(best.c) }
  let mid = seeds, size: number[] = []
  for (let r = 0; r < 10; r++) {
    const sum = mid.map(() => [0, 0, 0, 0])
    for (const c of p) { let b = 0, bd = Infinity; mid.forEach((m, i) => { const v = d(m, c); if (v < bd) { bd = v; b = i } }); const s = sum[b]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++ }
    mid = mid.map((m, i) => sum[i][3] ? sum[i].slice(0, 3).map(x => x / sum[i][3]) : m); size = sum.map(s => s[3])
  }
  // Outlines and small accents carry a design, so vividness counts as well as area.
  const g = mid.map((c, i) => ({ c, share: size[i] / p.length, vivid: (Math.max(...c) - Math.min(...c)) / 255 })).filter(x => x.share > .002)
  const worth = (x: typeof g[0]) => Math.pow(x.share, .3) * (.25 + x.vivid), first = g.reduce((a, b) => b.share > a.share ? b : a), out = [first]
  while (out.length < n && out.length < g.length) out.push(g.filter(x => !out.includes(x)).reduce((a, b) => { const v = (x: typeof a) => Math.sqrt(Math.min(...out.map(o => d(o.c, x.c)))) * worth(x); return v(b) > v(a) ? b : a }))
  return [...new Set(out.sort((a, b) => b.share - a.share).map(x => hex(x.c)))]
}
export async function colorsFrom(src: string, n: number) {
  const im = new Image(); im.src = src; await im.decode()
  const k = Math.min(1, 120 / Math.max(im.naturalWidth || 120, im.naturalHeight || 120)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round((im.naturalWidth || 120) * k)); c.height = Math.max(1, Math.round((im.naturalHeight || 120) * k))
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, c.width, c.height)
  return pickColors(g.getImageData(0, 0, c.width, c.height).data, n)
}
