import { tuning } from './tuning.ts'

export type DiscClass = 'Putter' | 'Midrange' | 'Fairway' | 'Distance'

export type Disc = {
  id: string
  brand: string
  mold: string
  class: DiscClass
  speed: number
  glide: number
  turn: number
  fade: number
  weight: number
  color: string
  rim: string
  blurb: string
  starter?: boolean
}

export const DISCS: Disc[] = [
  {
    id: 'aviator',
    brand: 'Innovate',
    mold: 'Aviator',
    class: 'Putter',
    speed: 2,
    glide: 3,
    turn: 0,
    fade: 1,
    weight: 174,
    color: '#f4f1e6',
    rim: '#d9d2c0',
    blurb: 'Starter putter. Straight, calm, and happy on a neutral grip.',
    starter: true,
  },
  {
    id: 'jury',
    brand: 'Dramatic Discs',
    mold: 'Jury',
    class: 'Putter',
    speed: 2,
    glide: 4,
    turn: 0,
    fade: 1,
    weight: 175,
    color: '#f0c14a',
    rim: '#c4922a',
    blurb: 'Glidier putter for touchy hyzer lines and soft landings.',
  },
  {
    id: 'bzzzz',
    brand: 'Discshaft',
    mold: 'Bzzzz',
    class: 'Midrange',
    speed: 5,
    glide: 4,
    turn: -1,
    fade: 1,
    weight: 177,
    color: '#e85d4c',
    rim: '#b33d32',
    blurb: 'Workhorse mid. A little turn, a little fade, lots of fairways.',
    starter: true,
  },
  {
    id: 'grouper',
    brand: 'Innovate',
    mold: 'Grouper',
    class: 'Midrange',
    speed: 4,
    glide: 4,
    turn: 0,
    fade: 2,
    weight: 172,
    color: '#3d8f6e',
    rim: '#2a6650',
    blurb: 'Neutral mid with a reliable left finish.',
  },
  {
    id: 'drone-ish',
    brand: 'Discshaft',
    mold: 'Drone-ish',
    class: 'Midrange',
    speed: 5,
    glide: 3,
    turn: 0,
    fade: 4,
    weight: 176,
    color: '#5b4b8a',
    rim: '#3d3260',
    blurb: 'Overstable mid. Fights wind and dumps left if you ease off.',
  },
  {
    id: 'cheetah-cat',
    brand: 'Innovate',
    mold: 'Cheetah-Cat',
    class: 'Fairway',
    speed: 6,
    glide: 5,
    turn: -2,
    fade: 1,
    weight: 165,
    color: '#f08a2a',
    rim: '#c46818',
    blurb: 'Starter fairway. Understable, light, and easy distance.',
    starter: true,
  },
  {
    id: 'eagle-ish',
    brand: 'Innovate',
    mold: 'Eagle-ish',
    class: 'Fairway',
    speed: 7,
    glide: 5,
    turn: 0,
    fade: 2,
    weight: 173,
    color: '#2f6fbf',
    rim: '#1e4d88',
    blurb: 'Straight fairway that finishes with a modest fade.',
  },
  {
    id: 'fireduck',
    brand: 'Innovate',
    mold: 'Fireduck',
    class: 'Fairway',
    speed: 9,
    glide: 3,
    turn: 0,
    fade: 4,
    weight: 175,
    color: '#d23b2f',
    rim: '#8e241c',
    blurb: 'Meat-hook fairway. Low glide, hard fade, big skip potential.',
  },
  {
    id: 'jailbreak',
    brand: 'Dramatic Discs',
    mold: 'Jailbreak',
    class: 'Distance',
    speed: 9,
    glide: 5,
    turn: -1,
    fade: 2,
    weight: 168,
    color: '#7dce6a',
    rim: '#4e9a42',
    blurb: 'Control distance driver. Friendly turn with a dependable fade.',
  },
  {
    id: 'mamba-lite',
    brand: 'Innovate',
    mold: 'Mamba-Lite',
    class: 'Distance',
    speed: 11,
    glide: 6,
    turn: -5,
    fade: 1,
    weight: 154,
    color: '#ef6aa8',
    rim: '#c44582',
    blurb: 'Very understable and light. Rollers, tailwinds, and easy flips.',
  },
  {
    id: 'ruiner',
    brand: 'Innovate',
    mold: 'Ruiner',
    class: 'Distance',
    speed: 12,
    glide: 5,
    turn: -1,
    fade: 3,
    weight: 175,
    color: '#1f1c18',
    rim: '#3a342c',
    blurb: 'Fast distance driver. Wants arm speed and a tighter grip.',
  },
  {
    id: 'nuke-em',
    brand: 'Discshaft',
    mold: 'Nuke-Em',
    class: 'Distance',
    speed: 13,
    glide: 5,
    turn: -1,
    fade: 3,
    weight: 173,
    color: '#f2f2f0',
    rim: '#c8c8c4',
    blurb: 'Max-speed bomber. Neutral spin flies short and overstable.',
  },
]

export function discById(id: string): Disc {
  return DISCS.find((disc) => disc.id === id) ?? DISCS[0]
}

/** Eventual maxima, reachable later through buffs and levels. */
export const EVENTUAL_MAX_FT = {
  putter: 250,
  midrange: 300,
  fairway: 375,
  distance: 425,
  highSpeed: 450,
} as const

/** Starting maxima: 30% down, then another 15% down. */
export function startMaxDistanceFt(disc: Disc): number {
  if (disc.class === 'Putter') return tuning.putterCap
  if (disc.class === 'Midrange') return tuning.midCap
  if (disc.class === 'Fairway') return tuning.fairwayCap
  if (disc.speed >= 12) return tuning.highSpeedCap
  return tuning.distanceCap
}

export function approxDistanceLabel(disc: Disc): string {
  if (disc.class === 'Putter') return '~150 ft'
  if (disc.class === 'Midrange') return '~180 ft'
  if (disc.class === 'Fairway') return '~225 ft'
  if (disc.speed >= 12) return '~270 ft'
  return '~255 ft'
}

export function flightLabel(disc: Disc): string {
  return `${disc.speed} / ${disc.glide} / ${disc.turn} / ${disc.fade}`
}
