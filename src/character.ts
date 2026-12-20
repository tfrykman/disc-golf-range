import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Disc } from './discs.ts'

export type ThrowPose = {
  phase: 'idle' | 'reach' | 'pull' | 'follow'
  reach: number
  pull: number
  hyzerDeg: number
  noseDeg: number
  follow: number
  putt?: boolean
}

const MODEL_SCALE = 3.28
const RELEASE_FRAME = 13
const RELEASE_CLIP_FRAMES = 45
// Frame 15 is the right-hand backhand finish, arm straight at the target.
// Later ThrowRelease frames rotate that arm around the body and swing the left arm with it.
const FOLLOW_FRAME = 15
const PUTT_RELEASE_FRAME = 33
const PUTT_CLIP_FRAMES = 60

export function createGolfer(): {
  group: THREE.Group
  setDiscLook: (disc: Disc) => void
  setThrowPose: (pose: ThrowPose) => void
  update: (dt: number) => void
} {
  const group = new THREE.Group()
  group.name = 'golfer'
  let heldDisc: THREE.Object3D | null = null
  let mixer: THREE.AnimationMixer | null = null
  const clips = new Map<string, THREE.AnimationAction>()
  let activeClip = ''
  let pose: ThrowPose = { phase: 'idle', reach: 0, pull: 0, hyzerDeg: 0, noseDeg: 0, follow: 0 }
  let releaseTime = 0
  let discLook: Disc | null = null
  let root: THREE.Object3D | null = null

  const loader = new GLTFLoader()
  loader.load(`${import.meta.env.BASE_URL}golfer.glb`, (gltf) => {
    const model = gltf.scene
    model.scale.setScalar(MODEL_SCALE)
    // Blender +Y forward exports to glTF -Z; the tee camera looks down +Z, so turn the golfer to face the fairway.
    model.rotation.y = Math.PI
    model.traverse((child) => {
      if (child.name === 'Icosphere') child.visible = false
      // Bags and carts are never on the character while throwing.
      if (child.name === 'CrossbodyStrap' || child.name.startsWith('SlingDisc_')) child.visible = false
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial) {
            material.roughness = Math.min(material.roughness, 0.62)
            material.metalness = 0
          }
        }
      }
    })
    group.add(model)
    heldDisc = model.getObjectByName('HeldDisc') ?? model.getObjectByName('heldDisc') ?? null
    root = model.getObjectByName('Root') ?? null
    if (discLook) paintDisc(discLook)
    mixer = new THREE.AnimationMixer(model)
    for (const clip of gltf.animations) {
      const key = clip.name.split('_')[0]
      clips.set(key, mixer.clipAction(clip))
    }
  })

  const paintDisc = (disc: Disc) => {
    if (!heldDisc) return
    heldDisc.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial) {
          material.color.set(disc.color)
        }
      }
    })
  }

  const flipTurn = (amount: number) => {
    if (!root || amount <= 0) return
    const euler = new THREE.Euler().setFromQuaternion(root.quaternion, 'YXZ')
    euler.y *= 1 - 2 * amount
    root.quaternion.setFromEuler(euler)
    root.updateMatrixWorld(true)
  }

  const actionFor = (name: string) => clips.get(name) ?? null

  const play = (name: string, time: number | null, loop: boolean) => {
    const action = actionFor(name)
    if (!action || !mixer) return
    if (activeClip !== name) {
      clips.forEach((item) => item.stop())
      action.reset()
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1)
      action.clampWhenFinished = !loop
      action.play()
      activeClip = name
    }
    if (time === null) {
      action.paused = false
    } else {
      action.paused = true
      action.time = Math.max(0, Math.min(action.getClip().duration, time))
      mixer.update(0)
    }
  }

  const setThrowPose = (next: ThrowPose) => {
    if (next.phase === 'follow' && pose.phase !== 'follow') releaseTime = 0
    pose = next
    applyPose(0)
  }

  const applyPose = (dt: number) => {
    if (!mixer) return
    const putt = Boolean(pose.putt)
    if (pose.phase === 'idle') {
      play('Idle', null, true)
      if (heldDisc) heldDisc.visible = true
    } else if (pose.phase === 'reach' || pose.phase === 'pull') {
      if (putt) {
        const clip = actionFor('Putt')
        const duration = clip?.getClip().duration ?? 1
        const u = pose.phase === 'reach' ? pose.reach * 0.45 : 0.45 + pose.pull * 0.2
        play('Putt', duration * Math.min(0.7, u), false)
      } else {
        const clip = actionFor('ThrowRunUp')
        const duration = clip?.getClip().duration ?? 1
        const u = pose.phase === 'reach' ? clamp(pose.reach, 0, 1) : 1
        play('ThrowRunUp', duration * u, false)
      }
      if (heldDisc) heldDisc.visible = true
      if (!putt) flipTurn(1)
    } else if (pose.phase === 'follow') {
      releaseTime += dt
      if (putt) {
        const clip = actionFor('Putt')
        const duration = clip?.getClip().duration ?? 1
        const puttReleaseAt = duration * (PUTT_RELEASE_FRAME / PUTT_CLIP_FRAMES)
        // Hold the putt finish. Later frames drop the arm and swing it behind the body.
        play('Putt', puttReleaseAt, false)
        // The flying disc appears at launch, so the hand disc leaves with it.
        if (heldDisc) heldDisc.visible = false
      } else {
        const clip = actionFor('ThrowRelease')
        const duration = clip?.getClip().duration ?? 1
        const releaseAt = duration * (RELEASE_FRAME / RELEASE_CLIP_FRAMES)
        const followAt = duration * (FOLLOW_FRAME / RELEASE_CLIP_FRAMES)
        // Play through the finish toward the target, then hold. Do not play the wrap.
        play('ThrowRelease', Math.min(followAt, releaseTime), false)
        if (heldDisc) heldDisc.visible = false
        // Reachback starts turned the RHBH way, then the release opens back toward the target.
        flipTurn(clamp(1 - releaseTime / Math.max(0.001, releaseAt), 0, 1))
      }
    }
    if (pose.phase === 'idle') mixer.update(dt)
  }

  return {
    group,
    setDiscLook: (disc) => {
      discLook = disc
      paintDisc(disc)
    },
    setThrowPose,
    update: (dt) => {
      if (pose.phase === 'idle') mixer?.update(dt)
      else if (pose.phase === 'follow') applyPose(dt)
    },
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
