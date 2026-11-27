// Jump height from flight time (SPEC §8): h = g × t² / 8, with t = frames / fps.
const G = 9.81

function heightCm(frames: number, fps: number): number {
  const t = frames / fps
  return ((G * t * t) / 8) * 100
}

/** Jump height in cm, to 0.1 cm; undefined for missing or non-positive input. */
export function jumpHeightCm(frames?: number, fps?: number): number | undefined {
  if (!frames || !fps || frames <= 0 || fps <= 0) return undefined
  return Math.round(heightCm(frames, fps) * 10) / 10
}

/** How much one frame of counting error changes the height, in cm (the value's precision). */
export function jumpPrecisionCm(frames?: number, fps?: number): number | undefined {
  if (!frames || !fps || frames <= 0 || fps <= 0) return undefined
  return Math.round((heightCm(frames + 1, fps) - heightCm(frames, fps)) * 10) / 10
}
