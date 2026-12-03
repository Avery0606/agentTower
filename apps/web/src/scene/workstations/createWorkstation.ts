import { Group } from 'three'
import { InteriorBuilder } from '../sharedSpaces/InteriorBuilder'
import type { OfficeSlot } from './officeSlots'

const DESK_SURFACE_Y = 0.76
const DESK_TOP_THICKNESS = 0.058
const DESK_Z = -0.365
const CHAIR_Z = 0.49

type Furnishing = ReturnType<InteriorBuilder['build']>

interface AssemblyStage {
  furnishing: Furnishing
  start: number
  duration: number
  rise?: number
  slide?: number
  initialHeight?: number
}

export function createWorkstation(slot: OfficeSlot) {
  const group = new Group()
  group.name = 'Workstation ' + slot.id
  group.position.set(slot.x, 0.009, slot.z)
  group.rotation.y = slot.yaw

  const stages: readonly AssemblyStage[] = [
    { furnishing: createDeskFrame(), start: 0, duration: 0.34, initialHeight: 0.66 },
    { furnishing: createDeskTop(), start: 0.15, duration: 0.28, rise: 0.16 },
    { furnishing: createChair(), start: 0.20, duration: 0.36, slide: 0.09, initialHeight: 0.84 },
    { furnishing: createComputer(), start: 0.43, duration: 0.29, rise: 0.14 },
  ]
  const duration = Math.max(...stages.map((stage) => stage.start + stage.duration))
  let elapsed = 0

  for (const { furnishing } of stages) {
    furnishing.group.visible = false
    group.add(furnishing.group)
  }

  return {
    group,
    update(deltaSeconds: number, reducedMotion: boolean) {
      const next = reducedMotion ? duration : Math.min(duration, elapsed + deltaSeconds)
      if (next <= elapsed) return false
      elapsed = next

      // 支架从地面升起，桌板、座椅和屏幕按装配顺序就位。
      for (const { furnishing, start, duration, rise = 0, slide = 0, initialHeight = 1 } of stages) {
        const progress = Math.min(1, Math.max(0, (elapsed - start) / duration))
        const remaining = (1 - progress) ** 3
        furnishing.group.visible = progress > 0
        furnishing.group.position.set(0, rise * remaining, slide * remaining)
        furnishing.group.scale.y = 1 - (1 - initialHeight) * remaining
      }
      return true
    },
    setContextScale(scale: number) {
      for (const { furnishing } of stages) furnishing.setContextScale(scale)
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

function createChair() {
  const builder = new InteriorBuilder()
  builder.cylinder('graphite', 0.034, 0.35, [0, 0.216, CHAIR_Z])
  const wheelRadius = 0.23
  for (let spoke = 0; spoke < 5; spoke++) {
    const angle = spoke * Math.PI * 2 / 5
    const x = Math.sin(angle) * wheelRadius
    const z = Math.cos(angle) * wheelRadius
    builder.roundBox('graphite', [0.047, 0.036, wheelRadius + 0.025], [x / 2, 0.063, CHAIR_Z + z / 2], angle)
    builder.cylinder('steel', 0.024, 0.044, [x, 0.022, CHAIR_Z + z])
  }
  builder.roundBox('graphite', [0.43, 0.045, 0.42], [0, 0.407, CHAIR_Z])
  builder.roundBox('accent', [0.43, 0.085, 0.43], [0, 0.465, CHAIR_Z - 0.014])
  builder.roundBox('graphite', [0.073, 0.31, 0.050], [0, 0.566, CHAIR_Z + 0.176])
  builder.roundBox('accent', [0.395, 0.41, 0.085], [0, 0.732, CHAIR_Z + 0.202])
  for (const x of [-0.235, 0.235]) {
    builder.box('graphite', [0.036, 0.159, 0.063], [x, 0.502, CHAIR_Z + 0.07])
    builder.roundBox('graphite', [0.061, 0.033, 0.252], [x, 0.591, CHAIR_Z + 0.028])
  }
  return buildPart(builder, 'Chair')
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
