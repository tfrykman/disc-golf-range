import * as THREE from 'three'
import type { Disc } from './discs.ts'
import type { FlightSample } from './physics.ts'
import { CIRCLE_BASKETS, TARGETS } from './score.ts'
import { loadBasketModel, makeChainBasket, makeDistanceLabel, rattleChains } from './baskets.ts'
import { createGolfer, type ThrowPose } from './character.ts'
import { tuning } from './tuning.ts'

export const TRACER_RADIUS = 0.055
export const TRACER_OPACITY = 0.5
export const TEE_DISC_HEIGHT = 4

/** Physics +X is right on the minimap. The tee camera looks down +Z, which puts +X on the left, so the 3D view uses the opposite X. */
export function viewX(x: number): number {
  return -x
}

export type PlayMode = 'range' | 'circle'

export type World = {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  disc: THREE.Group
  tracer: THREE.Mesh
  pin: THREE.Group
  resize: () => void
  setDiscLook: (disc: Disc) => void
  setAim: (aimDeg: number) => void
  setPlayMode: (mode: PlayMode) => void
  setZoom: (zoom: number) => void
  setDiscScale: (scale: number) => void
  placeTeeCamera: () => void
  cutToFlightCamera: (sample: FlightSample) => void
  followFlight: (sample: FlightSample, dt: number) => void
  updateDisc: (sample: FlightSample, spin: number) => void
  previewPose: (hyzerDeg: number, noseDeg: number, spin: number) => void
  setThrowPose: (pose: ThrowPose) => void
  setTracer: (points: THREE.Vector3[]) => void
  clearTracer: () => void
  dropPin: (x: number, z: number) => void
  hidePin: () => void
  updatePin: (dt: number) => void
  celebrateCatch: (label: string) => void
  updateCatch: (dt: number) => void
  render: (dt?: number) => void
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#6eb6ef')
  scene.fog = new THREE.Fog('#9fd0f5', 220, 920)

  const camera = new THREE.PerspectiveCamera(52, 1, 0.2, 2400)

  const hemi = new THREE.HemisphereLight('#eaf6ff', '#6faf4a', 1.05)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff1c9', 1.85)
  sun.position.set(-70, 120, -30)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 8
  sun.shadow.camera.far = 460
  sun.shadow.camera.left = -180
  sun.shadow.camera.right = 180
  sun.shadow.camera.top = 200
  sun.shadow.camera.bottom = -120
  sun.shadow.bias = -0.0007
  scene.add(sun)

  loadBasketModel()
  scene.add(makeSky())
  scene.add(makeClouds())
  scene.add(makeGround())
  scene.add(makeTeePad())
  const rangeDecor = new THREE.Group()
  rangeDecor.add(makeSigns())
  rangeDecor.add(makeTargets())
  rangeDecor.add(makeRangeTrees())
  rangeDecor.add(makeHills())
  rangeDecor.add(makeNetting())
  scene.add(rangeDecor)

  const circleDecor = new THREE.Group()
  circleDecor.visible = false
  const circleBaskets = makeCircleBaskets()
  circleDecor.add(circleBaskets)
  circleDecor.add(makeCircleTrees())
  scene.add(circleDecor)

  const golfer = createGolfer()
  scene.add(golfer.group)

  const disc = makeDiscMesh()
  disc.visible = false
  scene.add(disc)

  const tracer = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: '#ff4d1a', transparent: true, opacity: TRACER_OPACITY, depthWrite: false }),
  )
  tracer.frustumCulled = false
  scene.add(tracer)

  const pin = makePin()
  pin.visible = false
  pin.scale.setScalar(0.2)
  scene.add(pin)

  let aimDeg = 0
  let playMode: PlayMode = 'range'
  let zoom = tuning.zoom
  let pinAge = 0
  let pinTarget = new THREE.Vector3()
  let catchAge = 0
  let catchLabel = ''
  const flightPos = new THREE.Vector3()
  const flightLook = new THREE.Vector3()

  const resize = () => {
    const width = canvas.clientWidth || window.innerWidth
    const height = canvas.clientHeight || window.innerHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / Math.max(1, height)
    camera.updateProjectionMatrix()
  }

  const setDiscLook = (next: Disc) => {
    const plate = disc.getObjectByName('plate') as THREE.Mesh
    const rim = disc.getObjectByName('rim') as THREE.Mesh
    ;(plate.material as THREE.MeshLambertMaterial).color.set(next.color)
    ;(rim.material as THREE.MeshLambertMaterial).color.set(next.rim)
    golfer.setDiscLook(next)
  }

  const setZoom = (next: number) => {
    zoom = Math.max(1, Math.min(3, next))
    tuning.zoom = zoom
  }

  const setDiscScale = (scale: number) => {
    tuning.discScale = scale
    disc.scale.setScalar(scale)
  }

  const setAim = (next: number) => {
    aimDeg = next
    golfer.group.rotation.y = aimRad()
  }

  const setPlayMode = (mode: PlayMode) => {
    playMode = mode
    rangeDecor.visible = mode === 'range'
    circleDecor.visible = mode === 'circle'
  }

  const aimRad = () => (aimDeg * Math.PI) / 180

  const placeTeeCamera = () => {
    const rad = aimRad()
    const back = (playMode === 'circle' ? 9.2 : 8.6) * zoom
    const height = 4.7 * (0.72 + 0.28 * zoom)
    camera.position.set(
      viewX(-Math.sin(rad) * back),
      height,
      -Math.cos(rad) * back,
    )
    camera.lookAt(viewX(Math.sin(rad) * 28), 2.6, Math.cos(rad) * 28)
  }

  const cutToFlightCamera = (sample: FlightSample) => {
    camera.position.set(viewX(sample.x + 3.4 * zoom), Math.max(8.5, sample.y + 7.2) * (0.75 + 0.25 * zoom), sample.z - 16 * zoom)
    camera.lookAt(viewX(sample.x), sample.y + 0.6, sample.z + 14)
  }

  const followFlight = (sample: FlightSample, dt: number) => {
    flightPos.set(viewX(sample.x + 2.8 * zoom), Math.max(8, sample.y + 6.8) * (0.75 + 0.25 * zoom), sample.z - 16 * zoom)
    flightLook.set(viewX(sample.x), sample.y + 0.4, sample.z + 16)
    const k = 1 - Math.exp(-dt * 5.2)
    camera.position.lerp(flightPos, k)
    camera.lookAt(flightLook)
  }

  const updateDisc = (sample: FlightSample, spin: number) => {
    disc.visible = true
    disc.position.set(viewX(sample.x), Math.max(0.18, sample.y), sample.z)
    const heading = Math.atan2(viewX(sample.x), Math.max(0.001, sample.z))
    applyDiscOrientation(disc, sample.bank, sample.nose, heading, spin)
  }

  const previewPose = (hyzerDeg: number, noseDeg: number, _spin: number) => {
    disc.visible = false
    golfer.setThrowPose({
      phase: 'idle',
      reach: 0,
      pull: 0,
      hyzerDeg,
      noseDeg,
      follow: 0,
    })
  }

  const setThrowPose = (pose: ThrowPose) => {
    disc.visible = false
    golfer.setThrowPose(pose)
  }

  const setTracer = (points: THREE.Vector3[]) => {
    if (points.length < 2) return
    const curve = new THREE.CatmullRomCurve3(points)
    const tubular = Math.min(240, Math.max(24, points.length * 2))
    const geometry = new THREE.TubeGeometry(curve, tubular, TRACER_RADIUS, 6, false)
    tracer.geometry.dispose()
    tracer.geometry = geometry
    tracer.visible = true
  }

  const clearTracer = () => {
    tracer.visible = false
  }

  const dropPin = (x: number, z: number) => {
    pin.visible = true
    pinAge = 0
    pinTarget.set(viewX(x), 0, z)
    pin.position.set(viewX(x), 18, z)
  }

  const hidePin = () => {
    pin.visible = false
  }

  const updatePin = (dt: number) => {
    if (!pin.visible) return
    pinAge += dt
    const drop = Math.min(1, pinAge / 0.45)
    const bounce = pinAge < 0.7 ? Math.abs(Math.sin(pinAge * 14)) * (1 - pinAge / 0.7) * 2.4 : 0
    pin.position.set(pinTarget.x, 0.2 + (1 - drop) * 16 + bounce, pinTarget.z)
    pin.rotation.y += dt * 0.4
  }

  const celebrateCatch = (label: string) => {
    catchAge = 0.001
    catchLabel = label
  }

  const updateCatch = (dt: number) => {
    if (catchAge <= 0) return
    catchAge += dt
    const baskets = playMode === 'circle' ? circleBaskets : rangeDecor
    baskets.traverse((object) => {
      if (object.name === 'basket' && object.userData.label === catchLabel) {
        rattleChains(object, catchAge)
      }
    })
    if (catchAge > 1.2) {
      catchAge = 0
      baskets.traverse((object) => {
        if (object.name === 'chains') {
          object.rotation.set(0, 0, 0)
        }
      })
    }
  }

  placeTeeCamera()
  golfer.group.position.set(0, 0, 0)
  disc.scale.setScalar(tuning.discScale)
  resize()

  return {
    renderer,
    scene,
    camera,
    disc,
    tracer,
    pin,
    resize,
    setDiscLook,
    setAim,
    setPlayMode,
    setZoom,
    setDiscScale,
    placeTeeCamera,
    cutToFlightCamera,
    followFlight,
    updateDisc,
    previewPose,
    setThrowPose,
    setTracer,
    clearTracer,
    dropPin,
    hidePin,
    updatePin,
    celebrateCatch,
    updateCatch,
    render: (dt = 1 / 60) => {
      golfer.update(dt)
      renderer.render(scene, camera)
    },
  }
}

function makeSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(1600, 24, 16)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color('#3f97e6') },
      mid: { value: new THREE.Color('#7ec4f4') },
      bot: { value: new THREE.Color('#d7eefc') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform vec3 top;
      uniform vec3 mid;
      uniform vec3 bot;
      void main() {
        float h = clamp(normalize(vPos).y, -0.1, 1.0);
        vec3 col = mix(bot, mid, smoothstep(-0.05, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  return new THREE.Mesh(geo, mat)
}

function makeClouds(): THREE.Group {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const spots: Array<[number, number, number, number]> = [
    [-80, 70, -40, 10],
    [40, 82, 30, 12],
    [-20, 76, 140, 14],
    [110, 68, 220, 11],
    [-140, 74, 300, 13],
    [60, 88, 420, 15],
    [-50, 72, -120, 9],
    [150, 80, 80, 10],
  ]
  for (const [x, y, z, s] of spots) {
    const cloud = new THREE.Group()
    for (const [ox, oy, oz, r] of [[0, 0, 0, 1], [0.8, 0.1, 0.2, 0.75], [-0.7, 0.05, -0.1, 0.7], [0.2, 0.35, 0, 0.6]] as Array<[number, number, number, number]>) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s * r, 10, 8), mat)
      puff.position.set(ox * s, oy * s, oz * s)
      puff.scale.y = 0.62
      cloud.add(puff)
    }
    cloud.position.set(x, y, z)
    group.add(cloud)
  }
  return group
}

