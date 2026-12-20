export type Target = { x: number; z: number; label: string }

export const SHOTS_PER_ROUND = 5

/** Range targets sit inside the starting distance caps: putter, mid, fairway, distance. */
export const TARGETS: Target[] = [
  { x: 0, z: 120, label: '120' },
  { x: -12, z: 165, label: '165' },
  { x: 10, z: 210, label: '210' },
  { x: -8, z: 250, label: '250' },
]

export type CircleBasket = Target & { dist: number; angleDeg: number }

export const CIRCLE_BASKETS: CircleBasket[] = Array.from({ length: 10 }, (_, index) => {
  const dist = (index + 1) * 10
  const angleDeg = index * 36
  const angle = (angleDeg * Math.PI) / 180
  return {
    dist,
    angleDeg,
    x: Math.sin(angle) * dist,
    z: Math.cos(angle) * dist,
    label: `${dist} ft`,
  }
})

export function scoreLanding(x: number, z: number): { points: number; target: string; distanceFt: number } {
  let best = TARGETS[0]
  let bestDist = Infinity
  for (const target of TARGETS) {
    const dist = Math.hypot(x - target.x, z - target.z)
    if (dist < bestDist) {
      best = target
      bestDist = dist
    }
  }
  let points = 0
  if (bestDist <= 10) points = 100
  else if (bestDist <= 22) points = 60
  else if (bestDist <= 36) points = 30
  else if (bestDist <= 50) points = 10
  return { points, target: best.label, distanceFt: bestDist }
}

export function scoreCircleLanding(
  x: number,
  z: number,
  caughtLabel: string | null,
): { points: number; target: string; distanceFt: number; made: boolean } {
  if (caughtLabel) {
    return { points: 100, target: caughtLabel, distanceFt: 0, made: true }
  }
  let best = CIRCLE_BASKETS[0]
  let bestDist = Infinity
  for (const basket of CIRCLE_BASKETS) {
    const dist = Math.hypot(x - basket.x, z - basket.z)
    if (dist < bestDist) {
      best = basket
      bestDist = dist
    }
  }
  let points = 0
  if (bestDist <= 6) points = 40
  else if (bestDist <= 12) points = 15
  return { points, target: best.label, distanceFt: bestDist, made: false }
}
