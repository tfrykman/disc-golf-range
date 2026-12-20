import * as THREE from 'three'
import { DISCS, discById } from '../src/discs.ts'
import { simulateFlight, type Release, type Wind } from '../src/physics.ts'
import { CIRCLE_BASKETS, scoreLanding, SHOTS_PER_ROUND, TARGETS } from '../src/score.ts'
import { startMaxDistanceFt, approxDistanceLabel } from '../src/discs.ts'
import { applyBasketCatch, findBasketCatch } from '../src/catch.ts'
import { coursePinVisible, COURSE_PIN_SCALE } from '../src/pin.ts'
import { ThrowInput, gripFromSwingSpeed, hyzerFromHeight, hyzerLabel, noseFromHeight, noseLabel, NOSE_SENSITIVITY, releaseDirectionError, SWING_FAST_EXTREME, SWING_SLOW_EXTREME, SWING_SWEET } from '../src/throwInput.ts'
import { spinForGrip } from '../src/physics.ts'
import { applyDiscOrientation, TEE_DISC_HEIGHT, TRACER_OPACITY, TRACER_RADIUS, viewX } from '../src/world.ts'
import { readFileSync } from 'node:fs'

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

const modestHyzer = hyzerFromHeight(guideY - 24, guideY)
const hyzerAbove = hyzerFromHeight(guideY - 80, guideY)
const anhyzerBelow = hyzerFromHeight(guideY + 80, guideY)
check(Math.abs(modestHyzer - 24 * 1.44) < 0.01, `sensitivity should be 3x the previous 0.48, got ${modestHyzer}`)
check(modestHyzer > 30, `tripled sensitivity should make 24px a strong hyzer, got ${modestHyzer}`)
check(hyzerFromHeight(guideY, guideY) === 0, 'on-line reach should stay flat')
const startY = 220
check(hyzerFromHeight(startY - 24, startY) > 30, 'hyzer should be relative to the swing start height')
check(hyzerFromHeight(startY + 24, startY) < -30, 'anhyzer should be relative to the swing start height')
check(noseFromHeight(startY - 10, startY) > 5, 'nose up should be relative to the swing start height')
check(noseFromHeight(startY + 10, startY) < -5, 'nose down should be relative to the swing start height')
const noseUp = noseFromHeight(guideY - 80, guideY)
const noseDown = noseFromHeight(guideY + 80, guideY)
check(hyzerAbove > 8, `reach above line should be hyzer, got ${hyzerAbove}`)
check(anhyzerBelow < -8, `reach below line should be anhyzer, got ${anhyzerBelow}`)
check(NOSE_SENSITIVITY === 0.56, `nose sensitivity should be 4x 0.14, got ${NOSE_SENSITIVITY}`)
check(Math.abs(noseFromHeight(guideY - 10, guideY) - 5.6) < 0.01, '10px above the line should be 5.6 degrees nose up')
check(noseUp > 6, `release above line should be nose up, got ${noseUp}`)
check(noseDown < -4, `release below line should be nose down, got ${noseDown}`)
check(hyzerLabel(hyzerAbove).includes('Hyzer'), `hyzer label ${hyzerLabel(hyzerAbove)}`)
check(hyzerLabel(anhyzerBelow).includes('Anhyzer'), `anhyzer label ${hyzerLabel(anhyzerBelow)}`)
check(hyzerLabel(0) === 'Flat', 'flat hyzer label')
check(noseLabel(noseUp).includes('Up'), `nose up label ${noseLabel(noseUp)}`)
check(noseLabel(noseDown).includes('Down'), `nose down label ${noseLabel(noseDown)}`)
check(noseLabel(0) === 'Flat', 'flat nose label')

