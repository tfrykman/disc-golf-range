import * as THREE from 'three'
import { discById, type Disc } from './discs.ts'
import { createHud } from './hud.ts'
import { simulateFlight, type FlightResult, type FlightSample, type Wind } from './physics.ts'
import { ThrowInput, type ThrowResult } from './throwInput.ts'
import { createWorld } from './world.ts'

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
  let mode: Mode = 'tee'
  let result: FlightResult | null = null
  let release: ThrowResult | null = null
  let flightT = 0
  let lingerT = 0
  let spin = 0
  let liveApex = 0
  let landings: Array<{ x: number; z: number }> = []
  let trail: Array<{ x: number; z: number }> = []
  let last = performance.now()
  const keys = new Set<string>()
  const swingStartX = () => hud.swingStartX()

  hud.setDisc(disc)
  hud.setWind(wind)
  world.setDiscLook(disc)
  hud.drawMap(aimDeg, [], [])

  const guideY = () => window.innerHeight * 0.62

  const resetToTee = () => {
    const lastRelease = release
    mode = 'tee'
    result = null
    release = null
    flightT = 0
    lingerT = 0
    trail = []
    input.cancel()
    world.hidePin()
    world.clearTracer()
    world.setAim(aimDeg)
    world.placeTeeCamera()
    world.disc.position.set(0.6, 0.22, 1.4)
    world.previewPose(0, 0, 0)
    hud.setSwingArmed(false)
    hud.setGuideVisible(true)
    if (lastRelease) hud.showTrace(lastRelease.samples, lastRelease.guideY)
    else hud.hideTrace()
    hud.setPower(0, false, 0)
    hud.setFlight({ carryFt: 0, totalFt: 0, apexFt: 0, phase: 'idle' })
    hud.drawMap(aimDeg, [], landings)
  }

  const launch = (shot: ThrowResult) => {
    hud.hideHelp()
    release = shot
    result = simulateFlight(disc, {
      speedMph: shot.speedMph,
      hyzerDeg: shot.hyzerDeg,
      noseDeg: shot.noseDeg,
      spinRpm: shot.spinRpm,
      aimDeg,
      grip: shot.grip,
      launchHeightFt: 4.2,
    }, wind)
    mode = 'flight'
    flightT = 0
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
    hud.setTelemetry(result, release)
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

  hud.onDisc(selectDisc)
  hud.onReset(() => resetToTee())
  hud.onAim((dir) => {
    aimDeg = clamp(aimDeg + dir * 3, -28, 28)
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
    return Boolean(el.closest('button, .card, .bag, .help, .wind-controls, .mobile-bar, .bag-panel, .bag-item'))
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

  const armFromPointer = (event: PointerEvent) => {
    if (mode !== 'tee' || input.active) return false
    if (uiBlocksSwing(event.target) && event.target !== document.querySelector('#swing-marker')) return false
    if (helpOpen() || bagOpen()) return false
    if (!hud.overSwingMarker(event.clientX, event.clientY)) return false
    const source = event.pointerType === 'mouse' ? 'mouse' : 'touch'
    startSwing(event.clientY, source === 'mouse' ? -1 : event.pointerId, source)
    if (source === 'touch') canvas.setPointerCapture(event.pointerId)
    syncSwingUi(event.clientX, event.clientY)
    return true
  }

  let aimDrag: { pointerId: number; lastX: number } | null = null

  canvas.addEventListener('pointerdown', (event) => {
    if (mode !== 'tee') return
    if (event.pointerType === 'mouse') {
      if (input.phase === 'pull' && input.source === 'mouse' && !uiBlocksSwing(event.target)) input.addGripTap()
      return
    }
    if (input.active || aimDrag) return
    if (!hud.inThrowBox(event.clientY) && !uiBlocksSwing(event.target)) {
      aimDrag = { pointerId: event.pointerId, lastX: event.clientX }
      canvas.setPointerCapture(event.pointerId)
      return
    }
    armFromPointer(event)
  })

  document.querySelector('#swing-marker')!.addEventListener('pointerdown', (event) => {
    const pointer = event as PointerEvent
    if (pointer.pointerType === 'mouse') return
    armFromPointer(pointer)
  })

  const trackPointer = (event: PointerEvent) => {
    if (mode !== 'tee') return
    if (aimDrag && event.pointerId === aimDrag.pointerId) {
      const dx = event.clientX - aimDrag.lastX
      aimDrag.lastX = event.clientX
      aimDeg = clamp(aimDeg + dx * 0.08, -28, 28)
      world.setAim(aimDeg)
      world.placeTeeCamera()
      return
    }
    if (!input.active) {
      if (event.pointerType === 'mouse') armFromPointer(event)
      return
    }
    if (event.pointerType !== 'mouse' && event.pointerId !== input.pointer) return
    if (event.pointerType === 'mouse' && input.source !== 'mouse') return
    input.move(event.clientX, event.clientY, performance.now(), window.innerWidth)
    syncSwingUi(event.clientX, event.clientY)
    if (input.crossedReleaseLine()) finishSwing()
    else if (input.shouldAbortMouse()) cancelSwing()
  }

  window.addEventListener('pointermove', trackPointer)

  const endPointer = (event: PointerEvent) => {
    if (aimDrag && event.pointerId === aimDrag.pointerId) {
      aimDrag = null
      return
    }
    if (event.pointerType === 'mouse') return
    if (!input.active || event.pointerId !== input.pointer) return
    if (input.crossedReleaseLine()) finishSwing()
    else cancelSwing()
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
      if (input.phase === 'pull') input.addGripTap()
      else if (mode !== 'tee') resetToTee()
    }
    if (event.code === 'KeyR') resetToTee()
    if (event.code === 'KeyQ') {
      aimDeg = clamp(aimDeg - 3, -28, 28)
      world.setAim(aimDeg)
      if (mode === 'tee') world.placeTeeCamera()
    }
    if (event.code === 'KeyE') {
      aimDeg = clamp(aimDeg + 3, -28, 28)
      world.setAim(aimDeg)
      if (mode === 'tee') world.placeTeeCamera()
    }
    if (event.code === 'KeyC') {
      wind = { speedMph: 0, fromDeg: 0 }
      hud.setWind(wind)
    }
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))

  // Extra taps during the pull-through tighten the grip. Touch can use a second finger.
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return
    if (input.phase === 'pull' && event.pointerId !== input.pointer) input.addGripTap()
  })

  window.addEventListener('resize', () => {
    world.resize()
    if (input.active) hud.setSwingFill(input.barFillPx(hud.swingTrackWidth()))
  })

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now

    if (mode === 'tee') {
      const fine = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.35 : 1
      if (keys.has('KeyA') || keys.has('ArrowLeft')) aimDeg -= 28 * dt * fine
      if (keys.has('KeyD') || keys.has('ArrowRight')) aimDeg += 28 * dt * fine
      aimDeg = clamp(aimDeg, -28, 28)
      world.setAim(aimDeg)
      world.placeTeeCamera()
      spin += dt * 0.6
      if (input.active) world.previewPose(input.liveHyzerDeg(), input.liveNoseDeg(), spin)
      else world.previewPose(0, 0, spin)
      hud.drawMap(aimDeg, trail, landings)
    }

    if (mode === 'flight' && result) {
      flightT += dt
      const sample = sampleAt(flightT)
      spin += dt * ((release?.spinRpm ?? 900) / 60) * Math.PI * 2 * 0.15
      world.updateDisc(sample, spin)
      world.followFlight(sample, dt)
      trail.push({ x: sample.x, z: sample.z })
      if (trail.length % 2 === 0) {
        const points = result.samples
          .filter((item) => item.t <= flightT && item.phase === 'flight')
          .map((item) => new THREE.Vector3(item.x, Math.max(0.4, item.y), item.z))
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
      if (lingerT > 2.8) resetToTee()
    } else {
      world.updatePin(dt)
    }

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
    setWind: (speedMph: number, fromDeg: number) => {
      wind = { speedMph, fromDeg }
      hud.setWind(wind)
    },
    reset: resetToTee,
    getState: () => ({ mode, disc: disc.id, wind, aimDeg, result, release }),
  }
  ;(window as unknown as { __range: typeof api }).__range = api
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
