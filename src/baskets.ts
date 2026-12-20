import * as THREE from 'three'

const metal = new THREE.MeshLambertMaterial({ color: '#d5dbe0' })
const metalDark = new THREE.MeshLambertMaterial({ color: '#9aa3aa' })
const bandMat = new THREE.MeshLambertMaterial({ color: '#f0c14a' })
const trayMat = new THREE.MeshLambertMaterial({ color: '#c5ced4' })

export function makeChainBasket(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'basket'

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 10), metal)
  pole.position.y = 2.3
  pole.castShadow = true

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.82, 0.55, 16), trayMat)
  tray.position.y = 2.15
  tray.castShadow = true

  const trayRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 6, 18), metalDark)
  trayRim.rotation.x = Math.PI / 2
  trayRim.position.y = 2.42

  const band = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.07, 8, 20), bandMat)
  band.rotation.x = Math.PI / 2
  band.position.y = 3.42
  band.castShadow = true

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 8), bandMat)
  crown.position.y = 4.55

  group.add(pole, tray, trayRim, band, crown)

  const chains = new THREE.Group()
  chains.name = 'chains'
  for (let ring = 0; ring < 2; ring += 1) {
    const count = ring === 0 ? 10 : 14
    const radius = ring === 0 ? 0.42 : 0.95
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 4), metal)
      chain.position.set(Math.cos(angle) * radius, 2.82, Math.sin(angle) * radius)
      chain.rotation.z = Math.sin(angle) * 0.08
      chain.rotation.x = Math.cos(angle) * 0.08
      chains.add(chain)
    }
  }
  group.add(chains)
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
  sprite.position.y = 5.8
  return sprite
}

export function rattleChains(basket: THREE.Object3D, amount: number): void {
  const chains = basket.getObjectByName('chains')
  if (!chains) return
  chains.rotation.y = Math.sin(amount * 28) * 0.18
  chains.rotation.z = Math.cos(amount * 22) * 0.08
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