function makeGround(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#7dcc4a' : '#68b83c'
    ctx.fillRect(i * 32, 0, 32, 512)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(10, 22)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(640, 1100),
    new THREE.MeshLambertMaterial({ map: texture }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, 0, 280)
  ground.receiveShadow = true
  return ground
}

function makeTeePad(): THREE.Group {
  const group = new THREE.Group()
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 0.18, 14),
    new THREE.MeshLambertMaterial({ color: '#d9d3c4' }),
  )
  pad.position.set(0, 0.09, 0)
  pad.receiveShadow = true
  pad.castShadow = true
  group.add(pad)
  return group
}

function makeSigns(): THREE.Group {
  const group = new THREE.Group()
  for (const dist of [100, 150, 200, 250]) {
    group.add(makeSign(dist, dist % 100 === 0 ? -28 : 28))
  }
  return group
}

function makeSign(dist: number, x: number): THREE.Group {
  const group = new THREE.Group()
  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 7.2, 0.45),
    new THREE.MeshLambertMaterial({ color: '#6b4a2e' }),
  )
  post.position.y = 3.6
  post.castShadow = true
  const boardCanvas = document.createElement('canvas')
  boardCanvas.width = 256
  boardCanvas.height = 128
  const ctx = boardCanvas.getContext('2d')!
  ctx.fillStyle = '#f3ead2'
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = '#3a2c1c'
  ctx.lineWidth = 10
  ctx.strokeRect(6, 6, 244, 116)
  ctx.fillStyle = '#2a241c'
  ctx.font = 'bold 72px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(dist), 128, 68)
  const texture = new THREE.CanvasTexture(boardCanvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 4.2, 0.28),
    new THREE.MeshLambertMaterial({ map: texture }),
  )
  board.position.y = 7.4
  board.castShadow = true
  group.add(post, board)
  group.position.set(x, 0, dist)
  return group
}

