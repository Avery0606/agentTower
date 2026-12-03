import type { InteriorBuilder } from './InteriorBuilder'

export function addLounge(builder: InteriorBuilder): void {
  builder.roundBox('rug', [2.69, 0.024, 2.96], [-3.53, 0.018, 0.90])

  // 沿左侧窗边布置沙发，座位朝向茶几并留出前方通道。
  const sofaX = -4.48
  const sofaZ = 0.73
  for (const x of [sofaX - 0.31, sofaX + 0.31]) {
    for (const z of [sofaZ - 0.83, sofaZ + 0.83]) {
      builder.cylinder('graphite', 0.033, 0.10, [x, 0.078, z])
    }
  }
  builder.roundBox('graphite', [0.90, 0.09, 2.06], [sofaX, 0.168, sofaZ])
  builder.roundBox('fabric', [0.94, 0.19, 2.12], [sofaX, 0.305, sofaZ])
  builder.roundBox('fabric', [0.19, 0.53, 2.12], [sofaX - 0.39, 0.571, sofaZ])

  for (const z of [sofaZ - 0.48, sofaZ + 0.48]) {
    builder.roundBox('fabric', [0.67, 0.105, 0.89], [sofaX + 0.07, 0.449, z])
    builder.roundBox('fabric', [0.15, 0.30, 0.88], [sofaX - 0.225, 0.644, z])
  }
  for (const z of [sofaZ - 0.99, sofaZ + 0.99]) {
    builder.roundBox('fabric', [0.72, 0.31, 0.14], [sofaX + 0.075, 0.444, z])
  }
  builder.roundBox('accent', [0.13, 0.28, 0.30], [sofaX - 0.112, 0.622, sofaZ - 0.69], -0.16)
  builder.roundBox('ivory', [0.115, 0.24, 0.26], [sofaX - 0.105, 0.610, sofaZ + 0.71], 0.18)

  const tableX = -3.36
  const tableZ = 0.66
  for (const z of [tableZ - 0.32, tableZ + 0.32]) {
    builder.roundBox('graphite', [0.44, 0.279, 0.055], [tableX, 0.1695, z])
  }
  builder.roundBox('walnut', [0.64, 0.065, 0.99], [tableX, 0.338, tableZ])
  builder.roundBox('ivory', [0.16, 0.024, 0.21], [tableX - 0.13, 0.382, tableZ + 0.19], 0.17)
  builder.cylinder('stone', 0.075, 0.018, [tableX + 0.10, 0.380, tableZ - 0.16])
  builder.cylinder('ivory', 0.041, 0.055, [tableX + 0.10, 0.417, tableZ - 0.16])

  // 单人椅斜朝茶几，所有零件使用同一个角度。
  const chairX = -2.67
  const chairZ = 1.83
  const chairYaw = 0.40
  const cos = Math.cos(chairYaw)
  const sin = Math.sin(chairYaw)

  function chairPart(material: 'graphite' | 'fabric' | 'accent', size: [number, number, number], x: number, y: number, z: number) {
    builder.roundBox(material, size, [chairX + x * cos + z * sin, y, chairZ - x * sin + z * cos], chairYaw)
  }

  for (const x of [-0.25, 0.25]) {
    for (const z of [-0.24, 0.24]) {
      chairPart('graphite', [0.055, 0.16, 0.055], x, 0.109, z)
    }
  }
  chairPart('graphite', [0.66, 0.10, 0.65], 0, 0.23, 0)
  chairPart('accent', [0.58, 0.15, 0.56], 0, 0.349, -0.03)
  chairPart('accent', [0.63, 0.46, 0.14], 0, 0.473, 0.275)
  for (const x of [-0.315, 0.315]) {
    chairPart('fabric', [0.105, 0.20, 0.61], x, 0.394, -0.02)
  }

  const planterX = -4.58
  const planterZ = 2.24
  builder.cylinder('stone', 0.185, 0.30, [planterX, 0.18, planterZ])
  builder.cylinder('graphite', 0.156, 0.013, [planterX, 0.333, planterZ])
  builder.cylinder('walnut', 0.018, 0.42, [planterX, 0.541, planterZ])
  builder.ellipsoid('green', [0.25, 0.35, 0.17], [planterX - 0.075, 0.65, planterZ - 0.025], 0.45)
  builder.ellipsoid('green', [0.21, 0.42, 0.18], [planterX + 0.065, 0.80, planterZ - 0.08], -0.45)
  builder.ellipsoid('green', [0.24, 0.29, 0.19], [planterX + 0.07, 0.59, planterZ + 0.085], 0.8)
  builder.ellipsoid('green', [0.18, 0.31, 0.23], [planterX - 0.025, 0.75, planterZ + 0.07], -0.30)
}
