import { artSrc } from '../lib/art'

export const imgSrc = (ref: string) => ref.startsWith('art:') ? artSrc(ref) : ref.startsWith('asset:') ? '/_blob/' + ref.slice(6) : ref.startsWith('data:image/') ? ref : ''

/** Shrinks large photos to 1800px before saving. GIFs and SVGs pass through untouched. */
export async function prepare(file: Blob): Promise<Blob> {
  if (!/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Use a PNG, JPG, WebP, GIF or SVG image.')
  if (file.size > 25e6) throw new Error('That image is over 25 MB. Export a smaller version and try again.')
  if (/gif|svg/.test(file.type)) return file
  const url = URL.createObjectURL(file)
  try {
    const im = new Image(); im.src = url
    await im.decode().catch(() => { throw new Error('That image could not be read. It may be damaged.') })
    const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight))
    if (k === 1 && file.size < 6e5) return file
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k)
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
    const out = await new Promise<Blob | null>(r => c.toBlob(r, file.type === 'image/png' ? 'image/webp' : 'image/jpeg', .86))
    return out && out.size < file.size ? out : file
  } finally { URL.revokeObjectURL(url) }
}
export function dataUrlToBlob(u: string) {
  const [h, b] = [u.slice(0, u.indexOf(',')), u.slice(u.indexOf(',') + 1)]
  const type = h.slice(5).split(';')[0]
  const s = h.includes('base64') ? atob(b) : decodeURIComponent(b)
  return new Blob([h.includes('base64') ? Uint8Array.from(s, c => c.charCodeAt(0)) : s], { type })
}
/** Every stored-image reference inside a record. */
export function refsIn(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') { if (/^asset:[\w-]+$/.test(x)) out.push(x) }
  else if (Array.isArray(x)) x.forEach(v => refsIn(v, out))
  else if (x && typeof x === 'object') Object.values(x).forEach(v => refsIn(v, out))
  return out
}