function makeTargets(): THREE.Group {
  const group = new THREE.Group()
  const colors = ['#f0c14a', '#7dce6a', '#4da3ff', '#ff6a4a']
  TARGETS.forEach((target, index) => {
    group.add(makeTargetRing(viewX(target.x), target.z, colors[index]))
    const basket = makeChainBasket()
    basket.userData.label = target.label
    basket.position.set(viewX(target.x), 0, target.z)
    basket.add(makeDistanceLabel(`${target.label} ft`))
    group.add(basket)
  })
  return group
}

function makeCircleBaskets(): THREE.Group {
  const group = new THREE.Group()
  for (const basketSpot of CIRCLE_BASKETS) {
    const basket = makeChainBasket()
    basket.userData.label = basketSpot.label
    basket.position.set(viewX(basketSpot.x), 0, basketSpot.z)
    const label = makeDistanceLabel(basketSpot.label)
    label.scale.set(2.8, 1.05, 1)
    label.position.y = 6.2
    basket.add(label)
    group.add(basket)
  }
  return group
}

function makeTargetRing(x: number, z: number, color: string): THREE.Group {
  const group = new THREE.Group()
  const rings: Array<[number, number, number]> = [
    [46, 50, 0.28],
    [32, 36, 0.4],
    [18, 22, 0.55],
    [0, 10, 0.85],
  ]
  for (const [inner, outer, opacity] of rings) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.08
    group.add(ring)
  }
  group.position.set(x, 0, z)
  return group
}

function makeRangeTrees(): THREE.Group {
  const group = new THREE.Group()
  const mats = treeMats()
  for (let i = 0; i < 52; i += 1) {
    const side = i % 2 === 0 ? -1 : 1
    const z = 24 + (i * 17) % 520
    const x = side * (46 + (i * 13) % 38)
    group.add(i % 3 === 0 ? makeOak(x, z, mats) : makePine(x, z, mats, i % 2 === 0))
  }
  return group
}

function makeCircleTrees(): THREE.Group {
  const group = new THREE.Group()
  const mats = treeMats()
  for (let i = 0; i < 28; i += 1) {
    const angle = (i / 28) * Math.PI * 2
    const radius = 128 + (i % 3) * 8
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    group.add(i % 2 === 0 ? makePine(x, z, mats, i % 4 === 0) : makeOak(x, z, mats))
  }
  return group
}

function treeMats() {
  return {
    trunk: new THREE.MeshLambertMaterial({ color: '#6a4630' }),
    pine: new THREE.MeshLambertMaterial({ color: '#2f8a3c' }),
    pineDark: new THREE.MeshLambertMaterial({ color: '#1f6a30' }),
    oak: new THREE.MeshLambertMaterial({ color: '#4eae3c' }),
    oakLite: new THREE.MeshLambertMaterial({ color: '#67c24a' }),
  }
}

