/** Original flat artwork used for sample images and for projects without a cover.
 *  A reference looks like "art:<layout>:<hex>-<hex>-<hex>"; nothing is stored but the reference. */
type C = [string, string, string]
const W = 480, H = 360
const L: ((c: C) => string)[] = [
  // low sun over bands
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><circle cx="240" cy="190" r="104" fill="${b}"/>${[0, 1, 2, 3, 4].map(i => `<rect y="${200 + i * 32}" width="480" height="${12 + i * 5}" fill="${i % 2 ? b : c}"/>`).join('')}`,
  // quarter-circle tiles
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/>${Array.from({ length: 12 }, (_, i) => { const x = (i % 4) * 120, y = Math.floor(i / 4) * 120, k = (i * 7 + 3) % 4; const o = [[x, y, x + 120, y, x, y + 120], [x + 120, y, x + 120, y + 120, x, y], [x + 120, y + 120, x, y + 120, x + 120, y], [x, y + 120, x, y, x + 120, y + 120]][k]; return `<path d="M${o[0]} ${o[1]}L${o[2]} ${o[3]}A120 120 0 0 1 ${o[4]} ${o[5]}Z" fill="${i % 3 ? b : c}"/>` }).join('')}`,
  // type specimen
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><rect x="300" width="180" height="360" fill="${b}"/><text x="36" y="262" font-family="Georgia,serif" font-size="250" fill="${c}">Rg</text><path d="M36 300H444M36 262H444" stroke="${c}" stroke-width="2"/>`,
  // tea tin
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><path d="M0 268H480V360H0Z" fill="${c}"/><ellipse cx="258" cy="306" rx="128" ry="16" fill="#000" opacity=".18"/><rect x="164" y="92" width="152" height="214" rx="10" fill="${b}"/><path d="M280 92h26a10 10 0 0 1 10 10v194a10 10 0 0 1-10 10h-26z" fill="#000" opacity=".12"/><rect x="172" y="62" width="136" height="34" rx="6" fill="${c}"/><circle cx="234" cy="190" r="44" fill="${a}"/><path d="M234 158c26 18 26 46 0 64c-26-18-26-46 0-64Z" fill="${c}"/><rect x="194" y="252" width="80" height="8" rx="4" fill="${a}"/>`,
  // concert poster waves
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M-20 ${120 + i * 40}q65 -${70 - i * 8} 130 0t130 0t130 0t130 0" fill="none" stroke="${i % 2 ? c : b}" stroke-width="${22 - i * 2}"/>`).join('')}<rect x="30" y="30" width="150" height="16" fill="${b}"/><rect x="30" y="56" width="92" height="16" fill="${c}"/>`,
  // three phone screens
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/>${[0, 1, 2].map(i => { const x = 62 + i * 126, y = 52 + (i % 2) * 34; return `<rect x="${x}" y="${y}" width="104" height="212" rx="16" fill="#1d1f22"/><rect x="${x + 6}" y="${y + 6}" width="92" height="200" rx="11" fill="${i === 1 ? c : '#fff'}"/><circle cx="${x + 52}" cy="${y + 72}" r="32" fill="${b}"/><rect x="${x + 18}" y="${y + 124}" width="68" height="10" rx="5" fill="${i === 1 ? a : c}"/><rect x="${x + 18}" y="${y + 142}" width="44" height="8" rx="4" fill="${b}"/>` }).join('')}`,
  // cut-paper flower
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><path d="M238 200C236 270 250 310 244 372" stroke="${c}" stroke-width="12" fill="none"/><path d="M244 300c40-44 92-30 104-22c-24 34-66 44-104 22Z" fill="${c}"/>${[0, 60, 120, 180, 240, 300].map(d => `<ellipse cx="240" cy="92" rx="34" ry="60" fill="${b}" transform="rotate(${d} 240 154)"/>`).join('')}<circle cx="240" cy="154" r="30" fill="${c}"/>`,
  // report pages with bars
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><rect x="58" y="60" width="176" height="244" fill="#fff"/><rect x="246" y="60" width="176" height="244" fill="${b}"/>${[44, 78, 60, 112, 140].map((h, i) => `<rect x="${80 + i * 27}" y="${276 - h}" width="19" height="${h}" fill="${i === 4 ? c : b}"/>`).join('')}<circle cx="334" cy="164" r="52" fill="${a}"/><path d="M334 164V112A52 52 0 0 1 379 190Z" fill="${c}"/><rect x="80" y="84" width="92" height="12" fill="${c}"/><rect x="278" y="244" width="112" height="10" fill="#fff"/><rect x="278" y="262" width="76" height="10" fill="#fff"/>`,
  // overlapping discs
  ([a, b, c]) => `<rect width="480" height="360" fill="${a}"/><circle cx="180" cy="190" r="120" fill="${b}"/><circle cx="310" cy="170" r="96" fill="${c}"/><path d="M0 360L150 210L300 360Z" fill="${c}" opacity=".55"/>`,
]
const cache = new Map<string, string>()
export function artSrc(ref: string) {
  let s = cache.get(ref)
  if (!s) {
    const [, n, cols = ''] = ref.split(':')
    const h = cols.split('-').map(x => /^[0-9a-f]{6}$/i.test(x) ? '#' + x : '#888')
    const svg = (L[+n] || L[8])([h[0], h[1] || '#fff', h[2] || '#222'])
    s = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="960" height="720">${svg}</svg>`)
    cache.set(ref, s)
  }
  return s
}
const mix = (hex: string, to: number, k: number) => [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('')
export function coverFor(p: { id: string; color: string; cover: string }) {
  if (p.cover) return p.cover
  const c = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#7d8590'
  const n = [0, 1, 4, 8][[...p.id].reduce((a, x) => a + x.charCodeAt(0), 0) % 4]
  return `art:${n}:${c.slice(1)}-${mix(c, 255, .55)}-${mix(c, 20, .5)}`
}
