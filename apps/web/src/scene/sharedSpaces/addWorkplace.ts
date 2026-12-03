import { Path, Shape } from 'three'
import { OFFICE_BOUNDS as workArea } from '../workstations/officeSlots'
import type { InteriorBuilder } from './InteriorBuilder'

const planterX = 1.05
const planterZ = -2.46

export function addWorkplace(builder: InteriorBuilder): void {
  addWorkFloor(builder)
  addPlantedIsland(builder)
}

function addWorkFloor(builder: InteriorBuilder) {
  const width = workArea.right - workArea.left
  const depth = workArea.front - workArea.back
  const centerX = (workArea.left + workArea.right) / 2
  const centerZ = (workArea.back + workArea.front) / 2
  const halfWidth = width / 2
  const halfDepth = depth / 2
  const radius = 0.74

  const outline = new Shape()
  outline.moveTo(-halfWidth + radius, -halfDepth)
  outline.lineTo(halfWidth - radius, -halfDepth)
  outline.quadraticCurveTo(halfWidth, -halfDepth, halfWidth, -halfDepth + radius)
  outline.lineTo(halfWidth, halfDepth - radius)
  outline.quadraticCurveTo(halfWidth, halfDepth, halfWidth - radius, halfDepth)
  outline.lineTo(-halfWidth + radius, halfDepth)
  outline.quadraticCurveTo(-halfWidth, halfDepth, -halfWidth, halfDepth - radius)
  outline.lineTo(-halfWidth, -halfDepth + radius)
  outline.quadraticCurveTo(-halfWidth, -halfDepth, -halfWidth + radius, -halfDepth)
  outline.closePath()
  builder.profile('workspace', outline, 0.003, [centerX, 0.003, centerZ])

  // 用连续的地面拼缝划出独立的工作区，内部可以按团队规模灵活安排。
  const boardEnds = [0, 1.36, -1.42]
  const boardDepth = depth / 13
  for (let row = 1; row <= 12; row++) {
    const z = workArea.back + row * boardDepth
    builder.box('floorJoint', [width - 0.55, 0.001, 0.01], [centerX, 0.0065, z])
    const endOffset = boardEnds[row % boardEnds.length]
    const jointDepth = Math.min(boardDepth, workArea.front - 0.18 - z)
    for (const x of [-2.95, -0.05, 2.9, 5.85]) {
      builder.box('floorJoint', [0.01, 0.001, jointDepth], [x + endOffset, 0.0065, z + jointDepth / 2])
    }
  }
}

function addPlantedIsland(builder: InteriorBuilder) {
  builder.profile('graphite', planterOutline(1), 0.34, [planterX, 0, planterZ])
  const baseTrim = planterOutline(1.006)
  baseTrim.holes.push(new Path(planterOutline(0.96).getPoints(16)))
  builder.profile('brass', baseTrim, 0.013, [planterX, 0.067, planterZ])

  const edge = planterOutline(1.04)
  edge.holes.push(new Path(planterOutline(0.86).getPoints(16)))
  builder.profile('oak', edge, 0.074, [planterX, 0.33, planterZ])
  builder.profile('soil', planterOutline(0.87), 0.022, [planterX, 0.34, planterZ])

  const plants = [
    { x: -1.42, z: -0.21, height: 0.43 },
    { x: -0.84, z: -0.04, height: 0.31 },
    { x: -0.23, z: 0.01, height: 0.50 },
    { x: 0.55, z: 0.10, height: 0.34 },
    { x: 1.15, z: -0.03, height: 0.52 },
    { x: 1.64, z: -0.09, height: 0.32 },
  ]
  for (const [index, { x, z, height }] of plants.entries()) {
    const worldX = planterX + x
    const worldZ = planterZ + z
    builder.cylinder('walnut', 0.017, height * 0.78, [worldX, 0.362 + height * 0.39, worldZ])
    builder.ellipsoid('green', [0.28, height * 0.76, 0.21], [worldX - 0.11, 0.37 + height * 0.63, worldZ], -0.42)
    builder.ellipsoid('leaf', [0.25, height * 0.88, 0.19], [worldX + 0.09, 0.37 + height * 0.73, worldZ - 0.07], 0.61)
    builder.ellipsoid('green', [0.19, height * 0.55, 0.17], [worldX + 0.03, 0.37 + height * 0.44, worldZ + 0.1], index * 0.81)
  }
}

function planterOutline(scale: number) {
  const shape = new Shape()
  shape.moveTo(-1.89 * scale, 0.02 * scale)
  shape.bezierCurveTo(-2.26 * scale, 0.37 * scale, -1.82 * scale, 0.63 * scale, -1.18 * scale, 0.56 * scale)
  shape.bezierCurveTo(-0.25 * scale, 0.50 * scale, 0.34 * scale, 0.18 * scale, 1.32 * scale, 0.40 * scale)
  shape.bezierCurveTo(1.96 * scale, 0.51 * scale, 2.28 * scale, 0.21 * scale, 2.10 * scale, -0.12 * scale)
  shape.bezierCurveTo(1.89 * scale, -0.62 * scale, 0.95 * scale, -0.64 * scale, 0.22 * scale, -0.44 * scale)
  shape.bezierCurveTo(-0.53 * scale, -0.27 * scale, -1.42 * scale, -0.38 * scale, -1.89 * scale, 0.02 * scale)
  shape.closePath()
  return shape
}
