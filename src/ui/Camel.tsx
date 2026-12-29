import { useEffect, useRef } from 'react'
import lean from '../assets/camel/lean.webp'
import leanI from '../assets/camel/lean-iris.webp'
import leanL from '../assets/camel/lean-lid.webp'
import leanM from '../assets/camel/lean-mask.webp'
import peek from '../assets/camel/peek.webp'
import peekI from '../assets/camel/peek-iris.webp'
import peekL from '../assets/camel/peek-lid.webp'
import peekM from '../assets/camel/peek-mask.webp'
import lie from '../assets/camel/lie.webp'
import lieI from '../assets/camel/lie-iris.webp'
import lieL from '../assets/camel/lie-lid.webp'
import lieM from '../assets/camel/lie-mask.webp'
import stand from '../assets/camel/stand.webp'
import standI from '../assets/camel/stand-iris.webp'
import standL from '../assets/camel/stand-lid.webp'
import standM from '../assets/camel/stand-mask.webp'
import wave from '../assets/camel/wave.webp'
import waveI from '../assets/camel/wave-iris.webp'
import waveL from '../assets/camel/wave-lid.webp'
import waveM from '../assets/camel/wave-mask.webp'

/* Each pose is the supplied drawing split in four: the picture without irises, the irises, the shape they may show in, and
   closed lids. `line` is how far down the picture the edge it rests on sits, `eyes` the box around both eyes, all in percent. */
const P = {
  lean: { src: [lean, leanI, leanM, leanL], w: 136, ratio: .891, line: 96.017, eyes: [39.355, 42.216, 45.161, 19.334], dx: 1.857, dy: 2.622 },
  peek: { src: [peek, peekI, peekM, peekL], w: 136, ratio: .6912, line: 88.153, eyes: [39.394, 54.478, 45.132, 24.907], dx: 1.857, dy: 2.622 },
  lie: { src: [lie, lieI, lieM, lieL], w: 176, ratio: .6434, line: 97.286, eyes: [46.984, 44.819, 31.164, 16.53], dx: 2.207, dy: 3.483 },
  stand: { src: [stand, standI, standM, standL], w: 108, ratio: 1.043, line: 99.187, eyes: [43.065, 33.914, 42.399, 15.505], dx: 1.857, dy: 2.622 },
  wave: { src: [wave, waveI, waveM, waveL], w: 112, ratio: 1.1697, line: 76.049, eyes: [34.151, 33.042, 42.263, 11.772], dx: 2.097, dy: 3.465 },
}
export type Perch = keyof typeof P
/** Camel, sitting on whatever edge this is placed at. Her eyes follow the pointer, and wander when it's still. */
export default function Camel({ pose, scale = 1 }: { pose: Perch; scale?: number }) {
  const p = P[pose], w = p.w * scale, h = w * p.ratio, ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current!; if (document.documentElement.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let moved = 0
    const look = (x: number, y: number) => { el.style.setProperty('--lx', x.toFixed(2)); el.style.setProperty('--ly', y.toFixed(2)) }
    const follow = (e: PointerEvent) => { const r = el.getBoundingClientRect(), x = e.clientX - r.left - r.width * .62, y = e.clientY - r.top - r.height * .5, far = Math.max(90, Math.hypot(x, y)); moved = Date.now(); look(x / far, y / far) }
    const wander = setInterval(() => { if (Date.now() - moved > 2500) look(Math.random() < .35 ? 0 : Math.random() * 2 - 1, Math.random() * 1.2 - .4) }, 1900)
    addEventListener('pointermove', follow, { passive: true }); return () => { clearInterval(wander); removeEventListener('pointermove', follow) }
  }, [pose])
  const [base, iris, mask, lid] = p.src, [l, t, ew, eh] = p.eyes, box = { left: l + '%', top: t + '%', width: ew + '%', height: eh + '%' }
  return <span ref={ref} key={pose} className={'camel ' + pose} aria-hidden="true" style={{ width: w, height: h, top: -h * p.line / 100, transformOrigin: `50% ${p.line}%` }}><img src={base} alt="" draggable={false} />
    <span className="gaze" style={{ ...box, maskImage: `url(${mask})`, WebkitMaskImage: `url(${mask})` }}><img src={iris} alt="" draggable={false} style={{ transform: `translate(calc(var(--lx,0)*${p.dx}%),calc(var(--ly,0)*${p.dy}%))` }} /></span><img className="lid" src={lid} alt="" draggable={false} style={box} /></span>
}