function makePine(x: number, z: number, mats: ReturnType<typeof treeMats>, dark: boolean): THREE.Group {
  const group = new THREE.Group()
  const h = 12 + ((Math.abs(x) * 7 + z) % 8)
  const leaf = dark ? mats.pineDark : mats.pine
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, h * 0.32, 6), mats.trunk)
  trunk.position.y = h * 0.16
  trunk.castShadow = true
  group.add(trunk)
  for (let i = 0; i < 4; i += 1) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.8 - i * 0.7, h * 0.32, 8), leaf)
    cone.position.y = h * 0.28 + i * h * 0.16
    cone.castShadow = true
    group.add(cone)
  }
  group.position.set(x, 0, z)
  return group
}

function makeOak(x: number, z: number, mats: ReturnType<typeof treeMats>): THREE.Group {
  const group = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 4.6, 6), mats.trunk)
  trunk.position.y = 2.3
  trunk.castShadow = true
  group.add(trunk)
  const puffs: Array<[number, number, number, number, THREE.Material]> = [
    [0, 6.4, 0, 3.5, mats.oak],
    [1.6, 6.1, 0.4, 2.4, mats.oakLite],
    [-1.5, 6.0, -0.3, 2.3, mats.oak],
    [0.2, 7.6, 0.2, 2.2, mats.oakLite],
  ]
  for (const [ox, oy, oz, r, mat] of puffs) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat)
    crown.position.set(ox, oy, oz)
    crown.castShadow = true
    group.add(crown)
  }
  group.position.set(x, 0, z)
  return group
}

function makeNetting(): THREE.Group {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({
    color: '#d5ddd4',
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  for (const x of [-62, 62]) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(620, 28), mat)
    net.position.set(x, 14, 250)
    net.rotation.y = Math.PI / 2
    group.add(net)
    for (let z = 20; z < 520; z += 40) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 28, 6),
        new THREE.MeshLambertMaterial({ color: '#cfd6cc' }),
      )
      pole.position.set(x, 14, z)
      group.add(pole)
    }
  }
  return group
}

function makeHills(): THREE.Group {
  const group = new THREE.Group()
  const mat = new THREE.MeshLambertMaterial({ color: '#8fbf78' })
  const far = new THREE.MeshLambertMaterial({ color: '#a9c99a' })
  const specs: Array<[number, number, number, number, THREE.Material]> = [
    [-120, 180, 70, 28, mat],
    [130, 240, 80, 32, mat],
    [-150, 420, 90, 36, far],
    [160, 500, 100, 40, far],
    [0, 760, 180, 48, far],
  ]
  for (const [x, z, r, h, material] of specs) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), material)
    hill.scale.y = h / r
    hill.position.set(x, -r * 0.15, z)
    group.add(hill)
  }
  return group
}

/** Tee camera looks down +Z. +X is the RHBH right/away edge. */
export function applyDiscOrientation(
  disc: THREE.Object3D,
  bank: number,
  nose: number,
  heading: number,
  spin: number,
): void {
  disc.rotation.set(0, 0, 0)
  disc.rotateY(heading)
  disc.rotateZ((-bank * Math.PI) / 180)
  disc.rotateX((-nose * Math.PI) / 180)
  disc.rotateY(spin)
}

function makeDiscMesh(): THREE.Group {
  const group = new THREE.Group()
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.52, 0.045, 28),
    new THREE.MeshLambertMaterial({ color: '#f4f1e6' }),
  )
  plate.name = 'plate'
  plate.castShadow = true
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.055, 8, 28),
    new THREE.MeshLambertMaterial({ color: '#d9d2c0' }),
  )
  rim.name = 'rim'
  rim.rotation.x = Math.PI / 2
  rim.castShadow = true
  group.add(plate, rim)
  return group
}

function makePin(): THREE.Group {
  const group = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 16, 12),
    new THREE.MeshLambertMaterial({ color: '#e23b2f' }),
  )
  body.position.y = 4.6
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(1.25, 3.4, 12),
    new THREE.MeshLambertMaterial({ color: '#e23b2f' }),
  )
  tip.position.y = 1.8
  tip.rotation.x = Math.PI
  const hole = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 12, 10),
    new THREE.MeshLambertMaterial({ color: '#fff7f2' }),
  )
  hole.position.set(0, 4.8, 1.25)
  group.add(body, tip, hole)
  return group
}
