import * as THREE from 'three'
import type { OfficeTeam } from '../tower/officeFloor'
import { disposeObjects } from './disposeObjects'
import { ELEVATOR_X, FLOOR_DEPTH, FLOOR_HEIGHT, FLOOR_WIDTH } from './floorDimensions'
import { createSharedSpaces } from './sharedSpaces/createSharedSpaces'
import { createWorkstation } from './workstations/createWorkstation'
import { getOfficeSlot, type OfficeSlot } from './workstations/officeSlots'

type AxisValues = [number, number, number]
type FloorHighlight = 'idle' | 'hovered' | 'selected'

const edgeLooks = {
  idle: { color: 0x557086, emissive: 0x355568, intensity: 0.32 },
  hovered: { color: 0xf0ce88, emissive: 0xf5b962, intensity: 1.14 },
  selected: { color: 0xe2bc7b, emissive: 0xefb76d, intensity: 0.92 },
}
const HIGHLIGHT_DURATION = 0.4

export function createFloor() {
  const group = new THREE.Group()
  let sharedSpaces: ReturnType<typeof createSharedSpaces> | null = null
  let plaque: ReturnType<typeof createTeamPlaque> | null = null
  let teamName: string | null = null
  let reveal = 1
  const workstations = new Map<number, ReturnType<typeof createWorkstation>>()
  const vacantGuide = createDashedGuide(roundedSlabOutline(FLOOR_WIDTH - 0.78, FLOOR_DEPTH - 0.78), 0.41, 0.65)
  const slotGuide = createSlotGuide()
  group.add(vacantGuide, slotGuide)
  const halfWidth = FLOOR_WIDTH / 2
  const halfDepth = FLOOR_DEPTH / 2
  const wallHeight = FLOOR_HEIGHT - 0.24
  const back = -halfDepth + 0.14
  const west = -halfWidth + 0.14
  const east = halfWidth - 0.28
  const front = halfDepth - 0.31
  const elevatorBay = 3.42

  const concrete = new THREE.MeshStandardMaterial({ color: 0x172331, roughness: 0.72 })
  const stone = new THREE.MeshStandardMaterial({ color: 0x38434f, roughness: 0.81 })
  const joints = new THREE.MeshStandardMaterial({ color: 0x424d57, roughness: 0.95 })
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
  let contextScale = 1
  let highlightState: FloorHighlight = 'idle'
  let highlightRemaining = HIGHLIGHT_DURATION
  const targetEdgeColor = new THREE.Color()
  const targetEmissive = new THREE.Color()
  const finishes = [concrete, stone, joints, frame, brushedMetal, elevatorDoors, recess, brass, warmLight, glass]
    .map((material) => ({ material, color: material.color.clone() }))

  const boxesByMaterial = new Map<THREE.Material, { size: AxisValues; position: AxisValues; yaw: number }[]>()

  function box(size: AxisValues, position: AxisValues, material: THREE.Material, yaw = 0) {
    let boxes = boxesByMaterial.get(material)
    if (!boxes) {
      boxes = []
      boxesByMaterial.set(material, boxes)
    }
    boxes.push({ size, position, yaw })
  }

  // 同材质的零件复用一个立方体网格，高楼层也能保留建筑细节。
  function addBoxes() {
    const cube = new THREE.BoxGeometry(1, 1, 1)
    const transform = new THREE.Matrix4()
    const scale = new THREE.Vector3()
    for (const [material, boxes] of boxesByMaterial) {
      const instances = new THREE.InstancedMesh(cube, material, boxes.length)
      boxes.forEach(({ size, position, yaw }, index) => {
        transform.makeRotationY(yaw).scale(scale.set(...size)).setPosition(...position)
        instances.setMatrixAt(index, transform)
      })
      instances.instanceMatrix.needsUpdate = true
      instances.castShadow = material === concrete || material === frame
      instances.receiveShadow = !material.transparent
      if (material === elevatorDoors) instances.userData.action = 'floor-directory'
      group.add(instances)
    }
  }

  // 连续圆角贯穿各层的楼板和金属边带。楼板上表面在局部 y = 0。
  function slab(w: number, d: number, y: number, thickness: number, material: THREE.Material) {
    const outline = roundedSlabOutline(w, d)
    const geometry = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, curveSegments: 6 })
    geometry.rotateX(-Math.PI / 2)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.y = y
    mesh.castShadow = material === concrete
    mesh.receiveShadow = true
    group.add(mesh)
  }

  slab(FLOOR_WIDTH - 0.18, FLOOR_DEPTH - 0.18, -0.26, 0.11, recess)
  slab(FLOOR_WIDTH, FLOOR_DEPTH, -0.17, 0.125, concrete)
  slab(FLOOR_WIDTH + 0.024, FLOOR_DEPTH + 0.024, -0.13, 0.045, edge)
  slab(FLOOR_WIDTH - 0.04, FLOOR_DEPTH - 0.04, -0.045, 0.045, stone)

  const tilePitch = 1.65
  const columns = Math.floor((halfWidth - 0.6) / tilePitch)
  const rows = Math.floor((halfDepth - 0.6) / tilePitch)
  for (let column = -columns; column <= columns; column++) {
    box([0.012, 0.003, FLOOR_DEPTH - 0.92], [column * tilePitch, 0.001, 0], joints)
  }
  for (let row = -rows; row <= rows; row++) {
    box([FLOOR_WIDTH - 0.92, 0.003, 0.012], [0, 0.001, row * tilePitch], joints)
  }

  // 幕墙在后方及左侧，另外两侧留出镜头和室内活动空间。
  function windowWall(axis: 'x' | 'z', start: number, end: number, fixed: number) {
    const alongX = axis === 'x'
    const position = (along: number, y: number): AxisValues => alongX ? [along, y, fixed] : [fixed, y, along]
    const size = (span: number, h: number, thickness: number): AxisValues => (
      alongX ? [span, h, thickness] : [thickness, h, span]
    )
    const length = end - start
    const middle = (start + end) / 2
    const count = Math.ceil(length / 1.6)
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

  const westStart = -halfDepth + 0.58
  const westEnd = front - 0.16
  windowWall('x', ELEVATOR_X + elevatorBay / 2, east, back)
  windowWall('z', westStart, westEnd, west)

  const bayLeft = ELEVATOR_X - elevatorBay / 2
  const cornerRun = bayLeft - west
  const cornerRise = westStart - back
  box(
    [Math.hypot(cornerRun, cornerRise), wallHeight, 0.16],
    [(bayLeft + west) / 2, wallHeight / 2, (back + westStart) / 2],
    frame,
    Math.atan2(cornerRise, cornerRun),
  )

  // 电梯井和外侧立柱沿整栋楼延续，楼板仍保持逐层可见。
  const westPost = west + 0.15
  const postY = wallHeight - FLOOR_HEIGHT / 2
  box([elevatorBay, wallHeight, 0.31], [ELEVATOR_X, wallHeight / 2, back + 0.015], frame)
  box([0.31, FLOOR_HEIGHT, 0.34], [westPost, postY, westEnd], concrete)
  box([0.31, FLOOR_HEIGHT, 0.34], [east, postY, back + 0.29], concrete)
  box([0.13, wallHeight, 0.13], [east, wallHeight / 2, front], frame)
  box([east - westPost, 0.068, 0.09], [(east + westPost) / 2, wallHeight - 0.04, front], frame)
  box([0.09, 0.068, front - back], [east, wallHeight - 0.04, (front + back) / 2], frame)

  const doorX = ELEVATOR_X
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

  // 照明导轨从公共区一侧伸向内场，把靠外的办公区留在开阔视野中。
  for (const [x, span] of [[-4.30, 3.20], [0.80, 4.15], [6.20, 3.75]]) {
    const z = back + span / 2 + 0.035
    box([0.108, 0.08, span], [x, 2.31, z], frame)
    box([0.042, 0.02, span - 0.17], [x, 2.265, z + 0.03], warmLight)
  }

  function setHighlight(state: FloorHighlight, deltaSeconds: number, reducedMotion: boolean) {
    if (state !== highlightState) {
      highlightState = state
      highlightRemaining = HIGHLIGHT_DURATION
    }
    if (highlightRemaining === 0) return false

    highlightRemaining = reducedMotion ? 0 : Math.max(0, highlightRemaining - deltaSeconds)
    const appearance = edgeLooks[state]
    const scale = state === 'hovered' ? 1 : contextScale
    const blend = highlightRemaining === 0 ? 1 : 1 - Math.exp(-18 * deltaSeconds)
    edge.color.lerp(targetEdgeColor.setHex(appearance.color).multiplyScalar(scale), blend)
    edge.emissive.lerp(targetEmissive.setHex(appearance.emissive).multiplyScalar(scale), blend)
    edge.emissiveIntensity = THREE.MathUtils.lerp(edge.emissiveIntensity, appearance.intensity, blend)
    return highlightRemaining > 0
  }

  function setContext(context: boolean) {
    const scale = context ? 0.32 : 1
    if (contextScale === scale) return

    contextScale = scale
    if (highlightState !== 'hovered') highlightRemaining = HIGHLIGHT_DURATION
    for (const { material, color } of finishes) material.color.copy(color).multiplyScalar(scale)
    glass.emissiveIntensity = 0.4 * scale
    updateReveal()
    for (const workstation of workstations.values()) workstation.setContextScale(scale)
  }

  function updateReveal() {
    const brightness = THREE.MathUtils.lerp(0.40, 1, 1 - (1 - reveal) ** 3)
    sharedSpaces?.setContextScale(contextScale * brightness)
    if (plaque) {
      plaque.material.opacity = reveal
      plaque.material.color.setScalar(brightness * contextScale)
    }
  }

  function remove(object: THREE.Object3D) {
    object.removeFromParent()
    disposeObjects(object)
  }

  function setTeam(team: OfficeTeam | null, reducedMotion: boolean) {
    if (!team) {
      if (sharedSpaces) remove(sharedSpaces.group)
      if (plaque) remove(plaque)
      for (const model of workstations.values()) remove(model.group)
      sharedSpaces = null
      plaque = null
      teamName = null
      workstations.clear()
      reveal = 1
      return
    }

    if (!sharedSpaces) {
      sharedSpaces = createSharedSpaces()
      group.add(sharedSpaces.group)
      reveal = reducedMotion ? 1 : 0
    }
    if (teamName !== team.name) {
      if (plaque) remove(plaque)
      plaque = createTeamPlaque(team.name)
      plaque.position.set(doorX, 2.26, doorZ + 0.105)
      group.add(plaque)
      teamName = team.name
    }
    updateReveal()

    const slots = new Set(team.agents.map((agent) => agent.slotId))
    for (const [slotId, model] of workstations) {
      if (!slots.has(slotId)) {
        remove(model.group)
        workstations.delete(slotId)
      }
    }
    for (const slotId of slots) {
      if (workstations.has(slotId)) continue
      const slot = getOfficeSlot(slotId)
      if (!slot) continue
      const model = createWorkstation(slot)
      model.setContextScale(contextScale)
      if (reducedMotion) model.update(0, true)
      group.add(model.group)
      workstations.set(slotId, model)
    }
  }

  function updateOccupancy(deltaSeconds: number, reducedMotion: boolean) {
    let revealing = false
    if (reveal < 1) {
      reveal = reducedMotion ? 1 : Math.min(1, reveal + deltaSeconds / 0.44)
      updateReveal()
      revealing = reveal < 1
    }
    let moved = false
    for (const model of workstations.values()) {
      if (model.update(deltaSeconds, reducedMotion)) moved = true
    }
    return { revealing, moved }
  }

  function getAgentAnchor(slotId: number) {
    return workstations.get(slotId)?.anchor
  }

  function setAgentHighlights(activeSlot: number | null, hoveredSlot: number | null, deltaSeconds: number, reducedMotion: boolean) {
    let moving = false
    for (const [slotId, model] of workstations) {
      if (model.setHighlight(slotId === activeSlot, slotId === hoveredSlot, deltaSeconds, reducedMotion)) moving = true
    }
    return moving
  }

  function setPlacement(placement: 'team' | OfficeSlot | null, deltaSeconds: number, reducedMotion: boolean) {
    if (placement && placement !== 'team') {
      slotGuide.position.set(placement.x, 0, placement.z)
      slotGuide.scale.set(placement.width, 1, placement.depth)
    }
    const teamGuideMoving = updateGuide(vacantGuide, placement === 'team', deltaSeconds, reducedMotion)
    // Switching from one slot to the next moves the same guide rather than drawing an extra slot.
    const slotGuideMoving = updateGuide(slotGuide, placement !== null && placement !== 'team', deltaSeconds, reducedMotion)
    return teamGuideMoving || slotGuideMoving
  }

  addBoxes()
  setHighlight('idle', 0, true)

  return { group, setHighlight, setContext, setTeam, updateOccupancy, setPlacement, getAgentAnchor, setAgentHighlights }
}

