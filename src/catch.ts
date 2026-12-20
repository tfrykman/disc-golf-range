import type { FlightResult, FlightSample } from './physics.ts'

export type BasketSpot = { x: number; z: number; label: string }

export type BasketCatch = {
  label: string
  x: number
  z: number
  sampleIndex: number
  t: number
}

const CHAIN_RADIUS = 1.05
const CHAIN_LOW = 2.35
const CHAIN_HIGH = 4.45

export function findBasketCatch(samples: FlightSample[], baskets: BasketSpot[]): BasketCatch | null {
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i]
    if (sample.phase !== 'flight' && sample.phase !== 'skipping') continue
    if (sample.y < CHAIN_LOW || sample.y > CHAIN_HIGH) continue
    for (const basket of baskets) {
      if (Math.hypot(sample.x - basket.x, sample.z - basket.z) <= CHAIN_RADIUS) {
        return { label: basket.label, x: basket.x, z: basket.z, sampleIndex: i, t: sample.t }
      }
    }
  }
  return null
}

export function applyBasketCatch(result: FlightResult, caught: BasketCatch): FlightResult {
  const kept = result.samples.slice(0, caught.sampleIndex + 1)
  const last = kept[kept.length - 1]
  const settled: FlightSample = {
    ...last,
    x: caught.x,
    y: 2.15,
    z: caught.z,
    phase: 'rest',
  }
  kept.push(settled)
  const carry = Math.hypot(caught.x, caught.z)
  return {
    ...result,
    samples: kept,
    carryFt: carry,
    totalFt: carry,
    flightTime: caught.t + 0.18,
    shape: 'IN',
    landed: { x: caught.x, y: 2.15, z: caught.z },
    offlineFt: 0,
  }
}
