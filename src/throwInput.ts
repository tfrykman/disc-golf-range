import { spinForGrip, timingLabel, type GripKind } from './physics.ts'
import type { Disc } from './discs.ts'
import { tuning } from './tuning.ts'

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
  /** Pull-lengths per second, independent of screen size. */
  swingSpeed: number
  /** Degrees off aim at release. Negative is left, positive is right. */
  directionErrorDeg: number
  samples: ThrowSample[]
  guideY: number
}

type Phase = 'idle' | 'reach' | 'pull'
export type ThrowSource = 'mouse' | 'touch'

export let HYZER_SENSITIVITY = 1.44
export let NOSE_SENSITIVITY = 0.56

export function setHyzerSensitivity(value: number): void {
  HYZER_SENSITIVITY = value
  tuning.hyzerSensitivity = value
}

export function setNoseSensitivity(value: number): void {
  NOSE_SENSITIVITY = value
  tuning.noseSensitivity = value
}

export class ThrowInput {
  phase: Phase = 'idle'
  guideY = 0
  reach = 0
  taps = 0
  samples: ThrowSample[] = []
  private startX = 0
  private startY = 0
  private peakX = 0
  private peakY = 0
  private peakT = 0
  private pointerId: number | null = null
  private lastX = 0
  private lastY = 0
  source: ThrowSource | null = null
  barWidth = 0

  get active(): boolean {
    return this.phase !== 'idle'
  }

  pullProgress(): number {
    if (this.phase !== 'pull') return 0
    const span = Math.max(1, this.peakX - this.startX)
    return clamp((this.peakX - this.lastX) / span, 0, 1)
  }

  begin(x: number, y: number, guideY: number, pointerId: number, now: number, source: ThrowSource = 'touch', barWidth = 0): void {
    this.phase = 'reach'
    this.guideY = guideY
    this.barWidth = barWidth
    this.reach = 0
    this.taps = 0
    this.samples = [{ x, y, t: now }]
    this.startX = x
    this.startY = y
    this.peakX = x
    this.peakY = y
    this.peakT = now
    this.pointerId = pointerId
    this.lastX = x
    this.lastY = y
    this.source = source
  }

  move(x: number, y: number, now: number, width: number): void {
    if (this.phase === 'idle') return
    this.lastX = x
    this.lastY = y
    this.samples.push({ x, y, t: now })

    const fullReach = Math.max(160, this.barWidth || width * 0.72)
    if (this.phase === 'reach') {
      if (x >= this.peakX) {
        this.peakX = x
        this.peakY = y
        this.peakT = now
      }
      this.reach = clamp((this.peakX - this.startX) / fullReach, 0, 1.15)
      if (this.peakX - x > 4 && this.peakX - this.startX > 2) {
        this.phase = 'pull'
      }
    } else if (x > this.peakX + 6) {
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
    this.source = null
  }

  release(disc: Disc, now: number, _width: number): ThrowResult | null {
    if (this.phase === 'idle' || this.peakX - this.startX < 28) {
      this.cancel()
      return null
    }
    const pullDx = Math.max(0, this.peakX - this.lastX)
    const pullDuration = Math.max(0.05, (now - this.peakT) / 1000)
    const timing = timingLabel(pullDuration)
    const power = clamp(Math.max(this.reach, 0.12), 0.12, 1)

    const hyzerDeg = hyzerFromHeight(this.peakY, this.startY)
    const noseDeg = noseFromHeight(this.lastY, this.startY)
    const pullBack = Math.max(1, this.peakX - this.startX)
    const swingSpeed = (pullDx / pullBack) / pullDuration
    const grip = gripFromSwingSpeed(swingSpeed)
    const directionErrorDeg = releaseDirectionError(swingSpeed)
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
      swingSpeed,
      directionErrorDeg,
      samples: this.samples.slice(),
      guideY: this.guideY,
    }
    this.phase = 'idle'
    this.pointerId = null
    this.source = null
    return result
  }

  get pointer(): number | null {
    return this.pointerId
  }

  get cursor(): { x: number; y: number } {
    return { x: this.lastX, y: this.lastY }
  }