function roundedSlabOutline(width: number, depth: number) {
  const x = width / 2
  const z = depth / 2
  const radius = 0.66
  return new THREE.Shape()
    .moveTo(-x + radius, -z)
    .lineTo(x - radius, -z)
    .quadraticCurveTo(x, -z, x, -z + radius)
    .lineTo(x, z - radius)
    .quadraticCurveTo(x, z, x - radius, z)
    .lineTo(-x + radius, z)
    .quadraticCurveTo(-x, z, -x, z - radius)
    .lineTo(-x, -z + radius)
    .quadraticCurveTo(-x, -z, -x + radius, -z)
    .closePath()
}

function createSlotGuide() {
  const outline = new THREE.Shape()
    .moveTo(-0.46, -0.39)
    .lineTo(0.46, -0.39)
    .lineTo(0.46, 0.39)
    .lineTo(-0.46, 0.39)
    .closePath()
  return createDashedGuide(outline, 0.14, 0.64)
}

function createDashedGuide(outline: THREE.Shape, pitch: number, dashRatio: number) {
  const count = Math.max(1, Math.round(outline.getLength() / pitch))
  const geometry = new THREE.BoxGeometry(1, 0.008, 1)
  const material = new THREE.MeshBasicMaterial({
    color: 0xffd697,
    transparent: true,
    depthWrite: false,
    opacity: 0,
    toneMapped: false,
  })
  const guide = new THREE.InstancedMesh(geometry, material, count)
  const transform = new THREE.Object3D()
  const dashWidth = pitch * 0.12
  for (let index = 0; index < count; index++) {
    const start = outline.getPointAt((index + (1 - dashRatio) / 2) / count)
    const end = outline.getPointAt((index + (1 + dashRatio) / 2) / count)
    transform.position.set((start.x + end.x) / 2, 0.028, -(start.y + end.y) / 2)
    transform.scale.set(start.distanceTo(end), 1, dashWidth)
    transform.rotation.y = Math.atan2(end.y - start.y, end.x - start.x)
    transform.updateMatrix()
    guide.setMatrixAt(index, transform.matrix)
  }
  guide.instanceMatrix.needsUpdate = true
  guide.userData.ignorePick = true
  guide.visible = false
  return guide
}

function updateGuide(
  guide: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>,
  visible: boolean,
  deltaSeconds: number,
  reducedMotion: boolean,
) {
  const goal = visible ? 0.94 : 0
  if (guide.material.opacity === goal) return false
  const opacity = THREE.MathUtils.damp(guide.material.opacity, goal, visible ? 22 : 27, deltaSeconds)
  guide.material.opacity = reducedMotion || Math.abs(opacity - goal) < 0.008 ? goal : opacity
  guide.visible = guide.material.opacity > 0
  return guide.material.opacity !== goal
}

function createTeamPlaque(name: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 88
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#17202a'
    context.fillRect(0, 0, 512, 88)
    context.strokeStyle = '#ac8651'
    context.lineWidth = 3
    context.strokeRect(4, 4, 504, 80)
    context.fillStyle = '#f3dcb7'
    context.font = '600 42px system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(name, 256, 45, 455)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.347), material)
  plaque.userData.ignorePick = true
  return plaque
}
