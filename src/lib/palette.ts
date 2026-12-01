// The public pages' palette follows the local clock: Night Swim from 17:00 until 05:00, Chlorine in
// the day. It's set as `data-palette` on <html> (styles/lanes.css) and checked again each minute, so
// it changes over while the page is open. The development switcher can hold one palette instead.

export type Palette = 'chlorine' | 'night'

export function paletteAt(date: Date): Palette {
  const hour = date.getHours()
  return hour >= 17 || hour < 5 ? 'night' : 'chlorine'
}

let held: Palette | null = null

function apply() {
  document.documentElement.dataset.palette = held ?? paletteAt(new Date())
}

/** Sets the palette now and keeps it in step with the clock. */
export function startPaletteClock(): void {
  apply()
  window.setInterval(apply, 60_000)
}

/** Holds a palette regardless of the time, or `null` to follow the clock again. */
export function holdPalette(palette: Palette | null): void {
  held = palette
  apply()
}

export function heldPalette(): Palette | null {
  return held
}
