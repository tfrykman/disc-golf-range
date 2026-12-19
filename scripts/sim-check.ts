import { DISCS } from '../src/discs.ts'
import { simulateFlight, type Release, type Wind } from '../src/physics.ts'

const calm: Wind = { speedMph: 0, fromDeg: 0 }

function shot(partial: Partial<Release> & { speedMph: number }): Release {
  return {
    hyzerDeg: 0,
    noseDeg: 0,
    spinRpm: 980,
    aimDeg: 0,
    grip: 'neutral',
    launchHeightFt: 4.2,
    ...partial,
  }
}

function summarize(name: string, discId: string, release: Release, wind: Wind = calm) {
  const disc = DISCS.find((item) => item.id === discId)!
  const result = simulateFlight(disc, release, wind)
  const line = [
    name.padEnd(22),
    disc.mold.padEnd(12),
    `carry ${result.carryFt.toFixed(0).padStart(4)}`,
    `total ${result.totalFt.toFixed(0).padStart(4)}`,
    `apex ${result.apexFt.toFixed(1).padStart(5)}`,
    `off ${result.offlineFt.toFixed(0).padStart(4)}`,
    `t ${result.flightTime.toFixed(2)}`,
    result.shape,
    `skips ${result.skipCount}`,
  ].join('  ')
  console.log(line)
  return result
}

const aviator = summarize('putter flat', 'aviator', shot({ speedMph: 48 }))
const hyzer = summarize('putter hyzer', 'aviator', shot({ speedMph: 48, hyzerDeg: 18 }))
const anhyzer = summarize('putter anhyzer', 'aviator', shot({ speedMph: 48, hyzerDeg: -18 }))
const noseUp = summarize('putter nose up', 'aviator', shot({ speedMph: 48, noseDeg: 12 }))
const noseDown = summarize('putter nose down', 'aviator', shot({ speedMph: 48, noseDeg: -8 }))
const buzzz = summarize('mid flat', 'bzzzz', shot({ speedMph: 54, spinRpm: 1050 }))
const cheetah = summarize('fairway flippy', 'cheetah-cat', shot({ speedMph: 56, spinRpm: 1000 }))
const fireduck = summarize('fireduck flat', 'fireduck', shot({ speedMph: 58, spinRpm: 1100 }))
const nukeSlow = summarize('nuke slow', 'nuke-em', shot({ speedMph: 48, spinRpm: 900 }))
const nukeFast = summarize('nuke fast tight', 'nuke-em', shot({ speedMph: 66, spinRpm: 1300, grip: 'tight' }))
const mamba = summarize('mamba flip', 'mamba-lite', shot({ speedMph: 58, hyzerDeg: 16, spinRpm: 1000 }))
const head = summarize('headwind mid', 'bzzzz', shot({ speedMph: 54 }), { speedMph: 12, fromDeg: 0 })
const tail = summarize('tailwind mid', 'bzzzz', shot({ speedMph: 54 }), { speedMph: 12, fromDeg: 180 })
const rtl = summarize('R-L hyzer', 'aviator', shot({ speedMph: 48, hyzerDeg: 16 }), { speedMph: 12, fromDeg: 90 })
const ltr = summarize('L-R hyzer', 'aviator', shot({ speedMph: 48, hyzerDeg: 16 }), { speedMph: 12, fromDeg: 270 })

const problems: string[] = []
if (!(aviator.carryFt > 190 && aviator.carryFt < 320)) problems.push(`aviator carry ${aviator.carryFt}`)
if (!(nukeFast.carryFt > 340 && nukeFast.carryFt < 560)) problems.push(`nuke carry ${nukeFast.carryFt}`)
if (!(buzzz.carryFt > 240 && buzzz.carryFt < 420)) problems.push(`buzzz carry ${buzzz.carryFt}`)
if (!(tail.carryFt < 520)) problems.push(`tailwind carry too long ${tail.carryFt}`)
if (!(fireduck.offlineFt < -8)) problems.push('fireduck should fade left')
if (!(nukeFast.carryFt > nukeSlow.carryFt + 40)) problems.push('nuke needs speed')
if (!(hyzer.offlineFt < aviator.offlineFt - 8)) problems.push('hyzer should finish left of flat')
if (!(anhyzer.offlineFt > aviator.offlineFt + 8)) problems.push('anhyzer should finish right of flat')
if (!(noseUp.carryFt < aviator.carryFt - 10)) problems.push('nose up should be shorter')
if (!(noseUp.apexFt > aviator.apexFt + 2)) problems.push('nose up should apex higher')
if (!(noseDown.carryFt > noseUp.carryFt)) problems.push('nose down should beat nose up')
if (!(noseDown.apexFt < aviator.apexFt)) problems.push('nose down should fly a lower line')
if (!(cheetah.offlineFt > buzzz.offlineFt)) problems.push('understable fairway should turn more right')
if (!(fireduck.offlineFt < buzzz.offlineFt)) problems.push('overstable fairway should fade left')
if (!(nukeFast.carryFt > nukeSlow.carryFt + 30)) problems.push('nuke needs speed')
if (!(mamba.shape === 'HYZER FLIP' || mamba.offlineFt > 10)) problems.push('mamba should flip or turn')
if (!(head.carryFt < buzzz.carryFt)) problems.push('headwind should shorten a mid compared with calm')
if (!(tail.carryFt > head.carryFt)) problems.push('tailwind should outcarry a headwind')
if (!(rtl.apexFt !== ltr.apexFt || rtl.offlineFt !== ltr.offlineFt)) problems.push('crosswind should change hyzer flight')

if (problems.length) {
  console.error('\nFAILED')
  for (const problem of problems) console.error(' -', problem)
  process.exit(1)
}
console.log('\nOK')
