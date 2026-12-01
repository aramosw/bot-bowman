// The water over the tiles: depth shading, and caustics (light rippling across the floor). The
// caustics are drawn once, from noise, into a white-on-clear texture, and two layers of it drift
// against each other: only their position animates, so the browser never redraws the noise. The
// texture is drawn small (the light is soft anyway, so scaling it up costs nothing visible) and only
// once the page has painted, so it never holds up the first frame; it then fades in.
import { useEffect, useState } from 'react'

function texture(frequency: string, seed: number, table: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='450'>` +
    `<filter id='c' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${frequency.split(' ').map((f) => Number(f) * 3).join(' ')}' numOctaves='2' seed='${seed}'/>` +
    `<feColorMatrix type='saturate' values='0'/>` +
    `<feComponentTransfer><feFuncR type='table' tableValues='${table}'/><feFuncG type='table' tableValues='${table}'/><feFuncB type='table' tableValues='${table}'/></feComponentTransfer>` +
    `<feColorMatrix type='luminanceToAlpha' result='a'/>` +
    `<feFlood flood-color='white'/><feComposite in2='a' operator='in'/>` +
    `</filter><rect width='100%' height='100%' filter='url(#c)'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

const RIPPLES_A = texture('0.011 0.016', 4, '0 0 0.1 1 0.1 0 0')
const RIPPLES_B = texture('0.009 0.013', 11, '0 0 0 1 0 0 0')

export function PoolWater() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // After the first paint, when the browser has a moment.
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const id = idle(() => setReady(true), { timeout: 600 })
    return () => cancel(id)
  }, [])
  return (
    <>
      <div className="water" aria-hidden="true" />
      <div className={`caustics${ready ? ' caustics--ready' : ''}`} aria-hidden="true">
        {ready && (
          <>
            <div className="caustics__a" style={{ backgroundImage: RIPPLES_A }} />
            <div className="caustics__b" style={{ backgroundImage: RIPPLES_B }} />
          </>
        )}
      </div>
    </>
  )
}
