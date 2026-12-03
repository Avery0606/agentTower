import { Group, MathUtils, Mesh, MeshBasicMaterial, Object3D, Path, Shape, ShapeGeometry } from 'three'
import { InteriorBuilder } from '../sharedSpaces/InteriorBuilder'
import type { OfficeSlot } from './officeSlots'

const DESK_SURFACE_Y = 0.76
const DESK_TOP_THICKNESS = 0.058
const DESK_Z = -0.365
const ROBOT_Z = 0.49

type Furnishing = ReturnType<InteriorBuilder['build']>

interface AssemblyStage {
  furnishing: Furnishing
  start: number
  duration: number
  rise?: number
  initialHeight?: number
  powerOn?: boolean
}

export function createWorkstation(slot: OfficeSlot) {
  const group = new Group()
  group.name = 'Workstation ' + slot.id
  group.position.set(slot.x, 0.009, slot.z)
  group.rotation.y = slot.yaw

  const anchor = new Object3D()
  anchor.position.set(0, 1.60, ROBOT_Z)
  const outline = createOutline(slot)
  group.add(anchor, outline)

  const stages: readonly AssemblyStage[] = [
    { furnishing: createDeskFrame(), start: 0, duration: 0.34, initialHeight: 0.66 },
    { furnishing: createDeskTop(), start: 0.15, duration: 0.28, rise: 0.16 },
    { furnishing: createComputer(), start: 0.43, duration: 0.29, rise: 0.14 },
    { furnishing: createRobot(), start: 0.70, duration: 0.24, rise: 0.10, initialHeight: 0.78 },
    { furnishing: createRobotSignal(), start: 0.93, duration: 0.15, powerOn: true },
  ]
  const duration = Math.max(...stages.map((stage) => stage.start + stage.duration))
  let elapsed = 0
  let contextScale = 1
  let signalStrength = 0

  for (const { furnishing } of stages) {
    furnishing.group.visible = false
    furnishing.group.traverse((part) => {
      if (part instanceof Mesh) part.userData.agentSlotId = slot.id
    })
    group.add(furnishing.group)
  }

  return {
    group,
    get anchor() {
      return elapsed === duration ? anchor : undefined
    },
    update(deltaSeconds: number, reducedMotion: boolean) {
      const next = reducedMotion ? duration : Math.min(duration, elapsed + deltaSeconds)
      if (next <= elapsed) return false
      elapsed = next

      // 支架、桌板和屏幕依次就位，最后升起机器人并点亮眼灯。
      for (const { furnishing, start, duration, rise = 0, initialHeight = 1, powerOn } of stages) {
        const progress = Math.min(1, Math.max(0, (elapsed - start) / duration))
        const remaining = (1 - progress) ** 3
        furnishing.group.visible = progress > 0
        furnishing.group.position.y = rise * remaining
        furnishing.group.scale.y = 1 - (1 - initialHeight) * remaining
        if (powerOn) {
          signalStrength = 1 - remaining
          furnishing.setContextScale(contextScale * signalStrength)
        }
      }
      return true
    },
    setContextScale(scale: number) {
      contextScale = scale
      for (const { furnishing, powerOn } of stages) furnishing.setContextScale(powerOn ? scale * signalStrength : scale)
    },
    setHighlight(active: boolean, hovered: boolean, deltaSeconds: number, reducedMotion: boolean) {
      const goal = elapsed === duration ? (active ? 1 : hovered ? 0.68 : 0) : 0
      if (outline.material.opacity === goal) return false
      const opacity = MathUtils.damp(outline.material.opacity, goal, 22, deltaSeconds)
      outline.material.opacity = reducedMotion || Math.abs(opacity - goal) < 0.008 ? goal : opacity
      outline.visible = outline.material.opacity > 0
      return outline.material.opacity !== goal
    },
  }
}

function createDeskFrame() {
  const builder = new InteriorBuilder()
  const legHeight = DESK_SURFACE_Y - DESK_TOP_THICKNESS
  for (const x of [-0.60, 0.60]) {
    for (const z of [-0.60, -0.13]) {
      builder.box('graphite', [0.047, legHeight - 0.02, 0.048], [x, (legHeight + 0.02) / 2, z])
      builder.roundBox('graphite', [0.065, 0.024, 0.066], [x, 0.012, z])
    }
    builder.box('graphite', [0.045, 0.043, 0.51], [x, legHeight - 0.024, DESK_Z])
  }
  builder.box('graphite', [1.20, 0.034, 0.048], [0, legHeight - 0.025, -0.58])
  return buildPart(builder, 'Desk frame')
}

