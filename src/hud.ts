import { DISCS, flightLabel, type Disc } from './discs.ts'
import { windLabel, type FlightResult, type Wind } from './physics.ts'
import type { ThrowResult } from './throwInput.ts'
import { hyzerLabel, noseLabel, powerZone } from './throwInput.ts'

export type HudShot = {
  carryFt: number
  totalFt: number
  apexFt: number
  phase: 'idle' | 'carry' | 'skipping' | 'rolling' | 'total'
  result?: FlightResult
  release?: ThrowResult
}

export type Hud = {
  root: HTMLElement
  setDisc: (disc: Disc) => void
  setWind: (wind: Wind) => void
  setAim: (aimDeg: number) => void
  setPower: (reach: number, pulling: boolean, taps: number) => void
  setGuideVisible: (visible: boolean) => void
  setSwingArmed: (armed: boolean) => void
  setSwingFill: (fillPx: number) => void
  setReticle: (x: number, y: number, visible: boolean) => void
  swingTrackWidth: () => number
  overSwingMarker: (x: number, y: number) => boolean
  setFlight: (shot: HudShot) => void
  setTelemetry: (result: FlightResult, release: ThrowResult) => void
  drawMap: (aimDeg: number, trail: Array<{ x: number; z: number }>, landings: Array<{ x: number; z: number }>) => void
  showTrace: (samples: Array<{ x: number; y: number }>, guideY: number) => void
  hideTrace: () => void
  openBag: (open: boolean) => void
  hideHelp: () => void
  onDisc: (fn: (id: string) => void) => void
  onWind: (fn: (action: string) => void) => void
  onAim: (fn: (dir: number) => void) => void
  onReset: (fn: () => void) => void
}

