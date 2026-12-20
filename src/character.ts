import * as THREE from 'three'
import type { Disc } from './discs.ts'

export type ThrowPose = {
  phase: 'idle' | 'reach' | 'pull' | 'follow'
  reach: number
  pull: number
  hyzerDeg: number
  noseDeg: number
  follow: number
}

type Joints = {
  root: THREE.Group
  hips: THREE.Group
  torso: THREE.Group
  head: THREE.Group
  leftThigh: THREE.Group
  leftShin: THREE.Group
  rightThigh: THREE.Group
  rightShin: THREE.Group
  leftUpper: THREE.Group
  leftFore: THREE.Group
  rightUpper: THREE.Group
  rightFore: THREE.Group
  rightHand: THREE.Group
  heldDisc: THREE.Group
}

const skin = new THREE.MeshLambertMaterial({ color: '#f0c7a4' })
const shirt = new THREE.MeshLambertMaterial({ color: '#f7f7f4' })
const collar = new THREE.MeshLambertMaterial({ color: '#d7dde6' })
const shorts = new THREE.MeshLambertMaterial({ color: '#8b9098' })
const shoe = new THREE.MeshBasicMaterial({ color: '#f7f7f5' })
const capMat = new THREE.MeshBasicMaterial({ color: '#1d3f78' })
const bagMat = new THREE.MeshLambertMaterial({ color: '#2a3344' })
const strapMat = new THREE.MeshLambertMaterial({ color: '#1a1f28' })

export function createGolfer(): { group: THREE.Group; joints: Joints; setDiscLook: (disc: Disc) => void } {
  const root = new THREE.Group()
  root.name = 'golfer'

  const hips = new THREE.Group()
  hips.position.y = 2.72
  root.add(hips)

  const pelvis = mesh(new THREE.BoxGeometry(0.95, 0.42, 0.55), shorts)
  hips.add(pelvis)

  const torso = new THREE.Group()
  torso.position.y = 0.28
  hips.add(torso)
  const chest = mesh(new THREE.BoxGeometry(1.12, 1.42, 0.62), shirt)
  chest.position.y = 0.78
  const collarBand = mesh(new THREE.BoxGeometry(0.78, 0.12, 0.64), collar)
  collarBand.position.set(0, 1.4, 0.02)
  torso.add(chest, collarBand)

  const bag = mesh(new THREE.BoxGeometry(0.34, 0.52, 0.18), bagMat)
  bag.position.set(0.42, 0.42, -0.38)
  const strap = mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), strapMat)
  strap.position.set(0.08, 0.9, -0.08)
  strap.rotation.z = -0.55
  torso.add(bag, strap)

  const head = new THREE.Group()
  head.position.y = 1.72
  torso.add(head)
  const skull = mesh(new THREE.SphereGeometry(0.4, 14, 12), skin)
  const cap = mesh(new THREE.SphereGeometry(0.43, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat)
  cap.position.y = 0.1
  const brim = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 14), capMat)
  brim.position.set(0, 0.02, 0.28)
  brim.scale.z = 0.72
  head.add(skull, cap, brim)

  const leftUpper = limb(0.16, 0.72, shirt)
  leftUpper.position.set(-0.68, 1.22, 0)
  const leftFore = limb(0.13, 0.66, skin)
  leftFore.position.y = -0.72
  leftUpper.add(leftFore)
  torso.add(leftUpper)

  const rightUpper = limb(0.16, 0.72, shirt)
  rightUpper.position.set(0.68, 1.22, 0)
  const rightFore = limb(0.13, 0.66, skin)
  rightFore.position.y = -0.72
  const rightHand = new THREE.Group()
  rightHand.position.y = -0.66
  const hand = mesh(new THREE.SphereGeometry(0.12, 8, 6), skin)
  rightHand.add(hand)
  const heldDisc = makeHeldDisc()
  heldDisc.position.set(0.02, -0.12, 0.16)
  heldDisc.rotation.set(1.15, 0.2, 0.1)
  rightHand.add(heldDisc)
  rightFore.add(rightHand)
  rightUpper.add(rightFore)
  torso.add(rightUpper)

  const leftThigh = limb(0.18, 0.78, shorts)
  leftThigh.position.set(-0.28, -0.1, 0)
  const leftShin = limb(0.14, 0.74, skin)
  leftShin.position.y = -0.78
  const leftFoot = mesh(new THREE.BoxGeometry(0.32, 0.18, 0.58), shoe)
  leftFoot.position.set(0, -0.82, 0.12)
  leftShin.add(leftFoot)
  leftThigh.add(leftShin)
  hips.add(leftThigh)

  const rightThigh = limb(0.18, 0.78, shorts)
  rightThigh.position.set(0.28, -0.1, 0)
  const rightShin = limb(0.14, 0.74, skin)
  rightShin.position.y = -0.78
  const rightFoot = mesh(new THREE.BoxGeometry(0.32, 0.18, 0.58), shoe)
  rightFoot.position.set(0, -0.82, 0.12)
  rightShin.add(rightFoot)
  rightThigh.add(rightShin)
  hips.add(rightThigh)

  const joints: Joints = {
    root,
    hips,
    torso,
    head,
    leftThigh,
    leftShin,
    rightThigh,
    rightShin,
    leftUpper,
    leftFore,
    rightUpper,
    rightFore,
    rightHand,
    heldDisc,
  }

  applyThrowPose(joints, { phase: 'idle', reach: 0, pull: 0, hyzerDeg: 0, noseDeg: 0, follow: 0 })

  return {
    group: root,
    joints,
    setDiscLook: (disc) => {
      const plate = heldDisc.getObjectByName('plate') as THREE.Mesh
      const rim = heldDisc.getObjectByName('rim') as THREE.Mesh
      ;(plate.material as THREE.MeshLambertMaterial).color.set(disc.color)
      ;(rim.material as THREE.MeshLambertMaterial).color.set(disc.rim)
    },
  }
}

