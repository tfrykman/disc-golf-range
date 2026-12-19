import * as THREE from 'three'
import { DISCS, discById } from '../src/discs.ts'
import { gripFromTaps, simulateFlight, type Release, type Wind } from '../src/physics.ts'
import { hyzerFromHeight, hyzerLabel, noseFromHeight, noseLabel } from '../src/throwInput.ts'
import { applyDiscOrientation } from '../src/world.ts'

const calm: Wind = { speedMph: 0, fromDeg: 0 }
const guideY = 500
const problems: string[] = []

function check(ok: boolean, message: string) {
  if (!ok) problems.push(message)
}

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

function edgeHeights(bank: number, nose: number) {
  const disc = new THREE.Object3D()
  applyDiscOrientation(disc, bank, nose, 0, 0)
  const right = new THREE.Vector3(0.52, 0, 0).applyQuaternion(disc.quaternion)
  const left = new THREE.Vector3(-0.52, 0, 0).applyQuaternion(disc.quaternion)
  const front = new THREE.Vector3(0, 0, 0.52).applyQuaternion(disc.quaternion)
  const back = new THREE.Vector3(0, 0, -0.52).applyQuaternion(disc.quaternion)
  return { rightY: right.y, leftY: left.y, frontY: front.y, backY: back.y }
}

const brands = new Set(DISCS.map((disc) => disc.brand))
check(brands.has('Innovate') && !brands.has('Innowa'), 'Innowa should be renamed Innovate')
check(brands.has('Discshaft') && !brands.has('Discrapt'), 'Discrapt should be renamed Discshaft')
check(brands.has('Dramatic Discs') && !brands.has('Dynamite Discs'), 'Dynamite Discs should be renamed Dramatic Discs')

const hyzerAbove = hyzerFromHeight(guideY - 120, guideY)
const anhyzerBelow = hyzerFromHeight(guideY + 120, guideY)
const noseUp = noseFromHeight(guideY - 80, guideY)
const noseDown = noseFromHeight(guideY + 80, guideY)
check(hyzerAbove > 8, `reach above line should be hyzer, got ${hyzerAbove}`)
check(anhyzerBelow < -8, `reach below line should be anhyzer, got ${anhyzerBelow}`)
check(noseUp > 6, `release above line should be nose up, got ${noseUp}`)
check(noseDown < -4, `release below line should be nose down, got ${noseDown}`)
check(hyzerLabel(hyzerAbove).includes('Hyzer'), `hyzer label ${hyzerLabel(hyzerAbove)}`)
check(hyzerLabel(anhyzerBelow).includes('Anhyzer'), `anhyzer label ${hyzerLabel(anhyzerBelow)}`)
check(hyzerLabel(0) === 'Flat', 'flat hyzer label')
check(noseLabel(noseUp).includes('Up'), `nose up label ${noseLabel(noseUp)}`)
check(noseLabel(noseDown).includes('Down'), `nose down label ${noseLabel(noseDown)}`)
check(noseLabel(0) === 'Flat', 'flat nose label')

check(gripFromTaps(0) === 'neutral', '0 clicks should be neutral')
check(gripFromTaps(2) === 'loose', '2 clicks should be loose')
check(gripFromTaps(8) === 'tight', '8 clicks should be tight')
check(gripFromTaps(12) === 'griplock', 'excessive clicks should griplock')

const hyzerPose = edgeHeights(hyzerAbove, 0)
const anhyzerPose = edgeHeights(anhyzerBelow, 0)
const noseUpPose = edgeHeights(0, noseUp)
const noseDownPose = edgeHeights(0, noseDown)
check(hyzerPose.rightY < hyzerPose.leftY, 'hyzer should tilt the right edge down')
check(anhyzerPose.rightY > anhyzerPose.leftY, 'anhyzer should tilt the right edge up')
check(noseUpPose.frontY > noseUpPose.backY, 'nose up should raise the front edge')
check(noseDownPose.frontY < noseDownPose.backY, 'nose down should drop the front edge')

const bzzzz = discById('bzzzz')
const speed = 40 + bzzzz.speed * 1.6
const hyzerFlight = simulateFlight(bzzzz, shot({ speedMph: speed, hyzerDeg: hyzerAbove }), calm)
const anhyzerFlight = simulateFlight(bzzzz, shot({ speedMph: speed, hyzerDeg: anhyzerBelow }), calm)
const flatFlight = simulateFlight(bzzzz, shot({ speedMph: speed }), calm)
const noseUpFlight = simulateFlight(bzzzz, shot({ speedMph: speed, noseDeg: noseUp }), calm)
const noseDownFlight = simulateFlight(bzzzz, shot({ speedMph: speed, noseDeg: noseDown }), calm)
const flipDisc = discById('cheetah-cat')
const flipFlight = simulateFlight(flipDisc, shot({
  speedMph: 40 + flipDisc.speed * 1.6,
  hyzerDeg: 16,
  spinRpm: 1000,
}), calm)

console.log('Bzzzz hyzer', hyzerLabel(hyzerAbove), 'off', hyzerFlight.offlineFt.toFixed(1), hyzerFlight.shape)
console.log('Bzzzz anhyzer', hyzerLabel(anhyzerBelow), 'off', anhyzerFlight.offlineFt.toFixed(1), anhyzerFlight.shape)
console.log('Bzzzz nose up', noseLabel(noseUp), 'apex', noseUpFlight.apexFt.toFixed(1), 'carry', noseUpFlight.carryFt.toFixed(0))
console.log('Bzzzz nose down', noseLabel(noseDown), 'apex', noseDownFlight.apexFt.toFixed(1), 'carry', noseDownFlight.carryFt.toFixed(0))
console.log('Cheetah-Cat hyzer flip', flipFlight.shape, 'off', flipFlight.offlineFt.toFixed(1), 'minBank later')

check(hyzerFlight.offlineFt < -8, `Bzzzz hyzer should land left of center, offline ${hyzerFlight.offlineFt}`)
check(anhyzerFlight.offlineFt > 12, `Bzzzz anhyzer should land right of center, offline ${anhyzerFlight.offlineFt}`)
check(anhyzerFlight.offlineFt > flatFlight.offlineFt + 8, 'Bzzzz anhyzer should finish farther right than a flat throw')
check(noseUpFlight.apexFt > flatFlight.apexFt + 2, 'nose up should apex higher')
check(noseUpFlight.carryFt < flatFlight.carryFt - 10, 'nose up should be a shorter stallier flight')
check(noseDownFlight.apexFt < flatFlight.apexFt - 2, 'nose down should fly a lower line')
check(noseDownFlight.carryFt > noseUpFlight.carryFt, 'nose down should carry farther than nose up')

const flipSamples = flipFlight.samples.filter((sample) => sample.phase === 'flight')
const minBank = flipSamples.reduce((min, sample) => Math.min(min, sample.bank), 16)
check(flipFlight.shape === 'HYZER FLIP' || minBank < 4, `understable hyzer should flip toward flat, shape ${flipFlight.shape}, minBank ${minBank}`)
check(flipFlight.offlineFt > hyzerFlight.offlineFt, 'flipped understable disc should finish righter than a Bzzzz hyzer')

if (problems.length) {
  console.error('\nFAILED')
  for (const problem of problems) console.error(' -', problem)
  process.exit(1)
}
console.log('\nOK')