export function createHud(root: HTMLElement): Hud {
  root.innerHTML = `
    <div class="top-left">
      <button class="card disc-card" id="disc-card" type="button">
        <div class="brand" id="disc-brand"></div>
        <h1 id="disc-mold"></h1>
        <div class="disc-meta"><span class="swatch" id="disc-swatch"></span><span id="disc-class"></span><span id="disc-weight"></span></div>
        <div class="flight" id="disc-flight"></div>
      </button>
      <div class="card wind-pill"><span class="wind-arrow" id="wind-arrow">↑</span><span id="wind-label">Calm</span></div>
      <div class="wind-controls">
        <button type="button" data-wind="calm">Calm</button>
        <button type="button" data-wind="random">Random</button>
        <button type="button" data-wind="slower">−</button>
        <button type="button" data-wind="faster">+</button>
        <button type="button" data-wind="left">Dir L</button>
        <button type="button" data-wind="right">Dir R</button>
      </div>
      <div class="card minimap-wrap"><canvas id="minimap" width="102" height="210"></canvas></div>
    </div>
    <div class="card flight-pill">
      <div class="label" id="pill-label">CARRY</div>
      <div class="value" id="pill-value">0 ft</div>
      <div class="sub" id="pill-sub">Apex 0 ft</div>
    </div>
    <div class="card telemetry">
      <h2 id="shape">READY</h2>
      <div class="grid" id="stats"></div>
    </div>
    <div class="card power">
      <div class="caption"><span>REACHBACK / POWER</span><span id="power-readout">0%</span></div>
      <div class="bar"><span id="power-fill"></span></div>
    </div>
    <div class="hints">Hover the yellow marker, reach back right, then sweep left across center. Click on the pull for grip. A/D aim · Q/E discs · R reset</div>
    <div class="mobile-bar">
      <button type="button" data-aim="-1">Aim L</button>
      <button type="button" data-aim="1">Aim R</button>
      <button type="button" id="reset-btn">Reset</button>
    </div>
    <div class="card help" id="help">
      <h2>Throw the line</h2>
      <p>RHBH: hover the glowing yellow marker to arm, reach back to the right, then sweep left across center. Touch the marker and drag. The dashed guide hides once the throw starts.</p>
      <ul>
        <li>Reach back above the line for hyzer, below the line for anhyzer.</li>
        <li>Cross center above the line for nose up, below the line for nose down.</li>
        <li>Pull-through timing has a sweet spot. Click, tap, or press Space on the pull for grip and spin.</li>
      </ul>
      <button type="button" id="help-close">Step up to the tee</button>
    </div>
    <div class="bag" id="bag">
      <div class="card bag-panel">
        <h2>Disc bag</h2>
        <div class="bag-grid" id="bag-grid"></div>
      </div>
    </div>
  `

  const guide = document.querySelector<HTMLElement>('#guide')!
  const marker = document.querySelector<HTMLElement>('#swing-marker')!
  const track = document.querySelector<HTMLElement>('#reach-track')!
  const fill = document.querySelector<HTMLElement>('#reach-fill')!
  const reticle = document.querySelector<HTMLElement>('#disc-reticle')!
  const trace = document.querySelector<SVGSVGElement>('#trace')!
  const map = root.querySelector<HTMLCanvasElement>('#minimap')!
  const mapCtx = map.getContext('2d')!
  let selectedId = DISCS[0].id
  let discHandler: (id: string) => void = () => {}
  let windHandler: (action: string) => void = () => {}
  let aimHandler: (dir: number) => void = () => {}
  let resetHandler: () => void = () => {}

  const bagGrid = root.querySelector('#bag-grid')!
  bagGrid.innerHTML = DISCS.map((disc) => `
    <button class="bag-item" type="button" data-disc="${disc.id}">
      <strong>${disc.mold}</strong>
      <span>${disc.brand}</span><br />
      <span>${flightLabel(disc)} · ${disc.weight}g</span>
    </button>
  `).join('')

  root.querySelector('#disc-card')!.addEventListener('click', () => {
    root.querySelector('#bag')!.classList.add('open')
  })
  root.querySelector('#bag')!.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target.id === 'bag') root.querySelector('#bag')!.classList.remove('open')
    const item = target.closest<HTMLElement>('[data-disc]')
    if (item?.dataset.disc) {
      discHandler(item.dataset.disc)
      root.querySelector('#bag')!.classList.remove('open')
    }
  })
  root.querySelectorAll<HTMLButtonElement>('[data-wind]').forEach((button) => {
    button.addEventListener('click', () => windHandler(button.dataset.wind ?? ''))
  })
  root.querySelectorAll<HTMLButtonElement>('[data-aim]').forEach((button) => {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      aimHandler(Number(button.dataset.aim))
    })
  })
  root.querySelector('#reset-btn')!.addEventListener('click', () => resetHandler())
  root.querySelector('#help-close')!.addEventListener('click', () => {
    root.querySelector('#help')!.remove()
  })

  const setDisc = (disc: Disc) => {
    selectedId = disc.id
    root.querySelector('#disc-brand')!.textContent = disc.brand
    root.querySelector('#disc-mold')!.textContent = disc.mold
    root.querySelector('#disc-class')!.textContent = disc.class
    root.querySelector('#disc-weight')!.textContent = `${disc.weight}g`
    root.querySelector('#disc-flight')!.textContent = flightLabel(disc)
    ;(root.querySelector('#disc-swatch') as HTMLElement).style.background = disc.color
    root.querySelectorAll('.bag-item').forEach((item) => {
      item.classList.toggle('active', (item as HTMLElement).dataset.disc === selectedId)
    })
  }

  const setWind = (wind: Wind) => {
    root.querySelector('#wind-label')!.textContent = windLabel(wind)
    const arrow = root.querySelector('#wind-arrow') as HTMLElement
    // Arrow points where the wind is going, relative to the tee looking downrange.
    const going = (wind.fromDeg + 180) % 360
    arrow.style.transform = `rotate(${going}deg)`
    arrow.textContent = wind.speedMph < 0.4 ? '·' : '↑'
  }

  const setPower = (reach: number, pulling: boolean, taps: number) => {
    const pct = Math.round(Math.min(1, reach) * 100)
    const fill = root.querySelector('#power-fill') as HTMLElement
    fill.style.width = `${pct}%`
    const zone = powerZone(reach)
    fill.style.filter = zone === 'red' ? 'saturate(1.2)' : 'none'
    root.querySelector('#power-readout')!.textContent = pulling ? `PULL · grip ${taps}` : `${pct}%`
  }

  const setFlight = (shot: HudShot) => {
    const label = shot.phase === 'skipping' ? 'SKIPPING' : shot.phase === 'rolling' ? 'ROLLING' : shot.phase === 'total' ? 'TOTAL' : 'CARRY'
    const value = shot.phase === 'total' || shot.phase === 'rolling' || shot.phase === 'skipping' ? shot.totalFt : shot.carryFt
    root.querySelector('#pill-label')!.textContent = label
    root.querySelector('#pill-value')!.textContent = `${Math.round(value)} ft`
    root.querySelector('#pill-sub')!.textContent = `Apex ${shot.apexFt.toFixed(0)} ft`
  }

  const setTelemetry = (result: FlightResult, release: ThrowResult) => {
    root.querySelector('#shape')!.textContent = result.shape
    const offline = result.offlineFt
    const offlineLabel = `${Math.abs(offline).toFixed(0)} ft ${offline >= 0 ? 'R' : 'L'}`
    const rows: Array<[string, string]> = [
      ['Carry', `${result.carryFt.toFixed(0)} ft`],
      ['Total', `${result.totalFt.toFixed(0)} ft`],
      ['Apex', `${result.apexFt.toFixed(0)} ft`],
      ['Speed', `${release.speedMph.toFixed(0)} mph`],
      ['Spin', `${release.spinRpm.toFixed(0)} rpm`],
      ['Hyzer', hyzerLabel(release.hyzerDeg)],
      ['Nose', noseLabel(release.noseDeg)],
      ['Timing', release.timing],
      ['Grip', release.grip],
      ['Offline', offlineLabel],
    ]
    root.querySelector('#stats')!.innerHTML = rows.map(([k, v]) => `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')
  }

  const drawMap = (aimDeg: number, trail: Array<{ x: number; z: number }>, landings: Array<{ x: number; z: number }>) => {
    const w = map.width
    const h = map.height
    mapCtx.clearRect(0, 0, w, h)
    mapCtx.fillStyle = '#6fbf45'
    mapCtx.fillRect(0, 0, w, h)
    mapCtx.fillStyle = '#5eaa3a'
    mapCtx.fillRect(0, 0, 16, h)
    mapCtx.fillRect(w - 16, 0, 16, h)

    const toMap = (x: number, z: number) => ({
      x: w / 2 + (x / 90) * (w / 2 - 8),
      y: h - 12 - (z / 540) * (h - 24),
    })

    mapCtx.strokeStyle = 'rgba(255,255,255,0.55)'
    mapCtx.fillStyle = '#f4efe2'
    mapCtx.font = '10px sans-serif'
    for (const mark of [150, 250, 350, 450]) {
      const p = toMap(0, mark)
      mapCtx.beginPath()
      mapCtx.moveTo(10, p.y)
      mapCtx.lineTo(w - 10, p.y)
      mapCtx.stroke()
      mapCtx.fillText(String(mark), 12, p.y - 2)
    }

    const aim = (aimDeg * Math.PI) / 180
    const end = toMap(Math.sin(aim) * 80, Math.cos(aim) * 500)
    const tee = toMap(0, 0)
    mapCtx.strokeStyle = 'rgba(255,255,255,0.9)'
    mapCtx.beginPath()
    mapCtx.moveTo(tee.x, tee.y)
    mapCtx.lineTo(end.x, end.y)
    mapCtx.stroke()

    if (trail.length > 1) {
      mapCtx.strokeStyle = '#ff5a24'
      mapCtx.lineWidth = 2
      mapCtx.beginPath()
      trail.forEach((point, index) => {
        const p = toMap(point.x, point.z)
        if (index === 0) mapCtx.moveTo(p.x, p.y)
        else mapCtx.lineTo(p.x, p.y)
      })
      mapCtx.stroke()
      mapCtx.lineWidth = 1
    }

    for (const landing of landings) {
      const p = toMap(landing.x, landing.z)
      mapCtx.fillStyle = '#fff'
      mapCtx.beginPath()
      mapCtx.arc(p.x, p.y, 3, 0, Math.PI * 2)
      mapCtx.fill()
    }

    mapCtx.fillStyle = '#2a241c'
    mapCtx.fillRect(tee.x - 4, tee.y - 2, 8, 4)
  }

  const showTrace = (samples: Array<{ x: number; y: number }>, guideY: number) => {
    if (samples.length < 2) return
    const width = window.innerWidth
    const height = window.innerHeight
    trace.setAttribute('viewBox', `0 0 ${width} ${height}`)
    const d = samples.map((sample, index) => `${index === 0 ? 'M' : 'L'} ${sample.x.toFixed(1)} ${(sample.y + 14).toFixed(1)}`).join(' ')
    trace.innerHTML = `
      <line x1="40" y1="${guideY}" x2="${width - 40}" y2="${guideY}" stroke="rgba(255,255,255,0.85)" stroke-width="2" stroke-dasharray="6 6" />
      <path d="${d}" fill="none" stroke="#4da3ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    `
  }

  const hideTrace = () => {
    trace.innerHTML = ''
  }

  setTelemetryPlaceholder(root)

  return {
    root,
    setDisc,
    setWind,
    setAim: () => {},
    setPower,
    setGuideVisible: (visible) => {
      guide.classList.toggle('hidden', !visible)
      if (!visible) {
        guide.classList.remove('armed')
        document.body.classList.remove('swing-armed')
        reticle.style.display = 'none'
      }
    },
    setSwingArmed: (armed) => {
      guide.classList.toggle('armed', armed)
      document.body.classList.toggle('swing-armed', armed)
      if (!armed) {
        fill.style.width = '0px'
        reticle.style.display = 'none'
      }
    },
    setSwingFill: (fillPx) => {
      fill.style.width = `${Math.max(0, fillPx)}px`
    },
    setReticle: (x, y, visible) => {
      reticle.style.display = visible ? 'block' : 'none'
      reticle.style.left = `${x}px`
      reticle.style.top = `${y}px`
    },
    swingTrackWidth: () => track.getBoundingClientRect().width || Math.min(window.innerWidth * 0.34, 420),
    overSwingMarker: (x, y) => {
      const box = marker.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      return Math.hypot(x - cx, y - cy) <= Math.max(22, box.width * 0.85)
    },
    setFlight,
    setTelemetry,
    drawMap,
    showTrace,
    hideTrace,
    openBag: (open) => root.querySelector('#bag')!.classList.toggle('open', open),
    hideHelp: () => root.querySelector('#help')?.remove(),
    onDisc: (fn) => { discHandler = fn },
    onWind: (fn) => { windHandler = fn },
    onAim: (fn) => { aimHandler = fn },
    onReset: (fn) => { resetHandler = fn },
  }
}

function setTelemetryPlaceholder(root: HTMLElement) {
  const rows = ['Carry', 'Total', 'Apex', 'Speed', 'Spin', 'Hyzer', 'Nose', 'Timing', 'Grip', 'Offline']
  root.querySelector('#stats')!.innerHTML = rows.map((k) => `<div class="stat"><span class="k">${k}</span><span class="v">—</span></div>`).join('')
}
