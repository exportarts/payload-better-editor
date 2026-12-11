export const VIEWPORT_MIN = 240
export const VIEWPORT_MAX = 2400

export const clampViewport = (n: number): number =>
  Math.min(VIEWPORT_MAX, Math.max(VIEWPORT_MIN, n))