check(gripFromSwingSpeed(1.4) === 'loose', 'slow swing should be loose grip')
check(gripFromSwingSpeed(SWING_SWEET) === 'neutral', 'sweet-spot swing should be neutral grip')
check(gripFromSwingSpeed(3.6) === 'tight', 'fast swing should be tight grip')
check(gripFromSwingSpeed(SWING_FAST_EXTREME) === 'griplock', 'very fast swing should griplock')
check(releaseDirectionError(SWING_SWEET) === 0, 'sweet-spot swing should start on the aim line')
check(releaseDirectionError(SWING_SLOW_EXTREME) === -45, 'slowest swing should push 45 degrees left')
check(releaseDirectionError(SWING_FAST_EXTREME) === 45, 'griplock should pull 45 degrees right')
check(releaseDirectionError(1.9) < -5 && releaseDirectionError(1.9) > -45, 'a slightly slow swing should push partway left')
check(releaseDirectionError(4) > 5 && releaseDirectionError(4) < 45, 'a slightly fast swing should pull partway right')
const hyzerPose = edgeHeights(hyzerAbove, 0)
const anhyzerPose = edgeHeights(anhyzerBelow, 0)
const noseUpPose = edgeHeights(0, noseUp)
const noseDownPose = edgeHeights(0, noseDown)
check(hyzerPose.rightY < hyzerPose.leftY, 'hyzer should tilt the right edge down')
check(anhyzerPose.rightY > anhyzerPose.leftY, 'anhyzer should tilt the right edge up')
check(noseUpPose.frontY > noseUpPose.backY, 'nose up should raise the front edge')
check(noseDownPose.frontY < noseDownPose.backY, 'nose down should drop the front edge')

const bzzzz = discById('bzzzz')
check(spinForGrip(bzzzz, 0.8, 'loose') === spinForGrip(bzzzz, 0.8, 'griplock'), 'grip should not change spin')
const sweetFlight = simulateFlight(bzzzz, shot({ speedMph: 54, directionErrorDeg: 0 }), calm)
const slowFlight = simulateFlight(bzzzz, shot({ speedMph: 54, directionErrorDeg: -45 }), calm)
const fastFlight = simulateFlight(bzzzz, shot({ speedMph: 54, directionErrorDeg: 45 }), calm)
const gripFlight = simulateFlight(bzzzz, shot({ speedMph: 54, grip: 'griplock', directionErrorDeg: 0 }), calm)
const startHeading = (flight: typeof sweetFlight) => {
  const sample = flight.samples[2] ?? flight.samples[1]
  return Math.atan2(sample.x, sample.z) * 180 / Math.PI
}
check(Math.abs(startHeading(sweetFlight)) < 1, `sweet-spot flight should start on aim, got ${startHeading(sweetFlight)}`)
check(startHeading(slowFlight) < -40, `slow flight should start left, got ${startHeading(slowFlight)}`)
check(startHeading(fastFlight) > 40, `fast flight should start right, got ${startHeading(fastFlight)}`)
check(Math.abs(startHeading(gripFlight)) < 1, 'griplock label alone should not add a second direction turn')
check(Math.abs(sweetFlight.offlineFt - gripFlight.offlineFt) < 0.2, 'grip should not change the flight shape')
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
check(anhyzerFlight.offlineFt > 8, `Bzzzz anhyzer should land right of center, offline ${anhyzerFlight.offlineFt}`)
check(anhyzerFlight.offlineFt > flatFlight.offlineFt + 6, 'Bzzzz anhyzer should finish farther right than a flat throw')
check(noseUpFlight.apexFt > flatFlight.apexFt + 2, 'nose up should apex higher')
check(noseUpFlight.carryFt < flatFlight.carryFt, 'nose up should be a shorter stallier flight')
check(noseDownFlight.apexFt < flatFlight.apexFt - 2, 'nose down should fly a lower line')
check(noseDownFlight.carryFt > noseUpFlight.carryFt, 'nose down should carry farther than nose up')

const flipSamples = flipFlight.samples.filter((sample) => sample.phase === 'flight')
const minBank = flipSamples.reduce((min, sample) => Math.min(min, sample.bank), 16)
check(flipFlight.shape === 'HYZER FLIP' || minBank < 4, `understable hyzer should flip toward flat, shape ${flipFlight.shape}, minBank ${minBank}`)
check(flipFlight.offlineFt > hyzerFlight.offlineFt, 'flipped understable disc should finish righter than a Bzzzz hyzer')

