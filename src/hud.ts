import { DISCS, approxDistanceLabel, flightLabel, type Disc } from './discs.ts'
import { CIRCLE_BASKETS, TARGETS } from './score.ts'
import { windLabel, type FlightResult, type Wind } from './physics.ts'
import type { ThrowResult } from './throwInput.ts'
import { hyzerLabel, noseLabel } from './throwInput.ts'

export type HudShot = {
  carryFt: number
  totalFt: number
  apexFt: number
  phase: 'idle' | 'carry' | 'skipping' | 'rolling' | 'total'
  result?: FlightResult
  release?: ThrowResult
}

export type PlayMode = 'range' | 'circle'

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
  swingStartX: () => number
  overSwingMarker: (x: number, y: number) => boolean
  inThrowBox: (y: number) => boolean
  setFlight: (shot: HudShot) => void
  setRound: (score: number, shotsLeft: number) => void
  setPlayMode: (mode: PlayMode) => void
  setLastShot: (text: string) => void
  showCallout: (text: string | null) => void
  showRoundOver: (score: number | null) => void
  onPlayAgain: (fn: () => void) => void
  setTelemetry: (result: FlightResult, release: ThrowResult) => void
  drawMap: (aimDeg: number, trail: Array<{ x: number; z: number }>, landings: Array<{ x: number; z: number }>) => void
  showTrace: (samples: Array<{ x: number; y: number }>, guideY: number) => void
  hideTrace: () => void
  openBag: (open: boolean) => void
  hideHelp: () => void
  onDisc: (fn: (id: string) => void) => void
  onWind: (fn: (action: string) => void) => void
  onAim: (fn: (dir: number) => void) => void
  onMode: (fn: (mode: PlayMode) => void) => void
  onReset: (fn: () => void) => void
  onDebug: (fn: (key: string, value: string) => void) => void
  setDebugReadout: (text: string) => void
}

