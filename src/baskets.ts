import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

let basketTemplate: THREE.Object3D | null = null
const pending: THREE.Group[] = []

export function loadBasketModel(): void {
  const loader = new GLTFLoader()
  loader.load(`${import.meta.env.BASE_URL}basket.glb`, (gltf) => {
    basketTemplate = gltf.scene
    basketTemplate.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    for (const group of pending) attachBasket(group)
    pending.length = 0
  })
}

function attachBasket(group: THREE.Group): void {
  if (!basketTemplate) return
  const model = basketTemplate.clone(true)
  model.name = 'basketModel'
  group.add(model)
}

export function makeChainBasket(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'basket'
  if (basketTemplate) attachBasket(group)
  else pending.push(group)
  return group
}

export function makeDistanceLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgba(28, 36, 24, 0.72)'
  roundRect(ctx, 16, 16, 224, 64, 18)
  ctx.fill()
  ctx.fillStyle = '#fff8ea'
  ctx.font = 'bold 42px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 128, 50)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  sprite.scale.set(4.6, 1.7, 1)
  sprite.position.y = 6.2
  return sprite
}

export function rattleChains(basket: THREE.Object3D, amount: number): void {
  const model = basket.getObjectByName('basketModel')
  if (!model) return
  model.rotation.z = Math.sin(amount * 28) * 0.04
  model.rotation.x = Math.cos(amount * 22) * 0.03
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
