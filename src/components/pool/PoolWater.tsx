// The water over the tiles: depth shading, and caustics (light rippling across the floor) drawn from
// noise in two layers drifting against each other. Fixed behind the page.

function Caustic({ id, frequency, seed, table }: { id: string; frequency: string; seed: number; table: string }) {
  return (
    <svg className={`caustics__${id}`} preserveAspectRatio="none">
      <filter id={`ripple-${id}`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency={frequency} numOctaves={2} seed={seed} />
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncR type="table" tableValues={table} />
          <feFuncG type="table" tableValues={table} />
          <feFuncB type="table" tableValues={table} />
          <feFuncA type="table" tableValues="1 1" />
        </feComponentTransfer>
      </filter>
      <rect width="100%" height="100%" filter={`url(#ripple-${id})`} />
    </svg>
  )
}

export function PoolWater() {
  return (
    <>
      <div className="water" aria-hidden="true" />
      <div className="caustics" aria-hidden="true">
        <Caustic id="a" frequency="0.011 0.016" seed={4} table="0 0 0.1 1 0.1 0 0" />
        <Caustic id="b" frequency="0.009 0.013" seed={11} table="0 0 0 1 0 0 0" />
      </div>
    </>
  )
}
