import * as THREE from 'three'
import { addOfficeFurniture } from './addOfficeFurniture'

export const FLOOR_HEIGHT = 2.65

type AxisValues = [number, number, number]
type FloorHighlight = 'idle' | 'hovered' | 'selected'

const edgeLooks = {
  idle: { color: 0x557086, emissive: 0x355568, intensity: 0.32 },
  hovered: { color: 0xd1dce3, emissive: 0x9fb9cd, intensity: 0.52 },
  selected: { color: 0xe2bc7b, emissive: 0xefb76d, intensity: 0.92 },
}

export function createFloor() {
  const group = new THREE.Group()
  const width = 11
  const depth = 6
  const wallHeight = FLOOR_HEIGHT - 0.24
  const back = -2.86
  const west = -5.36

  const concrete = new THREE.MeshStandardMaterial({ color: 0x172331, roughness: 0.72 })
  const stone = new THREE.MeshStandardMaterial({ color: 0x38434f, roughness: 0.81 })
  const joints = new THREE.MeshStandardMaterial({ color: 0x4a5760, roughness: 0.95 })
  const frame = new THREE.MeshStandardMaterial({ color: 0x253443, roughness: 0.46, metalness: 0.22 })
  const brushedMetal = new THREE.MeshStandardMaterial({ color: 0x536471, roughness: 0.45, metalness: 0.4 })
  const elevatorDoors = brushedMetal.clone()
  const recess = new THREE.MeshStandardMaterial({ color: 0x101a24, roughness: 0.87 })
  const brass = new THREE.MeshStandardMaterial({ color: 0x9c744b, roughness: 0.5, metalness: 0.38 })
  const edge = new THREE.MeshStandardMaterial()
  const warmLight = new THREE.MeshBasicMaterial({ color: 0xe2bc7b, toneMapped: false })
  const glass = new THREE.MeshStandardMaterial({
    color: 0x597c99,
    emissive: 0x203f58,
    emissiveIntensity: 0.4,
    roughness: 0.35,
    metalness: 0.18,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  })
  let currentHighlight: FloorHighlight | undefined
  let contextScale = 1
  const finishes = [concrete, stone, joints, frame, brushedMetal, elevatorDoors, recess, brass, warmLight, glass]
    .map((material) => ({ material, color: material.color.clone() }))

  const boxesByMaterial = new Map<THREE.Material, { size: AxisValues; position: AxisValues }[]>()

  function box(size: AxisValues, position: AxisValues, material: THREE.Material) {
    let boxes = boxesByMaterial.get(material)
    if (!boxes) {
      boxes = []
      boxesByMaterial.set(material, boxes)
    }
    boxes.push({ size, position })
  }

  // 同材质的零件复用一个立方体网格，高楼层也能保留建筑细节。
  function addBoxes() {
    const cube = new THREE.BoxGeometry(1, 1, 1)
    const transform = new THREE.Matrix4()
    for (const [material, boxes] of boxesByMaterial) {
      const instances = new THREE.InstancedMesh(cube, material, boxes.length)
      boxes.forEach(({ size, position }, index) => {
        transform.makeScale(...size).setPosition(...position)
        instances.setMatrixAt(index, transform)
      })
      instances.instanceMatrix.needsUpdate = true
      instances.castShadow = material === concrete || material === frame
      instances.receiveShadow = !material.transparent
      if (material === elevatorDoors) instances.userData.action = 'floor-directory'
      group.add(instances)
    }
  }

  // 沿楼板平面画出切角，再向上挤出厚度。楼板上表面始终在局部 y = 0。
  function slab(w: number, d: number, y: number, thickness: number, material: THREE.Material) {
    const x = w / 2
    const z = d / 2
    const chamfer = 0.2
    const outline = new THREE.Shape()
    outline.moveTo(-x + chamfer, -z)
    outline.lineTo(x - chamfer, -z)
    outline.lineTo(x, -z + chamfer)
    outline.lineTo(x, z - chamfer)
    outline.lineTo(x - chamfer, z)
    outline.lineTo(-x + chamfer, z)
    outline.lineTo(-x, z - chamfer)
    outline.lineTo(-x, -z + chamfer)
    outline.closePath()
    const geometry = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false })
    geometry.rotateX(-Math.PI / 2)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    mesh.castShadow = material === concrete
    mesh.receiveShadow = true
    group.add(mesh)
  }

  slab(width - 0.15, depth - 0.15, -0.26, 0.11, recess)
  slab(width, depth, -0.17, 0.125, concrete)
  slab(width - 0.04, depth - 0.04, -0.045, 0.045, stone)

  for (let column = -4; column <= 4; column++) {
    box([0.012, 0.003, 5.49], [column * 1.17, 0.001, 0], joints)
  }
  for (const row of [-1.47, 0, 1.47]) {
    box([10.45, 0.003, 0.012], [0, 0.001, row], joints)
  }
  for (const x of [-4.6, 4.6]) {
    box([0.027, 0.004, 4.73], [x, 0.002, 0.12], brass)
  }
  box([10.56, 0.048, 0.024], [0, -0.095, 3.0], edge)
  box([0.024, 0.048, 5.56], [5.5, -0.095, 0], edge)

  // 幕墙在后方及左侧，另外两侧留出镜头和室内活动空间。
  function windowWall(axis: 'x' | 'z', start: number, end: number, count: number, fixed: number) {
    const alongX = axis === 'x'
    const position = (along: number, y: number): AxisValues => alongX ? [along, y, fixed] : [fixed, y, along]
    const size = (span: number, h: number, thickness: number): AxisValues => (
      alongX ? [span, h, thickness] : [thickness, h, span]
    )
    const length = end - start
    const middle = (start + end) / 2
    const sill = 0.35
    const windowHeight = wallHeight - sill - 0.15
    const windowCenter = sill + windowHeight / 2
    const paneWidth = length / count

    box(size(length, sill, 0.19), position(middle, sill / 2), concrete)
    box(size(length, 0.055, 0.23), position(middle, sill + 0.02), brushedMetal)
    box(size(length, 0.17, 0.23), position(middle, wallHeight - 0.075), frame)
    for (let index = 0; index < count; index++) {
      const left = start + index * paneWidth
      box(size(paneWidth - 0.085, windowHeight, 0.026), position(left + paneWidth / 2, windowCenter), glass)
      box(size(0.061, windowHeight, 0.15), position(left, windowCenter), frame)
    }
    box(size(0.061, windowHeight, 0.15), position(end, windowCenter), frame)
  }

  windowWall('x', -2.01, 5.22, 5, back)
  windowWall('z', -2.69, 2.63, 4, west)

  // 电梯井和外侧立柱沿整栋楼延续，楼板仍保持逐层可见。
  box([3.42, wallHeight, 0.31], [-3.72, wallHeight / 2, back + 0.015], frame)
  box([0.31, FLOOR_HEIGHT, 0.34], [west, wallHeight - FLOOR_HEIGHT / 2, 2.68], concrete)
  box([0.31, FLOOR_HEIGHT, 0.34], [5.26, wallHeight - FLOOR_HEIGHT / 2, back], concrete)
  box([0.108, wallHeight, 0.108], [5.32, wallHeight / 2, 2.68], frame)
  box([10.58, 0.068, 0.09], [0, wallHeight - 0.04, 2.68], frame)
  box([0.09, 0.068, 5.53], [5.32, wallHeight - 0.04, -0.05], frame)

  const doorX = -3.74
  const doorZ = back + 0.192
  box([2.04, 2.12, 0.07], [doorX, 1.06, doorZ], recess)
  for (const offset of [-0.42, 0.42]) {
    box([0.82, 1.94, 0.055], [doorX + offset, 0.998, doorZ + 0.04], elevatorDoors)
  }
  for (const offset of [-0.97, 0.97]) {
    box([0.024, 2.035, 0.023], [doorX + offset, 1.04, doorZ + 0.048], brass)
  }
  box([1.95, 0.025, 0.036], [doorX, 2.058, doorZ + 0.05], brass)
  box([0.112, 0.229, 0.032], [doorX + 1.2, 1.13, doorZ + 0.004], recess)
  box([0.037, 0.024, 0.012], [doorX + 1.2, 1.15, doorZ + 0.027], warmLight)
  for (const offset of [-1.38, 1.38]) {
    box([0.026, 1.53, 0.018], [doorX + offset, 1.18, doorZ + 0.006], warmLight)
  }

  // 从后侧伸出的两根照明导轨保留楼板上方的开放感。
  for (const x of [-1.19, 3.83]) {
    box([0.108, 0.08, 3.15], [x, 2.31, -1.21], frame)
    box([0.042, 0.02, 2.98], [x, 2.265, -1.18], warmLight)
  }

  function setHighlight(state: FloorHighlight, time = 0) {
    const appearance = edgeLooks[state]
    if (state !== currentHighlight) {
      edge.color.setHex(appearance.color).multiplyScalar(contextScale)
      edge.emissive.setHex(appearance.emissive).multiplyScalar(contextScale)
      currentHighlight = state
    }
    edge.emissiveIntensity = appearance.intensity + (state === 'selected' ? Math.sin(time * 2.1) * 0.04 : 0)
  }

  function setContext(context: boolean) {
    const scale = context ? 0.32 : 1
    if (contextScale === scale) return

    contextScale = scale
    for (const { material, color } of finishes) material.color.copy(color).multiplyScalar(scale)
    glass.emissiveIntensity = 0.4 * scale
    currentHighlight = undefined
  }

  addBoxes()
  addOfficeFurniture(group)
  setHighlight('idle')

  return { group, setHighlight, setContext }
}
