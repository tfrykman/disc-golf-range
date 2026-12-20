import { startMaxDistanceFt, type Disc } from './discs.ts'

export type Wind = {
  speedMph: number
  /** Direction the wind is coming FROM, degrees. 0 = headwind, 90 = from the right (R→L). */
  fromDeg: number
}

export type Release = {
  speedMph: number
  hyzerDeg: number
  noseDeg: number
  spinRpm: number
  aimDeg: number
  grip: GripKind
  launchHeightFt: number
  /** Degrees off the aim line at release. Negative is left, positive is right. */
  directionErrorDeg?: number
}

export type GripKind = 'loose' | 'neutral' | 'tight' | 'griplock'

export type FlightPhase = 'flight' | 'skipping' | 'rolling' | 'rest'

export type FlightSample = {
  t: number
  x: number
  y: number
  z: number
  bank: number
  nose: number
  speedMph: number
  phase: FlightPhase
}

export type FlightResult = {
  samples: FlightSample[]
  carryFt: number
  totalFt: number
  apexFt: number
  offlineFt: number
  flightTime: number
  skipCount: number
  shape: string
  landed: { x: number; y: number; z: number }
}

const MPH_TO_FPS = 1.4666667
const GRAVITY = 32.174
const DT = 1 / 120

export function windVector(wind: Wind): { x: number; y: number; z: number } {
  const rad = (wind.fromDeg * Math.PI) / 180
  const fps = wind.speedMph * MPH_TO_FPS
  // Wind FROM the right (90°) blows toward -X (right to left).
  return {
    x: -Math.sin(rad) * fps,
    y: 0,
    z: -Math.cos(rad) * fps,
  }
}

export function windLabel(wind: Wind): string {
  if (wind.speedMph < 0.4) return 'Calm'
  const from = ((wind.fromDeg % 360) + 360) % 360
  const mph = Math.round(wind.speedMph)
  if (from <= 28 || from >= 332) return `${mph} mph Headwind`
  if (from >= 152 && from <= 208) return `${mph} mph Tailwind`
  if (from > 28 && from < 152) return `${mph} mph R→L`
  return `${mph} mph L→R`
}

export function gripFromTaps(taps: number): GripKind {
  if (taps <= 0) return 'neutral'
  if (taps <= 3) return 'loose'
  if (taps <= 8) return 'tight'
  return 'griplock'
}

export function spinForGrip(disc: Disc, power: number, _grip: GripKind): number {
  // Grip no longer changes spin, so swing speed cannot reshape the flight.
  return 620 + disc.speed * 38 + power * 280
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function length(x: number, y: number, z: number): number {
  return Math.hypot(x, y, z)
}

export function classifyShape(release: Release, samples: FlightSample[], offlineFt: number): string {
  if (release.grip === 'griplock') return 'GRIPLOCK'
  if (release.noseDeg >= 9) return 'STALL'

  const flight = samples.filter((sample) => sample.phase === 'flight')
  const minBank = flight.reduce((min, sample) => Math.min(min, sample.bank), release.hyzerDeg)
  const maxBank = flight.reduce((max, sample) => Math.max(max, sample.bank), release.hyzerDeg)
  const flipped = release.hyzerDeg >= 8 && minBank <= -4
  const flexed = release.hyzerDeg <= -8 && maxBank >= 6 && offlineFt < 18
  const turnedOver = offlineFt > 28 && release.hyzerDeg < 10 && minBank < -6

  if (flipped) return 'HYZER FLIP'
  if (flexed) return 'FLEX SHOT'
  if (turnedOver) return 'TURNOVER'
  if (release.hyzerDeg >= 9) return 'HYZER'
  if (release.hyzerDeg <= -9) return 'ANHYZER'
  return 'FLAT'
}

const distanceScaleCache = new Map<string, number>()

function favorableDistance(disc: Disc, dragScale: number): number {
  const speedMph = 47 + disc.speed * 1.65
  let best = 0
  for (const wind of [{ speedMph: 0, fromDeg: 0 }, { speedMph: 12, fromDeg: 180 }, { speedMph: 16, fromDeg: 180 }]) {
    for (const nose of [-10, -4, 0, 6]) {
      for (const hyzer of [-16, 0, 12]) {
        const result = simulateFlightAtSpeed(disc, {
          speedMph,
          hyzerDeg: hyzer,
          noseDeg: nose,
          spinRpm: 1300,
          aimDeg: 0,
          grip: 'tight',
          launchHeightFt: 4.2,
        }, wind, speedMph, dragScale)
        best = Math.max(best, result.carryFt, result.totalFt)
      }
    }
  }
  return best
}

export function clearDistanceScaleCache(): void {
  distanceScaleCache.clear()
}

export function dragScaleFor(disc: Disc): number {
  const cacheKey = `${disc.id}:${startMaxDistanceFt(disc)}`
  const cached = distanceScaleCache.get(cacheKey)
  if (cached) return cached
  const cap = startMaxDistanceFt(disc)
  if (favorableDistance(disc, 1) <= cap) {
    distanceScaleCache.set(cacheKey, 1)
    return 1
  }
  let low = 1
  let high = 8
  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2
    if (favorableDistance(disc, mid) > cap) low = mid
    else high = mid
  }
  distanceScaleCache.set(cacheKey, high)
  return high
}

