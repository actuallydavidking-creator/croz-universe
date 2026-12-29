import type { Settings } from '../types'
import { POSES, type Pose } from './moods'
import { imgSrc } from '../store/images'
import { CRITTERS } from './critters-data'
import Critter, { type Mood } from './Critter'

export const buddyName = (p: Settings) => p.buddy === 'mascot' ? 'Your mascot' : p.buddy === 'custom' ? p.buddyName || 'Your companion' : CRITTERS.find(c => c.id === p.buddy)?.name || 'Your companion'
/** The chosen companion: the supplied mascot, an uploaded picture, or an Inkwild creature. */
export default function Buddy({ id, image = '', mood = 'happy', pose = 'idle', size = 110 }: { pose?: Pose; id: string; image?: string; mood?: Mood; size?: number }) {
  const src = id === 'custom' ? imgSrc(image) : id === 'mascot' || !CRITTERS.some(c => c.id === id) ? POSES[pose] : ''
  return src || id === 'custom' ? <span className={`buddy ${mood}${id === 'custom' ? '' : ' pose-' + pose}`} style={{ width: size, height: size }}><img src={src || POSES[pose]} alt="" draggable={false} /></span> : <Critter id={id} mood={mood} size={size} />
}