export function applyThrowPose(joints: Joints, pose: ThrowPose): void {
  const reach = clamp(pose.reach, 0, 1.15)
  const pull = clamp(pose.pull, 0, 1)
  const follow = clamp(pose.follow, 0, 1)
  const hyzer = (pose.hyzerDeg * Math.PI) / 180

  joints.root.position.set(0, 0, -1.2 + reach * 2.4)
  joints.hips.rotation.set(0.06, 0, 0)
  joints.torso.rotation.set(0.12, 0, 0)
  joints.head.rotation.set(0, 0, 0)
  joints.leftUpper.rotation.set(0.15, 0, 0.18)
  joints.leftFore.rotation.set(-0.35, 0, 0)
  joints.rightUpper.rotation.set(0.35, 0, -0.22)
  joints.rightFore.rotation.set(-0.85, 0, 0)
  joints.rightHand.rotation.set(0, 0, 0)
  joints.leftThigh.rotation.set(0.08, 0, 0)
  joints.leftShin.rotation.set(0.05, 0, 0)
  joints.rightThigh.rotation.set(-0.04, 0, 0)
  joints.rightShin.rotation.set(0.04, 0, 0)
  joints.heldDisc.visible = pose.phase !== 'follow'
  joints.heldDisc.rotation.set((-pose.noseDeg * Math.PI) / 180, 0.2, (-pose.hyzerDeg * Math.PI) / 180)

  if (pose.phase === 'reach' || (pose.phase === 'pull' && pull < 0.02)) {
    const step = reach
    joints.hips.rotation.y = -0.55 * step
    joints.torso.rotation.y = -0.85 * step
    joints.torso.rotation.z = hyzer * 0.55
    joints.torso.rotation.x = 0.18 + step * 0.08
    joints.rightUpper.rotation.set(-0.4 - step * 0.9, -0.2 * step, -0.35 - step * 0.7)
    joints.rightFore.rotation.set(-0.2, 0, 0)
    joints.leftUpper.rotation.set(0.25, 0.2 * step, 0.35)
    joints.leftThigh.rotation.x = 0.2 + step * 0.35
    joints.leftThigh.rotation.y = -0.35 * step
    joints.leftShin.rotation.x = 0.15 + step * 0.2
    joints.rightThigh.rotation.x = -0.1 - step * 0.2
    joints.rightShin.rotation.x = 0.08 + step * 0.12
    joints.head.rotation.y = 0.35 * step
  }

  if (pose.phase === 'pull') {
    const u = pull
    joints.hips.rotation.y = lerp(-0.55, 0.45, u)
    joints.torso.rotation.y = lerp(-0.85, 0.7, u)
    joints.torso.rotation.z = hyzer * (1 - u * 0.7)
    joints.torso.rotation.x = lerp(0.26, 0.08, u)
    joints.rightUpper.rotation.set(lerp(-1.35, 0.15, u), lerp(-0.4, 0.55, u), lerp(-1.1, 0.15, u))
    joints.rightFore.rotation.set(lerp(-0.35, u > 0.72 ? -0.05 : -1.05, Math.min(1, u / 0.72)), 0, 0)
    joints.rightHand.rotation.x = u > 0.78 ? lerp(0.4, -0.15, (u - 0.78) / 0.22) : 0.35
    joints.leftUpper.rotation.set(lerp(0.2, 0.7, u), 0.2, 0.4)
    joints.rightThigh.rotation.x = lerp(-0.5, -0.05, u)
    joints.rightShin.rotation.x = lerp(0.35, 0.08, u)
    joints.leftThigh.rotation.set(lerp(0.7, -0.15, u), lerp(-0.7, 0.1, u), 0)
    joints.head.rotation.y = lerp(0.35, -0.15, u)
  }

  if (pose.phase === 'follow') {
    joints.heldDisc.visible = false
    joints.hips.rotation.y = lerp(0.45, 1.15, follow)
    joints.torso.rotation.y = lerp(0.7, 1.25, follow)
    joints.torso.rotation.x = 0.1
    joints.rightUpper.rotation.set(lerp(0.15, 0.9, follow), lerp(0.55, 1.1, follow), lerp(0.15, 0.8, follow))
    joints.rightFore.rotation.set(lerp(-0.05, -0.8, follow), 0, 0)
    joints.leftThigh.rotation.x = lerp(-0.15, 0.85, follow)
    joints.leftShin.rotation.x = lerp(0.2, 0.15, follow)
    joints.rightThigh.rotation.x = -0.05
    joints.head.rotation.y = -0.2
  }
}

function limb(radius: number, length: number, material: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  const bone = mesh(new THREE.CapsuleGeometry(radius, length - radius * 2, 4, 8), material)
  bone.position.y = -length / 2
  group.add(bone)
  return group
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material)
  item.castShadow = true
  item.receiveShadow = true
  return item
}

function makeHeldDisc(): THREE.Group {
  const group = new THREE.Group()
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20),
    new THREE.MeshLambertMaterial({ color: '#f4f1e6' }),
  )
  plate.name = 'plate'
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.4, 0.045, 6, 20),
    new THREE.MeshLambertMaterial({ color: '#d9d2c0' }),
  )
  rim.name = 'rim'
  rim.rotation.x = Math.PI / 2
  group.add(plate, rim)
  group.scale.setScalar(0.85)
  return group
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
