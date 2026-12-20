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
}

export function createGolfer(): {
  group: THREE.Group
  setDiscLook: (disc: Disc) => void
  setThrowPose: (pose: ThrowPose) => void
  update: (dt: number) => void
  playClip: (name: 'idle' | 'throw' | 'putt', time01?: number) => boolean
} {
  const group = new THREE.Group()
  group.name = 'golfer'
  let heldDisc: THREE.Object3D | null = null
  let mixer: THREE.AnimationMixer | null = null
  const clips = new Map<string, THREE.AnimationAction>()
  let activeClip = ''
  const bones = new Map<string, THREE.Bone>()
  const bind = new Map<string, THREE.Quaternion>()

  const loader = new GLTFLoader()
  loader.load(`${import.meta.env.BASE_URL}golfer.glb`, (gltf) => {
    const model = gltf.scene
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    group.add(model)
    heldDisc = model.getObjectByName('heldDisc') ?? null
    model.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        bones.set(child.name, child as THREE.Bone)
        bind.set(child.name, child.quaternion.clone())
      }
    })
    mixer = new THREE.AnimationMixer(model)
    for (const clip of gltf.animations) {
      const key = clip.name.trim().toLowerCase()
      if (key === 'idle' || key === 'throw' || key === 'putt') {
        clips.set(key, mixer.clipAction(clip))
      }
    }
  })

  const playClip = (name: 'idle' | 'throw' | 'putt', time01 = 0) => {
    const action = clips.get(name)
    if (!action || !mixer) return false
    if (activeClip !== name) {
      clips.forEach((item) => item.stop())
      action.reset().play()
      activeClip = name
    }
    action.paused = true
    action.time = Math.max(0, Math.min(1, time01)) * Math.max(0.001, action.getClip().duration)
    mixer.update(0)
    return true
  }

  const setThrowPose = (pose: ThrowPose) => {
    const clipName = pose.phase === 'idle' ? 'idle' : 'throw'
    const clipTime = pose.phase === 'idle' ? 0 : pose.phase === 'reach' ? pose.reach * 0.45 : pose.phase === 'pull' ? 0.45 + pose.pull * 0.35 : 0.8 + pose.follow * 0.2
    if (playClip(clipName, clipTime)) {
      if (heldDisc) heldDisc.visible = pose.phase !== 'follow'
      return
    }
    for (const [name, bone] of bones) {
      const rest = bind.get(name)
      if (rest) bone.quaternion.copy(rest)
    }
    const reach = clamp(pose.reach, 0, 1)
    const pull = clamp(pose.pull, 0, 1)
    const follow = clamp(pose.follow, 0, 1)
    if (pose.phase === 'reach' || pose.phase === 'pull') {
      const coil = pose.phase === 'reach' ? reach : 1 - pull
      turn('hips', 0, -0.9 * coil, 0)
      turn('spine', 0.1 * coil, -0.6 * coil, (pose.hyzerDeg * Math.PI) / 180 * 0.25)
      turn('upper_armR', -1.1 * coil, -0.3 * coil, -0.8 * coil)
      turn('forearmR', -0.2 * coil, 0, 0)
      turn('thighL', 0.55 * coil, -0.45 * coil, 0)
      turn('thighR', -0.25 * coil, 0, 0)
    }
    if (pose.phase === 'pull') {
      turn('upper_armR', 0.8 * pull, 0.7 * pull, 0.4 * pull)
      turn('forearmR', -0.8 * (1 - pull), 0, 0)
      turn('hips', 0, 0.8 * pull, 0)
    }
    if (pose.phase === 'follow') {
      turn('hips', 0, 1.1 * follow, 0)
      turn('spine', 0, 0.6 * follow, 0)
      turn('upper_armR', 0.7 * follow, 1.0 * follow, 0.8 * follow)
      turn('thighL', 0.8 * follow, 0, 0)
    }
    group.rotation.z = (pose.hyzerDeg * Math.PI) / 180 * 0.12
    if (heldDisc) heldDisc.visible = pose.phase !== 'follow'
  }

  const turn = (name: string, x: number, y: number, z: number) => {
    const bone = bones.get(name) ?? bones.get(name.replace('R', '.R').replace('L', '.L'))
    if (!bone) return
    bone.rotateX(x)
    bone.rotateY(y)
    bone.rotateZ(z)
  }

  return {
    group,
    setDiscLook: (disc) => {
      if (!heldDisc) return
      heldDisc.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const material = child.material
          if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial) {
            material.color.set(disc.color)
          }
        }
      })
    },
    setThrowPose,
    update: () => {
      mixer?.update(0)
    },
    playClip,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
