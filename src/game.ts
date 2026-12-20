import * as THREE from 'three'
import { discById, type Disc } from './discs.ts'
import { createHud, type PlayMode } from './hud.ts'
import { gripFromTaps, simulateFlight, type FlightResult, type FlightSample, type Wind } from './physics.ts'
import { ThrowInput, type ThrowResult } from './throwInput.ts'
import { CIRCLE_BASKETS, scoreCircleLanding, scoreLanding, SHOTS_PER_ROUND, TARGETS } from './score.ts'
import { applyBasketCatch, findBasketCatch } from './catch.ts'
import { createWorld } from './world.ts'
import { hyzerLabel, setHyzerSensitivity, setNoseSensitivity } from './throwInput.ts'
import { startMaxDistanceFt } from './discs.ts'
import { tuning } from './tuning.ts'
import { snapAim, type AimSnapState } from './aimSnap.ts'
type Mode = 'tee' | 'flight' | 'linger'

export function startGame(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#range')!
  const hudRoot = document.querySelector<HTMLElement>('#hud')!
  const world = createWorld(canvas)
  const hud = createHud(hudRoot)
  const input = new ThrowInput()

  let disc: Disc = discById('aviator')
  let wind: Wind = { speedMph: 0, fromDeg: 0 }
  let aimDeg = 0
  let playMode: PlayMode = 'range'
  let mode: Mode = 'tee'
  let result: FlightResult | null = null
  let release: ThrowResult | null = null
  let flightT = 0
  let lingerT = 0
  let followT = 0
  let spin = 0
  let liveApex = 0
  let landings: Array<{ x: number; z: number }> = []
  let trail: Array<{ x: number; z: number }> = []
  let last = performance.now()
  const keys = new Set<string>()
  const swingStartX = () => hud.swingStartX()
  let score = 0
  let shotsLeft = SHOTS_PER_ROUND
  let roundOver = false
  const touches = new Map<number, { x: number; y: number }>()
  let aiming = false
  let aimLastX = 0
  let pinchStart = 0
  let pinchZoom = 1
  let gestureMode: 'aim' | 'zoom' | null = null
  let caughtLabel: string | null = null
  let puttMode = false
  let aimRaw = 0
  const aimSnap: AimSnapState = { centerDeg: null }

  hud.setDisc(disc)
  hud.setWind(wind)
  hud.setPlayMode(playMode)
  world.setDiscLook(disc)
  world.setPlayMode(playMode)
  hud.drawMap(aimDeg, [], [])
  hud.setRound(score, shotsLeft)

  const guideY = () => window.innerHeight * 0.62
  const wrapAim = (value: number) => {
    if (playMode !== 'circle') return clamp(value, -28, 28)
    let next = value
    while (next > 180) next -= 360
    while (next < -180) next += 360
    return next
  }

  const applyAim = (raw: number) => {
    aimRaw = wrapAim(raw)
    aimDeg = playMode === 'circle' ? snapAim(aimRaw, CIRCLE_BASKETS, aimSnap) : aimRaw
  }

  const resetToTee = () => {
    const lastRelease = release
    mode = 'tee'
    result = null
    release = null
    flightT = 0
    lingerT = 0
    followT = 0
    trail = []
    caughtLabel = null
    input.cancel()
    world.hidePin()
    world.clearTracer()
    world.setAim(aimDeg)
    world.placeTeeCamera()
    world.setThrowPose({ phase: 'idle', reach: 0, pull: 0, hyzerDeg: 0, noseDeg: 0, follow: 0 })
    hud.setSwingArmed(false)
    hud.setGuideVisible(true)
    if (lastRelease) hud.showTrace(lastRelease.samples, lastRelease.guideY)
    else hud.hideTrace()
    hud.setPower(0, false, 0)
    hud.setFlight({ carryFt: 0, totalFt: 0, apexFt: 0, phase: 'idle' })
    hud.showCallout(null)
    hud.drawMap(aimDeg, [], landings)
    hud.setRound(score, shotsLeft)
  }

  const startNewRound = () => {
    score = 0
    shotsLeft = SHOTS_PER_ROUND
    roundOver = false
    landings = []
    hud.showRoundOver(null)
    resetToTee()
  }

  const basketsForMode = () => (playMode === 'circle' ? CIRCLE_BASKETS : TARGETS)

  const launch = (shot: ThrowResult) => {
    hud.hideHelp()
    release = shot
    let simulated = simulateFlight(disc, {
      speedMph: shot.speedMph,
      hyzerDeg: shot.hyzerDeg,
      noseDeg: shot.noseDeg,
      spinRpm: shot.spinRpm,
      aimDeg,
      grip: shot.grip,
      launchHeightFt: 4.2,
    }, wind)
    if (playMode === 'circle' && puttMode) {
      simulated = scaleFlight(simulated, tuning.puttCap / Math.max(1, startMaxDistanceFt(disc)))
    }
    const caught = findBasketCatch(simulated.samples, basketsForMode())
    caughtLabel = caught?.label ?? null
    result = caught ? applyBasketCatch(simulated, caught) : simulated
    mode = 'flight'
    flightT = 0
    followT = 0
    liveApex = 0
    trail = []
    hud.setSwingArmed(false)
    hud.setGuideVisible(false)
    hud.hideTrace()
    hud.setPower(0, false, 0)
    const first = result.samples[0]
    world.cutToFlightCamera(first)
    world.updateDisc(first, 0)
  }

  const finishShot = () => {
    if (!result || !release) return
    mode = 'linger'
    lingerT = 0
    landings = [{ x: result.landed.x, z: result.landed.z }, ...landings].slice(0, 8)
    world.hidePin()
    let points = 0
    let target = ''
    if (playMode === 'circle') {
      const scored = scoreCircleLanding(result.landed.x, result.landed.z, caughtLabel)
      points = scored.points
      target = scored.target
      if (scored.made) {
        world.celebrateCatch(scored.target)
        hud.showCallout('IN!')
        playCatchSound()
      }
    } else {
      const scored = scoreLanding(result.landed.x, result.landed.z)
      points = scored.points
      target = scored.target
      if (caughtLabel) {
        world.celebrateCatch(caughtLabel)
        hud.showCallout('IN!')
        playCatchSound()
        points = Math.max(points, 100)
      }
    }
    score += points
    shotsLeft = Math.max(0, shotsLeft - 1)
    hud.setRound(score, shotsLeft)
    hud.setTelemetry(result, release)
    hud.setLastShot(`Last shot: ${result.carryFt.toFixed(0)} ft · ${hyzerLabel(release.hyzerDeg)} · +${points} · ${target}`)
    hud.setFlight({
      carryFt: result.carryFt,
      totalFt: result.totalFt,
      apexFt: result.apexFt,
      phase: 'total',
      result,
      release,
    })
    hud.drawMap(aimDeg, trail, landings)
  }

  const sampleAt = (time: number): FlightSample => {
    const samples = result!.samples
    if (time <= samples[0].t) return samples[0]
    for (let i = 1; i < samples.length; i += 1) {
      if (samples[i].t >= time) {
        const a = samples[i - 1]
        const b = samples[i]
        const u = (time - a.t) / Math.max(0.0001, b.t - a.t)
        return {
          t: time,
          x: a.x + (b.x - a.x) * u,
          y: a.y + (b.y - a.y) * u,
          z: a.z + (b.z - a.z) * u,
          bank: a.bank + (b.bank - a.bank) * u,
          nose: a.nose + (b.nose - a.nose) * u,
          speedMph: a.speedMph + (b.speedMph - a.speedMph) * u,
          phase: b.phase,
        }
      }
    }
    return samples[samples.length - 1]
  }

  const selectDisc = (id: string) => {
    disc = discById(id)
    hud.setDisc(disc)
    world.setDiscLook(disc)
  }

  const setPlayMode = (next: PlayMode) => {
    playMode = next
    puttMode = next === 'circle'
    aimSnap.centerDeg = null
    aimRaw = 0
    aimDeg = 0
    hud.setPlayMode(playMode)
    world.setPlayMode(playMode)
    startNewRound()
  }

  hud.onDisc(selectDisc)
  hud.onReset(() => resetToTee())
  hud.onDebug((key, value) => {
    const num = Number(value)
    if (key === 'dbg-wind') wind = { ...wind, speedMph: num }
    if (key === 'dbg-wind-dir') wind = { ...wind, fromDeg: num }
    if (key === 'dbg-hyzer') setHyzerSensitivity(num)
    if (key === 'dbg-nose') setNoseSensitivity(num)
    if (key === 'dbg-tap') tuning.tapWindowMs = num
    if (key === 'dbg-putter') tuning.putterCap = num
    if (key === 'dbg-mid') tuning.midCap = num
    if (key === 'dbg-fairway') tuning.fairwayCap = num
    if (key === 'dbg-distance') tuning.distanceCap = num
    if (key === 'dbg-high') tuning.highSpeedCap = num
    if (key === 'dbg-putt') tuning.puttCap = num
    if (key === 'dbg-disc') world.setDiscScale(num)
    if (key === 'dbg-zoom') {
      world.setZoom(num)
      world.placeTeeCamera()
    }
    if (key === 'dbg-disc-choice') selectDisc(value)
    if (key === 'dbg-tapping') tuning.tapping = value === 'true'
    if (key === 'dbg-overlay') tuning.debugOverlay = value === 'true'
    hud.setWind(wind)
  })
  hud.onPlayAgain(() => startNewRound())
  hud.onMode(setPlayMode)
  hud.onAim((dir) => {
    applyAim(aimRaw + dir * 3)
    world.setAim(aimDeg)
    if (mode === 'tee') world.placeTeeCamera()
  })
  hud.onWind((action) => {
    if (action === 'calm') wind = { speedMph: 0, fromDeg: 0 }
    if (action === 'random') {
      wind = { speedMph: Math.round(4 + Math.random() * 14), fromDeg: Math.round(Math.random() * 360) }
    }
    if (action === 'faster') wind = { ...wind, speedMph: Math.min(24, wind.speedMph + 2) }
    if (action === 'slower') wind = { ...wind, speedMph: Math.max(0, wind.speedMph - 2) }
    if (action === 'left') wind = { ...wind, fromDeg: (wind.fromDeg + 330) % 360 }
    if (action === 'right') wind = { ...wind, fromDeg: (wind.fromDeg + 30) % 360 }
    hud.setWind(wind)
  })

  const bagOpen = () => Boolean(hudRoot.querySelector('#bag')?.classList.contains('open'))
  const helpOpen = () => Boolean(hudRoot.querySelector('#help'))
  const uiBlocksSwing = (target: EventTarget | null) => {
    if (bagOpen() || helpOpen()) return true
    const el = target instanceof Element ? target : null
    if (!el) return false
    return Boolean(el.closest('button, .card, .bag, .help, .wind-controls, .thumb-bar, .bag-panel, .bag-item, .minimap-wrap, .debug-panel'))
  }

  const startSwing = (y: number, pointerId: number, source: 'mouse' | 'touch') => {
    input.begin(swingStartX(), y, guideY(), pointerId, performance.now(), source, hud.swingTrackWidth())
    hud.hideTrace()
    hud.setGuideVisible(true)
    hud.setSwingArmed(true)
    hud.setSwingFill(0)
    hud.setPower(0, false, 0)
  }

  const syncSwingUi = (x: number, y: number) => {
    hud.setSwingFill(input.barFillPx(hud.swingTrackWidth()))
    hud.setReticle(x, y, true)
    hud.setPower(input.reach, input.phase === 'pull', input.taps)
  }

  const finishSwing = () => {
    const shot = input.release(disc, performance.now(), window.innerWidth)
    if (shot && tuning.tapping && shot.taps > 0) shot.grip = gripFromTaps(shot.taps)
    hud.setSwingArmed(false)
    if (shot) launch(shot)
    else {
      hud.setGuideVisible(mode === 'tee')
      hud.setPower(0, false, 0)
    }
  }

  const cancelSwing = () => {
    input.cancel()
    hud.setSwingArmed(false)
    hud.setGuideVisible(mode === 'tee')
    hud.setPower(0, false, 0)
  }

  const canStartSwing = (event: PointerEvent) => {
    if (mode !== 'tee' || roundOver || input.active || aiming) return false
    if (helpOpen() || bagOpen()) return false
    if (uiBlocksSwing(event.target)) return false
    return true
  }

  const beginAim = () => {
    if (input.active) cancelSwing()
    aiming = true
    const xs = [...touches.values()].map((point) => point.x)
    aimLastX = xs.reduce((sum, x) => sum + x, 0) / Math.max(1, xs.length)
    const points = [...touches.values()]
    pinchStart = points.length >= 2 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0
    pinchZoom = tuning.zoom
    gestureMode = null
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (touches.size >= 2) {
        beginAim()
        return
      }
    }
    if (tuning.tapping && input.active && input.phase === 'pull') {
      input.addGripTap()
      return
    }
    if (!canStartSwing(event)) return
    const source = event.pointerType === 'mouse' ? 'mouse' : 'touch'
    startSwing(event.clientY, source === 'mouse' ? -1 : event.pointerId, source)
    if (source === 'touch') canvas.setPointerCapture(event.pointerId)
    syncSwingUi(event.clientX, event.clientY)
  })

  const trackPointer = (event: PointerEvent) => {
    if (mode !== 'tee' || roundOver) return
    if (event.pointerType === 'touch' && touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    if (aiming && touches.size >= 2) {
      const points = [...touches.values()]
      const mid = points.reduce((sum, point) => sum + point.x, 0) / points.length
      const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
      if (gestureMode === null && pinchStart > 0) {
        const pinchDelta = Math.abs(dist - pinchStart)
        const aimDelta = Math.abs(mid - aimLastX)
        if (pinchDelta > 12 && pinchDelta > aimDelta) gestureMode = 'zoom'
        else if (aimDelta > 8) gestureMode = 'aim'
      }
      if (gestureMode === 'zoom' && pinchStart > 0) {
        // Pinch together zooms out; spread zooms in. Current view is the closest zoom.
        const next = pinchZoom * (pinchStart / Math.max(24, dist))
        tuning.zoom = Math.max(1, Math.min(3, next))
        world.setZoom(tuning.zoom)
        world.placeTeeCamera()
      } else {
        const dx = mid - aimLastX
        aimLastX = mid
        applyAim(aimRaw + dx * 0.08)
        world.setAim(aimDeg)
        world.placeTeeCamera()
      }
      return
    }
    if (!input.active) return
    if (event.pointerType !== 'mouse' && event.pointerId !== input.pointer) return
    if (event.pointerType === 'mouse' && input.source !== 'mouse') return
    input.move(event.clientX, event.clientY, performance.now(), window.innerWidth)
    syncSwingUi(event.clientX, event.clientY)
    if (input.crossedReleaseLine()) finishSwing()
  }

  window.addEventListener('pointermove', trackPointer)

  const endPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') touches.delete(event.pointerId)
    if (aiming) {
      if (touches.size < 2) {
        aiming = false
        gestureMode = null
      }
      return
    }
    if (!input.active) return
    if (event.pointerType !== 'mouse' && event.pointerId !== input.pointer) return
    finishSwing()
  }
  canvas.addEventListener('pointerup', endPointer)
  canvas.addEventListener('pointercancel', endPointer)
  window.addEventListener('pointerup', endPointer)
  window.addEventListener('pointercancel', endPointer)

  window.addEventListener('keydown', (event) => {
    if (event.repeat && event.code !== 'KeyA' && event.code !== 'KeyD') return
    keys.add(event.code)
    if (event.code === 'Space') {
      event.preventDefault()
      if (roundOver) startNewRound()
      else if (mode !== 'tee') resetToTee()
    }
    if (event.code === 'KeyR') {
      if (roundOver) startNewRound()
      else resetToTee()
    }
    if (event.code === 'KeyQ') {
      applyAim(aimRaw - 3)
      world.setAim(aimDeg)
      if (mode === 'tee') world.placeTeeCamera()
    }
    if (event.code === 'KeyE') {
      applyAim(aimRaw + 3)
      world.setAim(aimDeg)
      if (mode === 'tee') world.placeTeeCamera()
    }
    if (event.code === 'KeyC') {
      wind = { speedMph: 0, fromDeg: 0 }
      hud.setWind(wind)
    }
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))

  window.addEventListener('resize', () => {
    world.resize()
    if (input.active) hud.setSwingFill(input.barFillPx(hud.swingTrackWidth()))
  })

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now

    if (mode === 'tee') {
      const fine = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.35 : 1
      if (keys.has('KeyA') || keys.has('ArrowLeft')) aimRaw -= 28 * dt * fine
      if (keys.has('KeyD') || keys.has('ArrowRight')) aimRaw += 28 * dt * fine
      applyAim(aimRaw)
      world.setAim(aimDeg)
      world.placeTeeCamera()
      spin += dt * 0.6
      if (input.active) {
        world.setThrowPose({
          phase: input.phase === 'pull' ? 'pull' : 'reach',
          reach: input.reach,
          pull: input.pullProgress(),
          hyzerDeg: input.liveHyzerDeg(),
          noseDeg: input.liveNoseDeg(),
          follow: 0,
        })
      } else {
        world.setThrowPose({ phase: 'idle', reach: 0, pull: 0, hyzerDeg: 0, noseDeg: 0, follow: 0 })
      }
      hud.drawMap(aimDeg, trail, landings)
    }

    if (mode === 'flight' && result) {
      flightT += dt
      followT = Math.min(1, followT + dt * 2.4)
      world.setThrowPose({
        phase: 'follow',
        reach: 1,
        pull: 1,
        hyzerDeg: release?.hyzerDeg ?? 0,
        noseDeg: release?.noseDeg ?? 0,
        follow: followT,
      })
      const sample = sampleAt(flightT)
      spin += dt * ((release?.spinRpm ?? 900) / 60) * Math.PI * 2 * 0.15
      world.updateDisc(sample, spin)
      world.followFlight(sample, dt)
      trail.push({ x: sample.x, z: sample.z })
      if (trail.length % 2 === 0) {
        const points = result.samples
          .filter((item) => item.t <= flightT && item.phase === 'flight')
          .map((item) => new THREE.Vector3(-item.x, Math.max(0.4, item.y), item.z))
        world.setTracer(points)
      }
      const dist = Math.hypot(sample.x, sample.z)
      liveApex = Math.max(liveApex, sample.y)
      const phase = sample.phase === 'skipping' ? 'skipping' : sample.phase === 'rolling' || sample.phase === 'rest' ? 'rolling' : 'carry'
      hud.setFlight({
        carryFt: sample.phase === 'flight' ? dist : result.carryFt,
        totalFt: dist,
        apexFt: liveApex,
        phase,
      })
      hud.drawMap(aimDeg, trail, landings)
      if (flightT >= result.flightTime || sample.phase === 'rest') finishShot()
    }

    if (mode === 'linger') {
      lingerT += dt
      world.updatePin(dt)
      world.updateCatch(dt)
      if (lingerT > 2.8) {
        if (shotsLeft <= 0) {
          roundOver = true
          hud.showRoundOver(score)
          mode = 'tee'
          hud.setGuideVisible(false)
        } else resetToTee()
      }
    } else {
      world.updatePin(dt)
      world.updateCatch(dt)
    }

    if (tuning.debugOverlay) {
      hud.setDebugReadout(`zoom ${tuning.zoom.toFixed(2)}\nwind ${wind.speedMph} from ${wind.fromDeg}\nhyzer ${tuning.hyzerSensitivity.toFixed(2)} nose ${tuning.noseSensitivity.toFixed(2)}\nputt ${puttMode ? tuning.puttCap : 'off'} disc ${tuning.discScale.toFixed(2)}`)
    } else hud.setDebugReadout('')
    world.render()
    requestAnimationFrame(tick)
  }

  requestAnimationFrame(tick)

  const api = {
    throwShot: (partial: Partial<ThrowResult> = {}) => {
      const shot: ThrowResult = {
        hyzerDeg: 0,
        noseDeg: 0,
        power: 0.82,
        speedMph: 40 + disc.speed * 1.6,
        spinRpm: 980,
        grip: 'neutral',
        taps: 0,
        timing: 'Sweet Spot',
        reach: 1,
        pullDuration: 0.22,
        samples: [
          { x: 200, y: guideY(), t: 0 },
          { x: 420, y: guideY(), t: 200 },
          { x: 160, y: guideY(), t: 420 },
        ],
        guideY: guideY(),
        ...partial,
      }
      if (mode !== 'tee') resetToTee()
      launch(shot)
      return shot
    },
    setDisc: selectDisc,
    setMode: setPlayMode,
    setWind: (speedMph: number, fromDeg: number) => {
      wind = { speedMph, fromDeg }
      hud.setWind(wind)
    },
    reset: resetToTee,
    getState: () => ({ mode, playMode, disc: disc.id, wind, aimDeg, result, release, score, shotsLeft, roundOver, caughtLabel }),
  }
  ;(window as unknown as { __range: typeof api }).__range = api
}

function playCatchSound() {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return
  const ctx = new AudioCtx()
  const now = ctx.currentTime
  for (let i = 0; i < 7; i += 1) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.value = 420 + i * 70
    gain.gain.setValueAtTime(0.0001, now + i * 0.03)
    gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.03 + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.03 + 0.12)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + i * 0.03)
    osc.stop(now + i * 0.03 + 0.14)
  }
  window.setTimeout(() => ctx.close(), 600)
}

function scaleFlight(result: FlightResult, factor: number): FlightResult {
  const scale = Math.max(0.05, factor)
  const samples = result.samples.map((sample) => ({ ...sample, x: sample.x * scale, z: sample.z * scale }))
  return {
    ...result,
    samples,
    carryFt: result.carryFt * scale,
    totalFt: result.totalFt * scale,
    offlineFt: result.offlineFt * scale,
    landed: { ...result.landed, x: result.landed.x * scale, z: result.landed.z * scale },
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