function createDeskTop() {
  const builder = new InteriorBuilder()
  builder.roundBox('walnut', [1.46, DESK_TOP_THICKNESS, 0.69], [0, DESK_SURFACE_Y - DESK_TOP_THICKNESS / 2, DESK_Z])
  return buildPart(builder, 'Desk top')
}

function createRobot() {
  const builder = new InteriorBuilder()
  builder.cylinder('graphite', 0.23, 0.048, [0, 0.024, ROBOT_Z])
  builder.cylinder('steel', 0.194, 0.012, [0, 0.052, ROBOT_Z])
  builder.roundBox('robotShell', [0.35, 0.43, 0.29], [0, 0.86, ROBOT_Z])
  builder.roundBox('robotFace', [0.19, 0.082, 0.084], [0, 0.68, ROBOT_Z])
  builder.cylinder('graphite', 0.055, 0.125, [0, 1.105, ROBOT_Z])
  builder.roundBox('robotShell', [0.47, 0.30, 0.33], [0, 1.32, ROBOT_Z])
  builder.roundBox('robotFace', [0.405, 0.176, 0.032], [0, 1.32, ROBOT_Z + 0.165])
  builder.roundBox('steel', [0.128, 0.040, 0.021], [0, 1.34, ROBOT_Z - 0.165])
  for (const x of [-0.234, 0.234]) {
    builder.roundBox('robotShell', [0.077, 0.211, 0.097], [x, 0.875, ROBOT_Z])
  }
  return buildPart(builder, 'Agent robot')
}

function createRobotSignal() {
  const builder = new InteriorBuilder()
  for (const x of [-0.080, 0.080]) {
    builder.roundBox('robotSignal', [0.054, 0.074, 0.010], [x, 1.326, ROBOT_Z + 0.183])
  }
  builder.roundBox('robotSignal', [0.067, 0.013, 0.009], [0, 1.34, ROBOT_Z - 0.177])
  builder.cylinder('robotSignal', 0.161, 0.008, [0, 0.062, ROBOT_Z])
  return buildPart(builder, 'Agent power indicators')
}

function createComputer() {
  const builder = new InteriorBuilder()
  const y = DESK_SURFACE_Y
  const screenZ = -0.535
  builder.roundBox('graphite', [0.244, 0.022, 0.147], [0, y + 0.011, screenZ + 0.013])
  builder.roundBox('steel', [0.034, 0.24, 0.045], [0, y + 0.137, screenZ - 0.022])
  builder.roundBox('graphite', [0.65, 0.38, 0.048], [0, y + 0.339, screenZ])
  builder.roundBox('screen', [0.617, 0.346, 0.006], [0, y + 0.343, screenZ + 0.024])
  builder.roundBox('graphite', [0.426, 0.021, 0.135], [-0.045, y + 0.011, -0.21])
  for (const z of [-0.247, -0.222, -0.197]) {
    builder.box('steel', [0.375, 0.004, 0.012], [-0.045, y + 0.0235, z])
  }
  builder.roundBox('graphite', [0.135, 0.009, 0.160], [0.306, y + 0.005, -0.208])
  builder.ellipsoid('steel', [0.068, 0.035, 0.105], [0.308, y + 0.024, -0.211])
  return buildPart(builder, 'Computer')
}

function buildPart(builder: InteriorBuilder, name: string) {
  const part = builder.build()
  part.group.name = name
  return part
}

function createOutline(slot: OfficeSlot) {
  const outer = new Shape()
  const inner = new Path()
  const x = slot.width * 0.45
  const z = slot.depth * 0.42
  const stroke = 0.026
  roundRectangle(outer, x, z, 0.145)
  roundRectangle(inner, x - stroke, z - stroke, 0.145 - stroke)
  outer.holes.push(inner)
  const geometry = new ShapeGeometry(outer, 6)
  geometry.rotateX(-Math.PI / 2)
  const material = new MeshBasicMaterial({ color: 0xffcf88, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  const outline = new Mesh(geometry, material)
  outline.name = 'Occupied workstation outline'
  outline.position.y = 0.032
  outline.userData.ignorePick = true
  outline.visible = false
  return outline
}

function roundRectangle(path: Path, x: number, z: number, radius: number) {
  path.moveTo(-x + radius, -z)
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
