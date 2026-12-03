import * as THREE from 'three'
import { ELEVATOR_X, FLOOR_DEPTH, FLOOR_HEIGHT, FLOOR_WIDTH } from './floorDimensions'

const FLOOR_RADIUS = Math.hypot(FLOOR_WIDTH, FLOOR_DEPTH) / 2

export class TowerEnvironment {
  private readonly keyLight: THREE.DirectionalLight
  private readonly roof: THREE.Group
  private readonly skyline: THREE.Group

  constructor(scene: THREE.Scene) {
    scene.add(new THREE.HemisphereLight(0xc8d8f3, 0x252948, 1.89))
    this.keyLight = new THREE.DirectionalLight(0xf8e8d6, 2.65)
    this.keyLight.position.set(11, 20, 12)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(1536, 1536)
    this.keyLight.shadow.normalBias = 0.023
    this.keyLight.shadow.bias = -0.0002
    this.keyLight.shadow.autoUpdate = false
    scene.add(this.keyLight, this.keyLight.target)

    const fill = new THREE.DirectionalLight(0x9bb9f0, 1.13)
    fill.position.set(-8, 10, -8)
    this.skyline = createSkyline()
    scene.add(fill, this.skyline, ...createFoundation())
    this.roof = createRoof()
    scene.add(this.roof)
  }

  setHeight(height: number) {
    this.roof.position.y = height - 0.16
  }

  setVisibility(whole: boolean, activeLevel: number, towerHeight: number) {
    this.roof.visible = whole && towerHeight > 0
    this.skyline.visible = !whole

    const lightCenter = whole ? towerHeight / 2 : activeLevel * FLOOR_HEIGHT + 1
    this.keyLight.position.y = lightCenter + 20
    this.keyLight.target.position.y = lightCenter

    const camera = this.keyLight.shadow.camera
    const shadowSize = whole ? towerHeight * 0.54 + FLOOR_RADIUS : FLOOR_RADIUS + FLOOR_HEIGHT
    camera.left = -shadowSize
    camera.right = shadowSize
    camera.top = shadowSize
    camera.bottom = -shadowSize
    camera.far = whole ? towerHeight + 60 : 48
    camera.updateProjectionMatrix()
    this.invalidateShadows()
  }

  invalidateShadows() {
    this.keyLight.shadow.needsUpdate = true
  }

  dispose() {
    this.keyLight.shadow.dispose()
  }
}

function createFoundation() {
  const groundSize = FLOOR_RADIUS * 8.6
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), new THREE.ShadowMaterial({ opacity: 0.18 }))
  shadow.position.y = -0.69
  shadow.rotation.x = -Math.PI / 2
  shadow.receiveShadow = true

  const material = new THREE.MeshStandardMaterial({ color: 0x1d2835, roughness: 0.82 })
  const stage = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_WIDTH + 0.85, 0.26, FLOOR_DEPTH + 0.71), material)
  stage.position.y = -0.375
  stage.receiveShadow = true
  stage.castShadow = true
  const footing = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_WIDTH + 1.8, 0.22, FLOOR_DEPTH + 1.36), material)
  footing.position.y = -0.63
  footing.receiveShadow = true
  return [shadow, stage, footing]
}

function createRoof() {
  const roof = new THREE.Group()
  roof.visible = false
  const material = new THREE.MeshStandardMaterial({ color: 0x28323d, roughness: 0.72 })
  const deck = new THREE.Mesh(new THREE.BoxGeometry(FLOOR_WIDTH + 0.36, 0.22, FLOOR_DEPTH + 0.29), material)
  deck.position.y = 0.11
  deck.castShadow = true
  deck.receiveShadow = true
  const core = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.79, 2.0), material)
  core.position.set(ELEVATOR_X, 0.61, -FLOOR_DEPTH / 2 + 1.54)
  core.castShadow = true
  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(FLOOR_WIDTH + 0.18, 0.034, 0.051),
    new THREE.MeshStandardMaterial({ color: 0xb5966e, emissive: 0x65482d, emissiveIntensity: 0.74 }),
  )
  crown.position.set(0, 0.18, FLOOR_DEPTH / 2 + 0.15)

  return roof.add(deck, core, crown)
}

function createSkyline() {
  // 低对比度的远景提供楼层高度参照。它先绘制且不写入深度，旋转时也挡不住主体。
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  const material = new THREE.MeshBasicMaterial({ depthWrite: false, toneMapped: false })
  const facade = new THREE.InstancedMesh(geometry, material, 36)
  const windows = new THREE.InstancedMesh(geometry, material, 108)
  facade.renderOrder = -8
  windows.renderOrder = -7
  const instance = new THREE.Object3D()
  const color = new THREE.Color()

  for (let index = 0; index < facade.count; index++) {
    const ring = Math.floor(index / 18)
    const angle = index * 2.39996 + 0.3
    const radius = 104 + ring * 69 + (index * 19 % 43)
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const height = 10 + (index * 23 % 43)
    const width = 5 + (index * 11 % 9)
    const depth = 5 + (index * 7 % 8)
    instance.position.set(x, height / 2 - 1.3, z)
    instance.scale.set(width, height, depth)
    instance.updateMatrix()
    facade.setMatrixAt(index, instance.matrix)
    facade.setColorAt(index, color.setHex(index % 3 === 0 ? 0x131b27 : ring === 0 ? 0x0d1520 : 0x101825))

    for (let row = 0; row < 3; row++) {
      const windowIndex = index * 3 + row
      instance.position.set(x, height * (0.4 + row * 0.16), z)
      instance.scale.set(width + 0.025, 0.11, depth + 0.025)
      instance.updateMatrix()
      windows.setMatrixAt(windowIndex, instance.matrix)
      windows.setColorAt(windowIndex, color.setHex((index + row) % 4 === 0 ? 0x1e211f : 0x192332))
    }
  }

  return new THREE.Group().add(facade, windows)
}