  liveHyzerDeg(): number {
    if (this.phase === 'idle') return 0
    const y = this.phase === 'reach' ? this.lastY : this.peakY
    return hyzerFromHeight(y, this.startY)
  }

  liveNoseDeg(): number {
    if (this.phase !== 'pull') return 0
    return noseFromHeight(this.lastY, this.startY)
  }

  crossedReleaseLine(): boolean {
    return this.phase !== 'idle' && this.lastX <= this.startX + 8 && this.peakX - this.startX >= 28
  }

  shouldAbortMouse(): boolean {
    return false
  }

  barFillPx(trackWidth: number): number {
    const fullReach = Math.max(160, this.barWidth || trackWidth)
    const dx = Math.max(0, this.lastX - this.startX)
    return Math.max(0, Math.min(trackWidth, (dx / fullReach) * trackWidth))
  }
}

/** Above the swing start height is hyzer; below it is anhyzer. */
export function hyzerFromHeight(y: number, startY: number): number {
  return clamp((startY - y) * HYZER_SENSITIVITY, -36, 36)
}

/** Finish above the swing start height is nose up; below it is nose down. */
export function noseFromHeight(y: number, startY: number): number {
  return clamp((startY - y) * NOSE_SENSITIVITY, -16, 18)
}

/** Sweet-spot swing, in pull-lengths per second. A full return in about 0.36s lands here. */
export const SWING_SWEET = 2.8
/** Zero-error window around the sweet spot. Narrower than the old pixel-speed bands. */
export const SWING_SWEET_BAND = 0.15
/** At or below this speed the release is a full 45° push to the left. */
export const SWING_SLOW_EXTREME = 1
/** At or above this speed the release is a full 45° griplock pull to the right. */
export const SWING_FAST_EXTREME = 5.4
export const SWING_MAX_ERROR_DEG = 45

/** Pull-through speed sets grip. Speed is pull-lengths per second, so phones and desktops match. */
export function gripFromSwingSpeed(swingSpeed: number): GripKind {
  if (swingSpeed < SWING_SWEET - SWING_SWEET_BAND) return 'loose'
  if (swingSpeed <= SWING_SWEET + SWING_SWEET_BAND) return 'neutral'
  if (swingSpeed < SWING_FAST_EXTREME) return 'tight'
  return 'griplock'
}

/** Slow swings push left, fast swings pull right, and the sweet spot stays on the aim line. */
export function releaseDirectionError(swingSpeed: number): number {
  const slowEdge = SWING_SWEET - SWING_SWEET_BAND
  const fastEdge = SWING_SWEET + SWING_SWEET_BAND
  if (swingSpeed >= slowEdge && swingSpeed <= fastEdge) return 0
  if (swingSpeed < slowEdge) {
    const t = clamp((slowEdge - swingSpeed) / (slowEdge - SWING_SLOW_EXTREME), 0, 1)
    return -SWING_MAX_ERROR_DEG * t
  }
  const t = clamp((swingSpeed - fastEdge) / (SWING_FAST_EXTREME - fastEdge), 0, 1)
  return SWING_MAX_ERROR_DEG * t
}

export function releaseErrorLabel(deg: number): string {
  if (Math.abs(deg) < 0.5) return '0°'
  const amount = Math.abs(deg).toFixed(0)
  return deg < 0 ? `${amount}° left` : `${amount}° right`
}

export function hyzerLabel(deg: number): string {
  if (Math.abs(deg) < 1.5) return 'Flat'
  const amount = Math.abs(deg).toFixed(0)
  return deg > 0 ? `${amount}° Hyzer` : `${amount}° Anhyzer`
}

export function noseLabel(deg: number): string {
  if (Math.abs(deg) < 1.5) return 'Flat'
  const amount = Math.abs(deg).toFixed(0)
  return deg > 0 ? `${amount}° Up` : `${amount}° Down`
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function powerZone(reach: number): 'green' | 'yellow' | 'red' {
  if (reach < 0.55) return 'green'
  if (reach < 0.86) return 'yellow'
  return 'red'
}
