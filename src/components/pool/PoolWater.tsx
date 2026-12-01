// The water over the tiles: depth shading, and caustics (light rippling across the floor). The
// caustics are two small seamless tiles of noise (public/caustics-a.svg and -b.svg), drawn once
// and repeated, in layers drifting against each other: on screen from the first frame, and only
// their position animates, so the browser has nothing to recompute.
export function PoolWater() {
  return (
    <>
      <div className="water" aria-hidden="true" />
      <div className="caustics" aria-hidden="true">
        <div className="caustics__a" />
        <div className="caustics__b" />
      </div>
    </>
  )
}