export function createHud(root: HTMLElement): Hud {
  root.innerHTML = `
    <div class="score-pill">
      <div class="label">SCORE</div>
      <div class="score-row"><span class="value" id="score-value">0</span><span class="shots" id="shot-dots"></span></div>
      <div class="sub" id="shots-left">5 shots left</div>
    </div>
    <div class="wind-readout" id="wind-readout" aria-label="Wind">
      <div class="wind-circle"><span class="wind-arrow" id="wind-arrow">↑</span></div>
      <div class="wind-strength" id="wind-strength">Calm</div>
    </div>
    <div class="callout" id="callout"></div>
    <div class="card telemetry" id="telemetry">
      <h2 id="shape">READY</h2>
      <div class="grid" id="stats"></div>
    </div>
    <div class="card round-over" id="round-over">
      <h2>Round over</h2>
      <p id="round-score">0 points</p>
      <button type="button" id="play-again">Play again</button>
    </div>
    <div class="thumb-bar">
      <button class="disc-pill" id="disc-card" type="button">
        <span class="swatch" id="disc-swatch"></span>
        <span class="disc-copy">
          <strong id="disc-mold"></strong>
          <span id="disc-class"></span>
          <span id="disc-distance"></span>
        </span>
        <span class="chevron">▴</span>
      </button>
      <div class="control-row">
        <div class="mode-toggle">
          <button type="button" data-mode="range" class="active">Range</button>
          <button type="button" data-mode="circle">Circle</button>
        </div>
        <button type="button" id="map-btn" aria-label="Map">Map</button>
        <button type="button" id="stats-btn">Stats</button>
        <button type="button" id="more-btn" aria-label="More">•••</button>
      </div>
      <div class="wind-controls">
        <button type="button" data-wind="calm">Calm</button>
        <button type="button" data-wind="random">Random</button>
        <button type="button" data-wind="slower">−</button>
        <button type="button" data-wind="faster">+</button>
        <button type="button" data-wind="left">Dir L</button>
        <button type="button" data-wind="right">Dir R</button>
      </div>
      <button type="button" class="desktop-aim" data-aim="-1">Aim L</button>
      <button type="button" class="desktop-aim" data-aim="1">Aim R</button>
      <div class="more-menu" id="more-menu">
        <button type="button" id="reset-btn">Reset round</button>
        <button type="button" id="debug-btn">Debug</button>
      </div>
      <div class="last-shot" id="last-shot">Throw to score</div>
    </div>
    <div class="card minimap-wrap" id="minimap-wrap"><canvas id="minimap" width="102" height="210"></canvas></div>
    <div class="hints">Touch or click anywhere, pull back to the right, then return left to throw. Two fingers aim. Q/E aim · R reset</div>
    <div class="card help" id="help">
      <h2>Throw the line</h2>
      <p>RHBH: touch or click anywhere, pull back to the right, then return left to throw. On phones, aim with two fingers. Range is five shots. Circle mode has baskets from 10 ft to 100 ft.</p>
      <ul>
        <li>Reach back above your starting height for hyzer, below it for anhyzer.</li>
        <li>Finish the downswing above your starting height for nose up, below it for nose down.</li>
        <li>Pull-back distance sets power. Swing speed sets grip.</li>
      </ul>
      <button type="button" id="help-close">Step up to the tee</button>
    </div>
    <div class="card debug-panel" id="debug-panel">
      <h2>Debug</h2>
      <label>Wind mph <input id="dbg-wind" type="range" min="0" max="24" step="1" value="0" /></label>
      <label>Wind from <input id="dbg-wind-dir" type="range" min="0" max="359" step="1" value="0" /></label>
      <label>Hyzer sensitivity <input id="dbg-hyzer" type="range" min="0.4" max="3" step="0.02" value="1.44" /></label>
      <label>Nose sensitivity <input id="dbg-nose" type="range" min="0.14" max="1.2" step="0.02" value="0.56" /></label>
      <label>Tap window ms <input id="dbg-tap" type="range" min="120" max="600" step="10" value="280" /></label>
      <label>Putter cap <input id="dbg-putter" type="range" min="80" max="250" step="1" value="149" /></label>
      <label>Mid cap <input id="dbg-mid" type="range" min="90" max="300" step="1" value="179" /></label>
      <label>Fairway cap <input id="dbg-fairway" type="range" min="110" max="375" step="1" value="223" /></label>
      <label>Distance cap <input id="dbg-distance" type="range" min="120" max="425" step="1" value="253" /></label>
      <label>High-speed cap <input id="dbg-high" type="range" min="130" max="450" step="1" value="268" /></label>
      <label>Putt cap <input id="dbg-putt" type="range" min="30" max="120" step="1" value="75" /></label>
      <label>Disc size <input id="dbg-disc" type="range" min="0.8" max="3" step="0.05" value="1.89" /></label>
      <label>Zoom <input id="dbg-zoom" type="range" min="1" max="3" step="0.05" value="1" /></label>
      <label>Disc
        <select id="dbg-disc-choice"></select>
      </label>
      <label><input id="dbg-tapping" type="checkbox" /> Tapping</label>
      <label><input id="dbg-overlay" type="checkbox" /> Debug overlay</label>
      <button type="button" id="debug-close">Close</button>
    </div>
    <div class="debug-overlay" id="debug-overlay"></div>
    <div class="bag" id="bag">
      <div class="card bag-panel">
        <h2>Disc bag</h2>
        <div class="bag-grid" id="bag-grid"></div>
      </div>
    </div>
  `

  const guide = document.querySelector<HTMLElement>('#guide')!
  const marker = document.querySelector<HTMLElement>('#swing-marker')!
  const arrows = document.querySelector<HTMLElement>('#guide-arrows')!
  arrows.innerHTML = Array.from({ length: 6 }, () => '<span class="guide-arrow"></span>').join('')
  const track = document.querySelector<HTMLElement>('#reach-track')!
  const fill = document.querySelector<HTMLElement>('#reach-fill')!
  const reticle = document.querySelector<HTMLElement>('#disc-reticle')!
  const trace = document.querySelector<SVGSVGElement>('#trace')!
  const map = root.querySelector<HTMLCanvasElement>('#minimap')!
  const mapCtx = map.getContext('2d')!
  let selectedId = DISCS[0].id
  let playMode: PlayMode = 'range'
  let discHandler: (id: string) => void = () => {}
  let windHandler: (action: string) => void = () => {}
  let aimHandler: (dir: number) => void = () => {}
  let modeHandler: (mode: PlayMode) => void = () => {}
  let resetHandler: () => void = () => {}
  let debugHandler: (key: string, value: string) => void = () => {}
  let playAgainHandler: () => void = () => {}

  const bagGrid = root.querySelector('#bag-grid')!
  bagGrid.innerHTML = DISCS.map((disc) => `
    <button class="bag-item" type="button" data-disc="${disc.id}">
      <strong>${disc.mold}</strong>
      <span>${disc.brand}</span><br />
      <span>${flightLabel(disc)} · ${disc.weight}g</span>
      <span class="bag-distance">${approxDistanceLabel(disc)}</span>
    </button>
  `).join('')

  root.querySelector('#disc-card')!.addEventListener('click', () => {
    root.querySelector('#bag')!.classList.toggle('open')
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
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => modeHandler((button.dataset.mode as PlayMode) ?? 'range'))
  })
  root.querySelector('#reset-btn')!.addEventListener('click', () => {
    resetHandler()
    root.querySelector('#more-menu')!.classList.remove('open')
  })
  const debugPanel = root.querySelector('#debug-panel')!
  const moreMenu = root.querySelector('#more-menu')!
  root.querySelector('#more-btn')!.addEventListener('click', () => moreMenu.classList.toggle('open'))
  root.querySelector('#debug-btn')!.addEventListener('click', () => {
    debugPanel.classList.toggle('open')
    moreMenu.classList.remove('open')
  })
  root.querySelector('#debug-close')!.addEventListener('click', () => debugPanel.classList.remove('open'))
  const discChoice = root.querySelector<HTMLSelectElement>('#dbg-disc-choice')!
  discChoice.innerHTML = DISCS.map((disc) => `<option value="${disc.id}">${disc.mold}</option>`).join('')
  debugPanel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((input) => {
    input.addEventListener('input', () => {
      const value = input instanceof HTMLInputElement && input.type === 'checkbox' ? String(input.checked) : input.value
      debugHandler(input.id, value)
    })
  })
  root.querySelector('#play-again')!.addEventListener('click', () => playAgainHandler())
  root.querySelector('#help-close')!.addEventListener('click', () => {
    root.querySelector('#help')!.remove()
  })
  root.querySelector('#stats-btn')!.addEventListener('click', () => {
    root.querySelector('#telemetry')!.classList.toggle('open')
  })
  root.querySelector('#map-btn')!.addEventListener('click', () => {
    root.querySelector('#minimap-wrap')!.classList.toggle('open')
  })

  const setDisc = (disc: Disc) => {
    selectedId = disc.id
    root.querySelector('#disc-mold')!.textContent = disc.mold
    root.querySelector('#disc-class')!.textContent = `${disc.class} · ${flightLabel(disc)}`
    root.querySelector('#disc-distance')!.textContent = approxDistanceLabel(disc)
    ;(root.querySelector('#disc-swatch') as HTMLElement).style.background = disc.color
    root.querySelectorAll('.bag-item').forEach((item) => {
      item.classList.toggle('active', (item as HTMLElement).dataset.disc === selectedId)
    })
  }

  const setWind = (wind: Wind) => {
    const arrow = root.querySelector('#wind-arrow') as HTMLElement
    const going = (wind.fromDeg + 180) % 360
    arrow.style.transform = `rotate(${going}deg)`
    arrow.textContent = '↑'
    const strength = wind.speedMph < 0.4 ? 'Calm' : `${Math.round(wind.speedMph)} mph`
    root.querySelector('#wind-strength')!.textContent = strength
    root.querySelector('#wind-readout')!.setAttribute('aria-label', windLabel(wind))
  }

  const setRound = (score: number, shotsLeft: number) => {
    root.querySelector('#score-value')!.textContent = String(score)
    root.querySelector('#shots-left')!.textContent = `${shotsLeft} shot${shotsLeft === 1 ? '' : 's'} left`
    const used = 5 - shotsLeft
    root.querySelector('#shot-dots')!.innerHTML = Array.from({ length: 5 }, (_, index) => (
      `<i class="${index < used ? 'used' : ''}"></i>`
    )).join('')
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

    const rangeScale = playMode === 'circle' ? 120 : 320
    const toMap = (x: number, z: number) => ({
      x: w / 2 + (x / rangeScale) * (w / 2 - 8),
      y: playMode === 'circle' ? h / 2 - (z / rangeScale) * (h / 2 - 10) : h - 12 - (z / rangeScale) * (h - 24),
    })

    const marks = playMode === 'circle' ? CIRCLE_BASKETS : TARGETS
    for (const target of marks) {
      const p = toMap(target.x, target.z)
      mapCtx.strokeStyle = '#fff4c8'
      mapCtx.beginPath()
      mapCtx.arc(p.x, p.y, 5, 0, Math.PI * 2)
      mapCtx.stroke()
    }

    const aim = (aimDeg * Math.PI) / 180
    const end = toMap(Math.sin(aim) * 80, Math.cos(aim) * (playMode === 'circle' ? 100 : 280))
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

  setTelemetryPlaceholder(root)
  setRound(0, 5)

  return {
    root,
    setDisc,
    setWind,
    setAim: () => {},
    setPower: () => {},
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
    swingTrackWidth: () => track.getBoundingClientRect().width || window.innerWidth * 0.8,
    swingStartX: () => {
      const box = marker.getBoundingClientRect()
      return box.width ? box.left + box.width / 2 : window.innerWidth * 0.1
    },
    overSwingMarker: (x, y) => {
      const box = marker.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      return Math.hypot(x - cx, y - cy) <= Math.max(26, box.width)
    },
    inThrowBox: (y) => Math.abs(y - window.innerHeight * 0.62) <= 42,
    setFlight: () => {},
    setTelemetry,
    drawMap,
    showTrace,
    hideTrace: () => { trace.innerHTML = '' },
    openBag: (open) => root.querySelector('#bag')!.classList.toggle('open', open),
    hideHelp: () => root.querySelector('#help')?.remove(),
    onDisc: (fn) => { discHandler = fn },
    onWind: (fn) => { windHandler = fn },
    onAim: (fn) => { aimHandler = fn },
    onMode: (fn) => { modeHandler = fn },
    setRound,
    setPlayMode: (mode) => {
      playMode = mode
      root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
        button.classList.toggle('active', button.dataset.mode === mode)
      })
    },
    setLastShot: (text) => {
      root.querySelector('#last-shot')!.textContent = text
    },
    showCallout: (text) => {
      const node = root.querySelector('#callout')!
      node.textContent = text ?? ''
      node.classList.toggle('open', Boolean(text))
    },
    showRoundOver: (score) => {
      const panel = root.querySelector('#round-over')!
      panel.classList.toggle('open', score !== null)
      if (score !== null) root.querySelector('#round-score')!.textContent = `${score} points`
    },
    onPlayAgain: (fn) => { playAgainHandler = fn },
    onReset: (fn) => { resetHandler = fn },
    onDebug: (fn) => { debugHandler = fn },
    setDebugReadout: (text) => {
      const overlay = root.querySelector('#debug-overlay')!
      overlay.textContent = text
      overlay.classList.toggle('open', text.length > 0)
    },
  }
}

function setTelemetryPlaceholder(root: HTMLElement) {
  const rows = ['Carry', 'Total', 'Apex', 'Speed', 'Spin', 'Hyzer', 'Nose', 'Timing', 'Grip', 'Offline']
  root.querySelector('#stats')!.innerHTML = rows.map((k) => `<div class="stat"><span class="k">${k}</span><span class="v">—</span></div>`).join('')
}
