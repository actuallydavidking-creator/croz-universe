import type { Settings } from '../types'
import mascot from '../assets/mascot.webp'
import { imgSrc } from '../store/images'
import { CRITTERS } from './critters-data'
import Critter, { type Mood } from './Critter'

export const buddyName = (p: Settings) => p.buddy === 'mascot' ? 'Your mascot' : p.buddy === 'custom' ? p.buddyName || 'Your companion' : CRITTERS.find(c => c.id === p.buddy)?.name || 'Your companion'
/** The chosen companion: the supplied mascot, an uploaded picture, or an Inkwild creature. */
export default function Buddy({ id, image = '', mood = 'happy', size = 110 }: { id: string; image?: string; mood?: Mood; size?: number }) {
  const src = id === 'custom' ? imgSrc(image) : id === 'mascot' || !CRITTERS.some(c => c.id === id) ? mascot : ''
  return src || id === 'custom' ? <span className={'buddy ' + mood} style={{ width: size, height: size }}><img src={src || mascot} alt="" draggable={false} /></span> : <Critter id={id} mood={mood} size={size} />
}
