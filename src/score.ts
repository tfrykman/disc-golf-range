export type Target = { x: number; z: number; label: string }

export const SHOTS_PER_ROUND = 5

export const TARGETS: Target[] = [
  { x: 0, z: 160, label: '160' },
  { x: -14, z: 240, label: '240' },
  { x: 12, z: 320, label: '320' },
  { x: -8, z: 400, label: '400' },
]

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
