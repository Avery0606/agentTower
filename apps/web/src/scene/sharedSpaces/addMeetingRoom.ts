import type { InteriorBuilder } from './InteriorBuilder'

type Coordinates = [number, number, number]

const TABLE_X = 3.17
const TABLE_Z = -1.08

export function addMeetingRoom(builder: InteriorBuilder): void {
  builder.box('rug', [3.52, 0.006, 2.70], [TABLE_X, 0.007, TABLE_Z])

  addGlassRun(builder, 'z', -2.47, 0.38, 1.32, 3)
  addGlassRun(builder, 'x', 1.32, 3.20, 0.38, 2)

  addPresentationDisplay(builder)
  addConferenceTable(builder)

  for (const x of [2.70, 3.64]) {
    addConferenceChair(builder, x, -1.84, Math.PI)
    addConferenceChair(builder, x, -0.32, 0)
  }
  addConferenceChair(builder, 1.91, TABLE_Z, -Math.PI / 2)
  addConferenceChair(builder, 4.43, TABLE_Z, Math.PI / 2)
}

function addGlassRun(
  builder: InteriorBuilder,
  axis: 'x' | 'z',
  start: number,
  end: number,
  fixed: number,
  bays: number,
): void {
  const alongX = axis === 'x'
  const size = (width: number, height: number, depth: number): Coordinates => (
    alongX ? [width, height, depth] : [depth, height, width]
  )
  const position = (along: number, y: number): Coordinates => (
    alongX ? [along, y, fixed] : [fixed, y, along]
  )
  const length = end - start
  const center = (start + end) / 2
  const bayWidth = length / bays

  builder.box('graphite', size(length, 0.07, 0.07), position(center, 0.035))
  builder.box('graphite', size(length, 0.034, 0.062), position(center, 1.28))
  for (let index = 0; index <= bays; index++) {
    const edge = start + index * bayWidth
    builder.box('graphite', size(0.043, 1.30, 0.07), position(edge, 0.65))
    if (index < bays) {
      builder.box('glass', size(bayWidth - 0.043, 1.197, 0.016), position(edge + bayWidth / 2, 0.6665))
    }
  }
}

function addPresentationDisplay(builder: InteriorBuilder): void {
  const displayZ = -2.474
  for (const x of [2.47, 3.87]) {
    builder.box('graphite', [0.07, 2.075, 0.075], [x, 1.0375, displayZ])
  }
  builder.roundBox('graphite', [1.65, 0.948, 0.065], [TABLE_X, 1.525, displayZ + 0.059])
  builder.box('screen', [1.572, 0.87, 0.013], [TABLE_X, 1.53, displayZ + 0.097])
  builder.box('accent', [0.035, 0.009, 0.005], [TABLE_X + 0.746, 1.069, displayZ + 0.093])
}

function addConferenceTable(builder: InteriorBuilder): void {
  builder.roundBox('walnut', [1.94, 0.08, 0.86], [TABLE_X, 0.77, TABLE_Z])
  builder.box('graphite', [1.29, 0.047, 0.38], [TABLE_X, 0.708, TABLE_Z])

  for (const offset of [-0.55, 0.55]) {
    const x = TABLE_X + offset
    builder.box('graphite', [0.115, 0.652, 0.29], [x, 0.361, TABLE_Z])
    builder.roundBox('graphite', [0.184, 0.026, 0.55], [x, 0.023, TABLE_Z])
  }

  builder.roundBox('graphite', [0.29, 0.012, 0.104], [TABLE_X, 0.815, TABLE_Z])
  builder.box('steel', [0.106, 0.005, 0.012], [TABLE_X, 0.823, TABLE_Z])
}

function addConferenceChair(builder: InteriorBuilder, x: number, z: number, yaw: number): void {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const position = (dx: number, y: number, dz: number): Coordinates => (
    [x + dx * cos + dz * sin, y, z - dx * sin + dz * cos]
  )

  builder.roundBox('fabric', [0.42, 0.075, 0.4], position(0, 0.4615, 0), yaw)
  builder.roundBox('fabric', [0.40, 0.332, 0.074], position(0, 0.659, 0.174), yaw)
  for (const dx of [-0.159, 0.159]) {
    builder.box('graphite', [0.03, 0.274, 0.03], position(dx, 0.556, 0.176), yaw)
    for (const dz of [-0.135, 0.135]) {
      builder.box('graphite', [0.035, 0.415, 0.035], position(dx, 0.2175, dz), yaw)
    }
  }
}
