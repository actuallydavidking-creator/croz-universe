import { memo } from 'react'
export type Mood = 'happy' | 'cheer' | 'sleep'

const INK = '#3b2d5e'
function Face({ x, y, s = 1, mood, gap = 13, mouth = true }: { x: number; y: number; s?: number; mood: Mood; gap?: number; mouth?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
    {[-gap, gap].map(e => mood === 'happy'
      ? <g key={e} className="blink"><ellipse cx={e} cy="0" rx="4" ry="5.2" fill={INK} stroke="none" /><circle cx={e + 1.4} cy="-1.8" r="1.5" fill="#fff" stroke="none" /></g>
      : <path key={e} d={mood === 'cheer' ? `M${e - 5} 2q5 -8 10 0` : `M${e - 5} 0q5 5 10 0`} />)}
    {[-gap - 8, gap + 8].map(e => <ellipse key={e} cx={e} cy="8" rx="4.5" ry="2.8" fill="#ff8f8f" opacity=".7" stroke="none" />)}
    {mouth && (mood === 'cheer' ? <path d="M-6 6h12a6 7 0 0 1-12 0Z" fill="#c2405c" strokeWidth="2.4" /> : mood === 'sleep' ? <ellipse cx="0" cy="9" rx="2.4" ry="3" fill={INK} stroke="none" /> : <path d="M-4.5 7q4.5 5 9 0" strokeWidth="2.6" />)}
  </g>
}
const o = { stroke: INK, strokeWidth: 3.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
const Bodies: Record<string, (m: Mood) => React.ReactNode> = {
  blot: m => <>
    <path d={m === 'cheer' ? 'M30 70Q16 58 17 46M90 70Q104 58 103 46' : 'M30 74Q18 78 18 88M90 74Q102 78 102 88'} fill="none" {...o} strokeWidth="6" />
    <path d="M60 10C66 26 94 46 94 74C94 96 80 108 60 108S26 96 26 74C26 46 52 32 60 10Z" fill="#6f7ff0" {...o} />
    <path d="M36 72C37 58 46 48 52 41" fill="none" stroke="#b9c2ff" strokeWidth="6" strokeLinecap="round" />
    <circle cx="96" cy="26" r="5" fill="#6f7ff0" {...o} strokeWidth="2.6" /><path d="M46 108v5M74 108v5" {...o} strokeWidth="6" />
    <Face x={60} y={72} mood={m} />
  </>,
  smudge: m => <>
    <circle cx="34" cy="30" r="10" fill="#f79bb4" {...o} /><circle cx="86" cy="30" r="10" fill="#f79bb4" {...o} />
    <path d={m === 'cheer' ? 'M26 66L12 50M94 66L108 50' : 'M26 74L14 84M94 74L106 84'} {...o} strokeWidth="7" />
    <rect x="26" y="26" width="68" height="82" rx="17" fill="#f79bb4" {...o} />
    <path d="M27.6 78H92.400V91a15.4 15.4 0 0 1-15.4 15.400H43A15.4 15.4 0 0 1 27.6 91Z" fill="#6cb8ec" /><path d="M27 78H93" {...o} />
    <path d="M36 44q2 -8 10 -9" fill="none" stroke="#ffd3df" strokeWidth="5" strokeLinecap="round" />
    <Face x={60} y={56} mood={m} /><path d="M18 112h8M96 113h9M104 107h5" {...o} strokeWidth="2.6" stroke="#f79bb4" />
  </>,
  nibbin: m => <>
    <path d="M58 22q-4 -14 8 -14M64 22q4 -10 14 -7" fill="none" {...o} />
    <path d={m === 'cheer' ? 'M30 66Q8 56 8 36Q30 40 40 56Z' : 'M30 60Q12 70 16 92Q34 90 42 78Z'} fill="#3fb59b" {...o} />
    <path d={m === 'cheer' ? 'M90 66Q112 56 112 36Q90 40 80 56Z' : 'M90 60Q108 70 104 92Q86 90 78 78Z'} fill="#3fb59b" {...o} />
    <path d="M48 104v9m-6 0h12M72 104v9m-6 0h12" fill="none" {...o} />
    <ellipse cx="60" cy="64" rx="33" ry="42" fill="#7fdcc0" {...o} /><ellipse cx="60" cy="86" rx="20" ry="18" fill="#e4fbf0" />
    <Face x={60} y={48} mood={m} gap={16} mouth={false} />
    <path d="M51 54Q60 48 69 54Q69 66 60 80Q51 66 51 54Z" fill="#ffcf5c" {...o} strokeWidth="2.8" /><path d="M60 78V65" {...o} strokeWidth="2" /><circle cx="60" cy="62" r="2.6" fill={INK} />
  </>,
  fanwick: m => <>
    {['#ff7d6b', '#ffb14f', '#ffdc5e', '#8fd97f', '#5fc8d8', '#8d9bf5', '#d48cec'].map((c, i) => <g key={c} transform={`rotate(${-78 + i * 26} 60 84)`}><rect x="50" y="12" width="20" height="58" rx="5" fill="#fff" {...o} strokeWidth="2.8" /><path d="M51.4 17a3.6 3.6 0 0 1 3.6-3.600h10a3.6 3.6 0 0 1 3.6 3.600v28H51.400Z" fill={c} /></g>)}
    <path d={m === 'cheer' ? 'M36 88L22 76M84 88L98 76' : 'M36 94L26 100M84 94L94 100'} {...o} strokeWidth="6" />
    <path d="M60 50C82 50 92 68 92 86S80 110 60 110S28 104 28 86S38 50 60 50Z" fill="#f3cfa4" {...o} />
    <Face x={60} y={80} mood={m} /><ellipse cx="60" cy="83" rx="4" ry="3" fill={INK} />
  </>,
  curlo: m => <>
    <path d="M16 106Q14 92 28 92H70Q80 90 80 66Q80 48 94 48T108 66Q108 106 84 106Z" fill="#ffe08a" {...o} />
    <path d={m === 'cheer' ? 'M88 50L80 30M101 50L110 30' : 'M88 50L84 32M101 50L107 34'} fill="none" {...o} /><circle cx={m === 'cheer' ? 80 : 84} cy="29" r="4.5" fill="#ff7d6b" {...o} strokeWidth="2.5" /><circle cx={m === 'cheer' ? 110 : 107} cy="31" r="4.5" fill="#ff7d6b" {...o} strokeWidth="2.5" />
    <circle cx="45" cy="64" r="34" fill="#ff9d7a" {...o} /><circle cx="45" cy="64" r="24" fill="none" stroke="#ffc9b3" strokeWidth="4" /><circle cx="45" cy="64" r="13" fill="#fff" {...o} />
    <path d="M45 98H72V90" fill="none" stroke="#ff9d7a" strokeWidth="6" />
    <Face x={94} y={68} s={.72} mood={m} gap={9} />
  </>,
  layer: m => <>
    <path d={m === 'cheer' ? 'M22 74L10 56M98 74L110 56' : 'M24 84L12 92M96 84L108 92'} {...o} strokeWidth="6" />
    <path d="M60 66L106 88L60 111L14 88Z" fill="#8d9bf5" {...o} /><path d="M60 50L106 72L60 95L14 72Z" fill="#ffa3c4" {...o} />
    <path d="M60 14C84 14 98 32 106 54L60 78L14 54C22 32 36 14 60 14Z" fill="#c6f0a4" {...o} />
    <path d="M34 34q8 -9 18 -11" fill="none" stroke="#ecffdc" strokeWidth="5" strokeLinecap="round" />
    <Face x={60} y={47} mood={m} />
  </>,
}
export default memo(function Critter({ id, mood = 'happy', size = 96, label }: { id: string; mood?: Mood; size?: number; label?: string }) {
  return <svg className={'critter ' + mood} viewBox="0 0 120 120" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <ellipse cx="60" cy="114" rx="34" ry="4" fill={INK} opacity=".16" /><g className="body">{(Bodies[id] || Bodies.blot)(mood)}</g>
  </svg>
})