const swing = new ThrowInput()
const left = 120
const right = 920
const offsetSwing = new ThrowInput()
offsetSwing.begin(left, startY, guideY, 1, 0, 'mouse', right - left)
offsetSwing.move(right, startY - 24, 180, 1280)
offsetSwing.move(left + 4, startY + 10, 360, 1280)
const offsetShot = offsetSwing.release(bzzzz, 360, 1280)
check(Boolean(offsetShot && offsetShot.hyzerDeg > 30), 'backswing above the start height should be hyzer even away from the guide line')
check(Boolean(offsetShot && offsetShot.noseDeg < -5), 'finish below the start height should be nose down')
swing.begin(left, guideY, guideY, 1, 0, 'mouse', right - left)
swing.move(right, guideY - 24, 180, 1280)
swing.move(left + 4, guideY - 10, 360, 1280)
check(swing.crossedReleaseLine(), 'swing should release when the pull returns to the left start')
const tap = new ThrowInput()
tap.begin(left, guideY, guideY, 1, 0, 'mouse', right - left)
check(tap.release(bzzzz, 40, 1280) === null, 'a tap with no pull-back should not throw')
const shortPull = new ThrowInput()
shortPull.begin(left, guideY, guideY, 1, 0, 'mouse', right - left)
shortPull.move(left + 40, guideY, 120, 1280)
shortPull.move(left + 2, guideY, 280, 1280)
check(Boolean(shortPull.release(bzzzz, 280, 1280)), 'a short real pull-back should still throw')
const swingShot = swing.release(bzzzz, 360, 1280)
check(Boolean(swingShot && swingShot.hyzerDeg > 8), 'left-to-right reach above the line should record hyzer')
check(Boolean(swingShot && swingShot.reach > 0.8), `full bar travel should produce high power, got ${swingShot?.reach}`)
check(Boolean(swingShot && Math.abs(swingShot.power - swingShot.reach) < 0.02), 'power should come from pull-back distance, not swing timing')
const slow = new ThrowInput()
slow.begin(left, guideY, guideY, 1, 0, 'mouse', right - left)
slow.move(right, guideY, 800, 1280)
slow.move(left + 4, guideY, 2000, 1280)
const slowShot = slow.release(bzzzz, 2000, 1280)
check(Boolean(slowShot && swingShot && Math.abs(slowShot.power - swingShot.power) < 0.05), 'slow and fast swings with the same pull-back should have the same power')
check(Boolean(slowShot && swingShot && slowShot.grip !== swingShot.grip), 'swing speed should change grip')
check(Boolean(slowShot && slowShot.directionErrorDeg < -20), `a slow return should push left, got ${slowShot?.directionErrorDeg}`)
check(Boolean(swingShot && swingShot.directionErrorDeg > 20), `a fast return should pull right, got ${swingShot?.directionErrorDeg}`)
const phone = new ThrowInput()
phone.begin(40, guideY, guideY, 1, 0, 'touch', 280)
phone.move(320, guideY, 180, 390)
phone.move(44, guideY, 360, 390)
const phoneShot = phone.release(bzzzz, 360, 390)
check(Boolean(phoneShot && swingShot && Math.abs(phoneShot.swingSpeed - swingShot.swingSpeed) < 0.15), `phone and desktop swings of the same timing should match, phone ${phoneShot?.swingSpeed} desktop ${swingShot?.swingSpeed}`)
check(scoreLanding(0, 120).points === 100, 'landing on a target should score 100')
check(TARGETS.map((target) => target.z).join(',') === '120,165,210,250', 'range targets should sit at 120, 165, 210, and 250 ft')
check(TARGETS[0].z <= startMaxDistanceFt(discById('aviator')), 'the short target should be reachable with a putter')
check(TARGETS[1].z <= startMaxDistanceFt(discById('bzzzz')), 'the second target should be reachable with a midrange')
check(TARGETS[2].z <= startMaxDistanceFt(discById('eagle-ish')), 'the third target should be reachable with a fairway')
check(TARGETS[3].z <= startMaxDistanceFt(discById('jailbreak')), 'the long target should be reachable with a distance driver')
check(CIRCLE_BASKETS.length === 10, 'circle mode should have 10 baskets')
check(CIRCLE_BASKETS.every((basket, index) => basket.dist === (index + 1) * 10 && basket.angleDeg === index * 36), 'circle baskets should sit every 10 ft and 36 degrees')
check(approxDistanceLabel(discById('aviator')) === '~150 ft', 'putter picker should show ~150 ft')
check(approxDistanceLabel(discById('nuke-em')) === '~270 ft', 'high-speed picker should show ~270 ft')
const catchSample = findBasketCatch([
  { t: 0.4, x: CIRCLE_BASKETS[0].x, y: 3.4, z: CIRCLE_BASKETS[0].z, bank: 0, nose: 0, speedMph: 30, phase: 'flight' },
], CIRCLE_BASKETS)
check(Boolean(catchSample && catchSample.label === '10 ft'), 'a disc through the chains should catch')
if (catchSample) {
  const caughtFlight = applyBasketCatch(flatFlight, catchSample)
  check(caughtFlight.shape === 'IN', 'a caught disc should be marked IN')
}
check(scoreLanding(80, 20).points === 0, 'a miss should score 0')
check(SHOTS_PER_ROUND === 5, 'a round should be 5 shots')

