export type AimTarget = { x: number; z: number; label?: string }

export type AimSnapState = {
  centerDeg: number | null
}

const SNAP_WINDOW_DEG = 8
const FINE_ADJUST_DEG = 5

export function targetAimDeg(target: AimTarget): number {
  return (Math.atan2(target.x, target.z) * 180) / Math.PI
}

/** Snap toward a target center, then allow a small left/right adjustment. */
export function snapAim(rawDeg: number, targets: AimTarget[], state: AimSnapState): number {
  const raw = wrapDeg(rawDeg)
  if (state.centerDeg !== null) {
    const delta = wrapDeg(raw - state.centerDeg)
    if (Math.abs(delta) <= FINE_ADJUST_DEG) return wrapDeg(state.centerDeg + delta)
    state.centerDeg = null
  }

  let best: number | null = null
  let bestDelta = SNAP_WINDOW_DEG
  for (const target of targets) {
    const center = targetAimDeg(target)
    const delta = Math.abs(wrapDeg(raw - center))
    if (delta <= bestDelta) {
      best = center
      bestDelta = delta
    }
  }
  if (best === null) return raw
  state.centerDeg = best
  return best
}

export function wrapDeg(value: number): number {
  let next = value
  while (next > 180) next -= 360
  while (next < -180) next += 360
  return next
}
