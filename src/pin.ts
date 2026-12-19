export const COURSE_PIN_SCALE = 0.2
export const COURSE_PIN_RANGE_FT = 75

export type PinPoint = { x: number; y: number; z: number }

export function coursePinInRange(player: PinPoint, disc: PinPoint): boolean {
  return Math.hypot(player.x - disc.x, player.z - disc.z) <= COURSE_PIN_RANGE_FT
}

export function coursePinBlocked(
  camera: PinPoint,
  disc: PinPoint,
  obstacles: Array<{ x: number; z: number; radius: number }>,
): boolean {
  const dx = disc.x - camera.x
  const dz = disc.z - camera.z
  const length = Math.hypot(dx, dz)
  if (length < 0.001) return false
  for (const obstacle of obstacles) {
    const ox = obstacle.x - camera.x
    const oz = obstacle.z - camera.z
    const t = (ox * dx + oz * dz) / (length * length)
    if (t <= 0.05 || t >= 0.95) continue
    const closestX = camera.x + dx * t
    const closestZ = camera.z + dz * t
    if (Math.hypot(obstacle.x - closestX, obstacle.z - closestZ) <= obstacle.radius) return true
  }
  return false
}

export function coursePinVisible(
  camera: PinPoint,
  disc: PinPoint,
  obstacles: Array<{ x: number; z: number; radius: number }>,
): boolean {
  return coursePinInRange(camera, disc) && !coursePinBlocked(camera, disc, obstacles)
}
