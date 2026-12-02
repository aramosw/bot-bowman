// The palette follows the local clock: Night Swim from 17:00 until 05:00, Chlorine in the day. It's
// set as `data-palette` on <html> (styles/lanes.css) and checked again each minute, so it changes
// over while the page is open. Settings can hold one palette instead, remembered on this device; the
// landing page's development switcher holds one for the visit only.

export type Palette = 'chlorine' | 'night'

const KEY = 'set-split.palette'

export function paletteAt(date: Date): Palette {
  const hour = date.getHours()
  return hour >= 17 || hour < 5 ? 'night' : 'chlorine'
}

function saved(): Palette | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'chlorine' || value === 'night' ? value : null
  } catch {
    return null
  }
}

let held: Palette | null = null

function apply() {
  document.documentElement.dataset.palette = held ?? paletteAt(new Date())
}

/** Sets the palette now and keeps it in step with the clock. */
export function startPaletteClock(): void {
  held = saved()
  apply()
  window.setInterval(apply, 60_000)
}

/** Holds a palette regardless of the time, or `null` to follow the clock again; `remember` keeps it for next time. */
export function holdPalette(palette: Palette | null, { remember = false }: { remember?: boolean } = {}): void {
  held = palette
  if (remember) {
    try {
      if (palette) localStorage.setItem(KEY, palette)
      else localStorage.removeItem(KEY)
    } catch {
      // Storage unavailable: it holds for this visit only.
    }
  }
  apply()
}

export function heldPalette(): Palette | null {
  return held
}
