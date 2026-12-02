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

const FPS_KEY = 'set-split.jumpFps'

/** The frame rate last used to count a jump on this device, 240 fps until one is set. */
export function defaultFps(): number {
  return Number(localStorage.getItem(FPS_KEY)) || 240
}

export function rememberFps(fps: number): void {
  localStorage.setItem(FPS_KEY, String(fps))
}