check(TRACER_RADIUS < 0.1, `tracer should be skinny, radius ${TRACER_RADIUS}`)
check(TRACER_OPACITY === 0.5, `tracer opacity should be 50%, got ${TRACER_OPACITY}`)
check(COURSE_PIN_SCALE === 0.2, 'course pin should be 20% of the old size')
check(!coursePinVisible({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 200 }, []), 'pin stays hidden beyond 25 yards')
check(coursePinVisible({ x: 0, y: 5, z: 140 }, { x: 0, y: 0, z: 200 }, []), 'pin shows inside 25 yards with a clear view')
check(!coursePinVisible({ x: 0, y: 5, z: 140 }, { x: 0, y: 0, z: 200 }, [{ x: 0, z: 170, radius: 4 }]), 'pin hides behind a tree')

const hudSrc = readFileSync(new URL('../src/hud.ts', import.meta.url), 'utf8')
const gameSrc = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8')
const worldSrc = readFileSync(new URL('../src/world.ts', import.meta.url), 'utf8')
check(!hudSrc.includes('flight-pill'), 'carry window should be removed')
check(!gameSrc.includes('dropPin('), 'driving range should not drop the disc pin')
check(gameSrc.includes("KeyQ") && gameSrc.includes('aimRaw - 3'), 'Q should aim left')
check(gameSrc.includes("KeyE") && gameSrc.includes('aimRaw + 3'), 'E should aim right')
check(gameSrc.includes('touches.size >= 2') && gameSrc.includes('beginAim'), 'two-finger drag should aim')
check(!gameSrc.includes('aimDrag'), 'one-finger drag aiming should be removed')
check(gameSrc.includes("pointerType === 'touch'") && gameSrc.includes('startSwing'), 'one-finger touch should start the swing')
check(!worldSrc.includes('camera.scale.x = -1'), 'do not mirror the whole camera')
check(viewX(12) < 0 && viewX(-12) > 0, 'view X should put physics right on the rendered right')
check(anhyzerFlight.landed.x > 8, 'anhyzer physics landing x should be right of center')
check(hyzerFlight.landed.x < -8, 'hyzer physics landing x should be left of center')
check(TEE_DISC_HEIGHT >= 4, 'tee disc should start about 4 ft up')
const tiltDrop = Math.sin((36 * Math.PI) / 180) * 0.52 * 1.89
check(TEE_DISC_HEIGHT - tiltDrop > 0.4, `max hyzer tilt should stay above the ground, clearance ${TEE_DISC_HEIGHT - tiltDrop}`)
check(gameSrc.includes('data-aim') || hudSrc.includes('data-aim="-1"'), 'aim buttons should exist')
check(hudSrc.includes('Aim L') && hudSrc.includes('data-aim="-1"'), 'left aim button exists')
check(hudSrc.includes('data-mode="circle"') && hudSrc.includes('~') === false || hudSrc.includes('approxDistanceLabel'), 'disc picker should show approximate distance')
check(hudSrc.includes('data-mode="range"') && hudSrc.includes('Circle'), 'mode toggle should include Range and Circle')
check(gameSrc.includes('aimRaw + dir * 3'), 'aim handler uses button direction')

if (problems.length) {
  console.error('\nFAILED')
  for (const problem of problems) console.error(' -', problem)
  process.exit(1)
}
console.log('\nOK')
