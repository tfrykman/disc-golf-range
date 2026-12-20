import * as THREE from 'three'
import type { Disc } from './discs.ts'
import type { FlightSample } from './physics.ts'

export const TRACER_RADIUS = 0.055
export const TRACER_OPACITY = 0.5
export const TEE_DISC_HEIGHT = 4

/** Physics +X is right on the minimap. The tee camera looks down +Z, which puts +X on the left, so the 3D view uses the opposite X. */
export function viewX(x: number): number {
  return -x
}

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
  placeTeeCamera: () => void
  cutToFlightCamera: (sample: FlightSample) => void
  followFlight: (sample: FlightSample, dt: number) => void
  updateDisc: (sample: FlightSample, spin: number) => void
  previewPose: (hyzerDeg: number, noseDeg: number, spin: number) => void
  setTracer: (points: THREE.Vector3[]) => void
  clearTracer: () => void
  dropPin: (x: number, z: number) => void
  hidePin: () => void
  updatePin: (dt: number) => void
  render: () => void
}

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#c9d7c4')
  scene.fog = new THREE.Fog('#c9d7c4', 280, 980)

  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 2400)

  const hemi = new THREE.HemisphereLight('#f4f7ef', '#6f8f4a', 1.15)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff4dc', 1.55)
  sun.position.set(-80, 140, -40)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 420
  sun.shadow.camera.left = -160
  sun.shadow.camera.right = 160
  sun.shadow.camera.top = 180
  sun.shadow.camera.bottom = -80
  sun.shadow.bias = -0.0008
  scene.add(sun)

  scene.add(makeSky())
  scene.add(makeGround())
  scene.add(makeTeePad())
  scene.add(makeSigns())
  scene.add(makeTargets())
  scene.add(makeTrees())
  scene.add(makeHills())
  scene.add(makeNetting())

  const disc = makeDiscMesh()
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
  let pinAge = 0
  let pinTarget = new THREE.Vector3()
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
  }

  const setAim = (next: number) => {
    aimDeg = next
  }

  const aimRad = () => (aimDeg * Math.PI) / 180

  const placeTeeCamera = () => {
    const rad = aimRad()
    const back = 16
    camera.position.set(viewX(-Math.sin(rad) * back), 5.4, -Math.cos(rad) * back)
    camera.lookAt(viewX(Math.sin(rad) * 70), 6.5, Math.cos(rad) * 70)
  }

  const cutToFlightCamera = (sample: FlightSample) => {
    camera.position.set(viewX(sample.x + 3.2), Math.max(9, sample.y + 8), sample.z - 18)
    camera.lookAt(viewX(sample.x), sample.y + 0.6, sample.z + 16)
  }

  const followFlight = (sample: FlightSample, dt: number) => {
    flightPos.set(viewX(sample.x + 2.6), Math.max(8.5, sample.y + 7.5), sample.z - 18)
    flightLook.set(viewX(sample.x), sample.y + 0.4, sample.z + 18)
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

  const previewPose = (hyzerDeg: number, noseDeg: number, spin: number) => {
    disc.visible = true
    disc.position.set(viewX(0.6), TEE_DISC_HEIGHT, 1.4)
    applyDiscOrientation(disc, hyzerDeg, noseDeg, aimRad(), spin)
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

  placeTeeCamera()
  disc.position.set(viewX(0.6), TEE_DISC_HEIGHT, 1.4)
  disc.scale.setScalar(2.7)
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
    placeTeeCamera,
    cutToFlightCamera,
    followFlight,
    updateDisc,
    previewPose,
    setTracer,
    clearTracer,
    dropPin,
    hidePin,
    updatePin,
    render: () => renderer.render(scene, camera),
  }
}

function makeSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(1600, 24, 16)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color('#8fb7d8') },
      mid: { value: new THREE.Color('#d5e2d4') },
      bot: { value: new THREE.Color('#e7efe0') },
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
        vec3 col = mix(bot, mid, smoothstep(-0.05, 0.18, h));
        col = mix(col, top, smoothstep(0.16, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  return new THREE.Mesh(geo, mat)
}

function makeGround(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#6fbf45'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#78c84c' : '#67b640'
    ctx.fillRect(0, i * 32, 512, 32)
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.lineWidth = 2
  for (let r = 40; r < 250; r += 40) {
    ctx.beginPath()
    ctx.arc(256, 500, r, Math.PI, 0)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(8, 18)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 980),
    new THREE.MeshLambertMaterial({ map: texture }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, 0, 360)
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
  group.add(pad)

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.35, 32),
    new THREE.MeshBasicMaterial({ color: '#f4f1e6', side: THREE.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.set(0, 0.2, 1.2)
  group.add(ring)
  return group
}

function makeSigns(): THREE.Group {
  const group = new THREE.Group()
  for (const dist of [100, 200, 300, 400, 500]) {
    group.add(makeSign(dist, dist % 200 === 0 ? -28 : 28))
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
  const spots: Array<[number, number, string]> = [
    [0, 160, '#f0c14a'],
    [-14, 240, '#7dce6a'],
    [12, 320, '#4da3ff'],
    [-8, 400, '#ff6a4a'],
  ]
  for (const [x, z, color] of spots) {
    group.add(makeTargetRing(x, z, color))
    group.add(makeBasket(x, z))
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

function makeBasket(x: number, z: number): THREE.Group {
  const group = new THREE.Group()
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8),
    new THREE.MeshLambertMaterial({ color: '#d8d2c6' }),
  )
  pole.position.y = 2.2
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.95, 0.7, 12),
    new THREE.MeshLambertMaterial({ color: '#cfc6b4' }),
  )
  basket.position.y = 2.5
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.06, 6, 16),
    new THREE.MeshLambertMaterial({ color: '#f0c14a' }),
  )
  band.rotation.x = Math.PI / 2
  band.position.y = 2.85
  group.add(pole, basket, band)
  group.position.set(x, 0, z)
  return group
}

function makeTrees(): THREE.Group {
  const group = new THREE.Group()
  const pineTrunk = new THREE.MeshLambertMaterial({ color: '#6a4630' })
  const pineLeaf = new THREE.MeshLambertMaterial({ color: '#2f7a3a' })
  const pineLeafDark = new THREE.MeshLambertMaterial({ color: '#246433' })
  const oakLeaf = new THREE.MeshLambertMaterial({ color: '#4f9a3c' })

  for (let i = 0; i < 46; i += 1) {
    const side = i % 2 === 0 ? -1 : 1
    const z = 30 + (i * 17) % 620
    const x = side * (48 + (i * 13) % 36)
    group.add(i % 3 === 0 ? makeOak(x, z, oakLeaf, pineTrunk) : makePine(x, z, i % 2 === 0 ? pineLeaf : pineLeafDark, pineTrunk))
  }
  return group
}

function makePine(x: number, z: number, leaf: THREE.Material, trunkMat: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const h = 10 + ((x * 7 + z) % 8)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, h * 0.35, 6), trunkMat)
  trunk.position.y = h * 0.16
  trunk.castShadow = true
  for (let i = 0; i < 3; i += 1) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.4 - i * 0.7, h * 0.38, 7), leaf)
    cone.position.y = h * 0.32 + i * h * 0.2
    cone.castShadow = true
    group.add(cone)
  }
  group.add(trunk)
  group.position.set(x, 0, z)
  return group
}

function makeOak(x: number, z: number, leaf: THREE.Material, trunkMat: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 4.2, 6), trunkMat)
  trunk.position.y = 2.1
  trunk.castShadow = true
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3.6, 0), leaf)
  crown.position.y = 6.2
  crown.castShadow = true
  group.add(trunk, crown)
  group.position.set(x, 0, z)
  return group
}

function makeNetting(): THREE.Group {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({
    color: '#d5ddd4',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  for (const x of [-62, 62]) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(760, 28), mat)
    net.position.set(x, 14, 340)
    net.rotation.y = Math.PI / 2
    group.add(net)
    for (let z = 20; z < 680; z += 40) {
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
    [-90, 680, 80, 30, far],
    [110, 700, 90, 34, far],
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
  // Positive bank is hyzer: right/away (+X) edge drops.
  disc.rotateZ((-bank * Math.PI) / 180)
  // Positive nose is nose-up: front/downrange (+Z) edge rises.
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
