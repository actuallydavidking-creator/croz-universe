import type { Theme } from '../types'
import alt1 from '../assets/logo-alt-1.png'
import alt2 from '../assets/logo-alt-2.png'
import alt3 from '../assets/logo-alt-3.png'
import alt4 from '../assets/logo-alt-4.png'

/** Each theme uses the supplied shade that reads best on it. */
export const LOGOS: Record<Theme, string> = { dark: alt2, light: alt4, inkwild: alt1 }
export const PRINT_LOGO = alt3
export const Logo = ({ theme, size = 34 }: { theme: Theme; size?: number }) => <img className="logo" src={LOGOS[theme]} alt="" height={size} style={{ height: size }} />