export function simulateFlight(disc: Disc, release: Release, wind: Wind): FlightResult {
  return simulateFlightAtSpeed(disc, release, wind, release.speedMph, dragScaleFor(disc))
}

function simulateFlightAtSpeed(disc: Disc, release: Release, wind: Wind, speedMph: number, dragScale: number): FlightResult {
  const windV = windVector(wind)
  const aim = (release.aimDeg * Math.PI) / 180
  const launch = clamp(10.4 + release.noseDeg * 0.38, 6.5, 20) * (Math.PI / 180)
  const speed0 = speedMph * MPH_TO_FPS

  let x = 0
  let y = release.launchHeightFt
  let z = 0
  let vx = Math.sin(aim) * Math.cos(launch) * speed0
  let vy = Math.sin(launch) * speed0
  let vz = Math.cos(aim) * Math.cos(launch) * speed0

  const directionError = ((release.directionErrorDeg ?? 0) * Math.PI) / 180
  if (directionError !== 0) {
    const hx = vx * Math.cos(directionError) + vz * Math.sin(directionError)
    const hz = -vx * Math.sin(directionError) + vz * Math.cos(directionError)
    vx = hx
    vz = hz
  }

  let bank = release.hyzerDeg
  const launchPitchDeg = (launch * 180) / Math.PI
  const cruiseAoa = clamp(7.5 + release.noseDeg * 0.16, 6.4, 11.2)
  let nose = launchPitchDeg + cruiseAoa
  let spin = release.spinRpm
  let phase: FlightPhase = 'flight'
  let t = 0
  let apex = y
  let carry = 0
  let skipCount = 0
  let groundedOnce = false
  const samples: FlightSample[] = []

  const lightFactor = 175 / disc.weight
  const cruiseMph = 30 + disc.speed * 2.05
  const spinIdeal = 700 + disc.speed * 42

  const record = () => {
    samples.push({
      t,
      x,
      y,
      z,
      bank,
      nose,
      speedMph: length(vx, vy, vz) / MPH_TO_FPS,
      phase,
    })
  }

  record()

  for (let step = 0; step < 120 * 18; step += 1) {
    if (phase === 'rest') break

    if (phase === 'flight' || phase === 'skipping') {
      const rx = vx - windV.x
      const ry = vy - windV.y
      const rz = vz - windV.z
      const air = Math.max(0.001, length(rx, ry, rz))
      const airMph = air / MPH_TO_FPS
      const ratio = airMph / cruiseMph

      const horiz = Math.max(0.001, Math.hypot(vx, vz))
      const pathPitch = (Math.atan2(vy, horiz) * 180) / Math.PI
      const aoa = nose - pathPitch

      const spinNorm = clamp(spin / spinIdeal, 0.45, 1.45)
      const stability = 0.62 + spinNorm * 0.38

      const high = clamp((ratio - 0.68) / 0.42, 0, 1.45)
      const low = clamp((0.96 - ratio) / 0.5, 0, 1.45)
      const hold = Math.abs(release.hyzerDeg) >= 8 ? 0.18 : 0.42
      let targetBank = release.hyzerDeg * Math.exp(-t * hold)
      targetBank += disc.turn * 10.5 * high * lightFactor
      targetBank += disc.fade * 6.4 * low
      if (release.noseDeg >= 8) targetBank += disc.fade * 2.2 * low + 3
      if (release.noseDeg <= -4) targetBank *= 0.82
      targetBank /= stability

      // Crosswind: R→L lifts hyzer and pushes anhyzer down.
      const cross = -windV.x / MPH_TO_FPS
      if (Math.abs(cross) > 0.4) {
        targetBank += -cross * Math.sign(bank || release.hyzerDeg || 1) * 0.18 * lightFactor
      }

      const response = 2.4 + (1.3 - spinNorm) * 0.8
      bank = clamp(bank + (targetBank - bank) * response * DT, -48, 48)

      const weather = (1.6 + (1.2 - spinNorm) * 0.4) * (phase === 'skipping' ? 0.25 : 1)
      nose += (pathPitch + cruiseAoa - nose) * weather * DT
      nose = clamp(nose, -12, 28)

      const noseUpRelease = release.noseDeg >= 8
      const stalled = noseUpRelease && t > 1.15
      const aoaFactor = clamp(aoa / 7.5, 0.78, 1.22)
      const groundSpeed = length(vx, vy, vz)
      const liftSpeed = groundSpeed * 0.28 + air * 0.72
      let liftAcc = (0.00455 + disc.glide * 0.0007) * liftSpeed * liftSpeed * aoaFactor
      if (stalled) liftAcc *= 0.4
      if (release.noseDeg <= -4 && !stalled) liftAcc *= 0.93
      liftAcc *= 0.9 + spinNorm * 0.1
      liftAcc = Math.min(liftAcc, GRAVITY * 1.16)

      let dragCoeff = 0.00142 + disc.speed * 0.00005 + Math.max(0, aoa - 5) * 0.00005
      if (stalled) dragCoeff += 0.0009
      if (noseUpRelease) dragCoeff += 0.0002
      if (release.noseDeg <= -4) dragCoeff *= 0.8
      if (windV.z < -6 && release.noseDeg > 6) dragCoeff += 0.00022
      const dragAcc = dragCoeff * dragScale * air * air

      const bankRad = (bank * Math.PI) / 180
      const heading = Math.atan2(vx, vz)
      // Hyzer (positive bank) tilts lift to the left for RHBH.
      // Anhyzer (negative bank) carves right; keep the lateral bite strong enough
      // that a clear anhyzer on a neutral mid unmistakably finishes right.
      const lateral = Math.sin(bankRad) * liftAcc * 0.5
      const liftX = -Math.cos(heading) * lateral
      const liftY = Math.cos(bankRad) * liftAcc
      const liftZ = Math.sin(heading) * lateral

      const inv = 1 / air
      let ax = liftX - rx * inv * dragAcc
      let ay = liftY - GRAVITY - ry * inv * dragAcc
      let az = liftZ - rz * inv * dragAcc

      // Lateral wind push, stronger on lighter discs and exposed plates.
      const plate = 0.55 + Math.abs(Math.sin(bankRad)) * 0.7
      ax += (windV.x / MPH_TO_FPS) * 0.13 * lightFactor * plate
      az += (windV.z / MPH_TO_FPS) * 0.1 * lightFactor

      // Crosswind lift: R→L holds a hyzer up and pushes an anhyzer down.
      const crossMph = -windV.x / MPH_TO_FPS
      ay += crossMph * Math.sin(bankRad) * 0.22 * lightFactor

      // Tailwind drops the disc sooner by stealing apparent airspeed; already in `air`.
      // Headwind exaggerates turn through `ratio`.

      vx += ax * DT
      vy += ay * DT
      vz += az * DT

      x += vx * DT
      y += vy * DT
      z += vz * DT
      spin *= 1 - 0.035 * DT
      apex = Math.max(apex, y)

      if (y <= 0.12 && vy < 0) {
        if (!groundedOnce) {
          carry = Math.hypot(x, z)
          groundedOnce = true
        }
        const impact = Math.atan2(-vy, Math.max(0.001, Math.hypot(vx, vz)))
        const horizSpeed = Math.hypot(vx, vz)
        const skippy =
          impact < (42 * Math.PI) / 180 &&
          horizSpeed > 15 &&
          (disc.fade >= 2 || disc.speed >= 9) &&
          Math.abs(bank) < 36

        y = 0.12
        if (skippy && skipCount < 4) {
          phase = 'skipping'
          skipCount += 1
          vy = Math.abs(vy) * (0.22 + disc.fade * 0.03)
          vx *= 0.84
          vz *= 0.86
          bank *= 0.72
        } else {
          phase = 'rolling'
          vy = 0
          vx *= 0.62
          vz *= 0.62
        }
      } else if (phase === 'skipping' && y > 0.2) {
        phase = 'flight'
      }
    } else if (phase === 'rolling') {
      const speed = Math.hypot(vx, vz)
      const friction = 28 + disc.fade * 1.6 + (disc.speed >= 9 ? 3 : 8)
      if (speed < 1.4) {
        vx = 0
        vz = 0
        phase = 'rest'
      } else {
        const decel = Math.min(speed, friction * DT)
        vx -= (vx / speed) * decel
        vz -= (vz / speed) * decel
        // Overstable discs drift left as they slide.
        const heading = Math.atan2(vx, vz)
        const slide = disc.fade * 0.35 * DT
        vx += -Math.cos(heading) * slide * speed * 0.08
        x += vx * DT
        z += vz * DT
      }
      y = 0.12
      bank *= 0.96
    }

    t += DT
    if (step % 2 === 0) record()

    if (z > 720 || Math.abs(x) > 280 || y > 220) {
      phase = 'rest'
    }
  }

  if (!groundedOnce) carry = Math.hypot(x, z)
  const total = Math.hypot(x, z)
  const aimRad = (release.aimDeg * Math.PI) / 180
  const offline = x * Math.cos(aimRad) - z * Math.sin(aimRad)
  const landed = { x, y: 0.12, z }
  const shape = classifyShape(release, samples, offline)

  record()

  return {
    samples,
    carryFt: carry,
    totalFt: total,
    apexFt: apex,
    offlineFt: offline,
    flightTime: t,
    skipCount,
    shape,
    landed,
  }
}

export function timingLabel(durationSec: number): 'Fast' | 'Sweet Spot' | 'Slow' {
  if (durationSec < 0.14) return 'Fast'
  if (durationSec > 0.58) return 'Slow'
  return 'Sweet Spot'
}

export function timingEfficiency(durationSec: number): number {
  if (durationSec < 0.14) {
    return clamp(0.64 + (durationSec / 0.14) * 0.26, 0.55, 0.9)
  }
  if (durationSec > 0.58) {
    return clamp(1 - (durationSec - 0.58) * 0.7, 0.55, 0.9)
  }
  const center = 0.3
  const dist = Math.abs(durationSec - center) / 0.28
  return clamp(1 - dist * 0.06, 0.94, 1)
}
