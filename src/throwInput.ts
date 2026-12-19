import { gripFromTaps, spinForGrip, timingEfficiency, timingLabel, type GripKind } from './physics.ts'
import type { Disc } from './discs.ts'

export type ThrowSample = { x: number; y: number; t: number }

export type ThrowResult = {
  hyzerDeg: number
  noseDeg: number
  power: number
  speedMph: number
  spinRpm: number
  grip: GripKind
  taps: number
  timing: 'Fast' | 'Sweet Spot' | 'Slow'
  reach: number
  pullDuration: number
  samples: ThrowSample[]
  guideY: number
}

type Phase = 'idle' | 'reach' | 'pull'

const FULL_REACH_FRAC = 0.26

export class ThrowInput {
  phase: Phase = 'idle'
  guideY = 0
  reach = 0
  taps = 0
  samples: ThrowSample[] = []
  private startX = 0
  private peakX = 0
  private peakY = 0
  private peakT = 0
  private pointerId: number | null = null
  private lastX = 0
  private lastY = 0

  get active(): boolean {
    return this.phase !== 'idle'
  }

  begin(x: number, y: number, guideY: number, pointerId: number, now: number): void {
    this.phase = 'reach'
    this.guideY = guideY
    this.reach = 0
    this.taps = 0
    this.samples = [{ x, y, t: now }]
    this.startX = x
    this.peakX = x
    this.peakY = y
    this.peakT = now
    this.pointerId = pointerId
    this.lastX = x
    this.lastY = y
  }

  move(x: number, y: number, now: number, width: number): void {
    if (this.phase === 'idle') return
    this.lastX = x
    this.lastY = y
    this.samples.push({ x, y, t: now })

    const fullReach = Math.max(140, width * FULL_REACH_FRAC)
    if (this.phase === 'reach') {
      if (x >= this.peakX) {
        this.peakX = x
        this.peakY = y
        this.peakT = now
      }
      this.reach = clamp((this.peakX - this.startX) / fullReach, 0, 1.15)
      if (this.peakX - x > 18 && this.peakX - this.startX > 28) {
        this.phase = 'pull'
      }
    } else if (x > this.peakX + 6) {
      // A late reachback correction still counts if the player drifts right again.
      this.peakX = x
      this.peakY = y
      this.peakT = now
      this.phase = 'reach'
      this.reach = clamp((this.peakX - this.startX) / fullReach, 0, 1.15)
    }
  }

  addGripTap(): void {
    if (this.phase === 'pull') this.taps += 1
  }

  cancel(): void {
    this.phase = 'idle'
    this.pointerId = null
    this.samples = []
    this.reach = 0
    this.taps = 0
  }

  release(disc: Disc, now: number, width: number): ThrowResult | null {
    if (this.phase !== 'pull') {
      this.cancel()
      return null
    }
    const pullDx = this.peakX - this.lastX
    if (pullDx < 36 || this.reach < 0.12) {
      this.cancel()
      return null
    }

    const pullDuration = Math.max(0.05, (now - this.peakT) / 1000)
    const timing = timingLabel(pullDuration)
    const timingMul = timingEfficiency(pullDuration)
    const fullReach = Math.max(140, width * FULL_REACH_FRAC)
    const pullFill = clamp(pullDx / (fullReach * 1.15), 0.35, 1)
    const power = clamp(this.reach * timingMul * (0.55 + pullFill * 0.45), 0.18, 1)

    const hyzerDeg = clamp((this.peakY - this.guideY) * 0.16, -36, 36)
    const noseDeg = clamp((this.guideY - this.lastY) * 0.14, -16, 18)
    const grip = gripFromTaps(this.taps)
    const maxMph = 47 + disc.speed * 1.65
    const minMph = 34 + disc.speed * 0.85
    const speedMph = minMph + (maxMph - minMph) * power
    const spinRpm = spinForGrip(disc, power, grip)

    const result: ThrowResult = {
      hyzerDeg,
      noseDeg,
      power,
      speedMph,
      spinRpm,
      grip,
      taps: this.taps,
      timing,
      reach: this.reach,
      pullDuration,
      samples: this.samples.slice(),
      guideY: this.guideY,
    }
    this.phase = 'idle'
    this.pointerId = null
    return result
  }

  get pointer(): number | null {
    return this.pointerId
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function powerZone(reach: number): 'green' | 'yellow' | 'red' {
  if (reach < 0.55) return 'green'
  if (reach < 0.86) return 'yellow'
  return 'red'
}
