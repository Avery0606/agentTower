import type { InteriorBuilder } from './InteriorBuilder'

export function addPantry(builder: InteriorBuilder) {
  builder.box('graphite', [2.54, 0.10, 0.45], [-0.49, 0.05, -2.26])
  builder.box('oak', [2.64, 0.68, 0.55], [-0.49, 0.44, -2.24])
  for (const x of [-1.41, -0.74, -0.07]) {
    builder.roundBox('oak', [0.655, 0.72, 0.055], [x, 0.46, -1.943])
    builder.roundBox('brass', [0.20, 0.024, 0.03], [x, 0.745, -1.90])
  }
  builder.roundBox('graphite', [0.58, 0.72, 0.075], [0.56, 0.46, -1.934])
  builder.roundBox('steel', [0.027, 0.25, 0.028], [0.36, 0.625, -1.882])

  // 四片石材围成水槽开口，让龙头和盆底都有实际的空间关系。
  builder.box('stone', [0.43, 0.09, 0.62], [-1.635, 0.895, -2.24])
  builder.box('stone', [1.83, 0.09, 0.62], [-0.045, 0.895, -2.24])
  builder.box('stone', [0.46, 0.09, 0.145], [-1.19, 0.895, -2.4775])
  builder.box('stone', [0.46, 0.09, 0.165], [-1.19, 0.895, -2.0125])
  builder.box('stone', [2.72, 0.13, 0.07], [-0.49, 1.005, -2.515])
  builder.box('steel', [0.46, 0.02, 0.31], [-1.19, 0.82, -2.25])
  for (const z of [-2.40, -2.10]) {
    builder.box('steel', [0.46, 0.11, 0.014], [-1.19, 0.885, z])
  }
  for (const x of [-1.413, -0.967]) {
    builder.box('steel', [0.014, 0.11, 0.30], [x, 0.885, -2.25])
  }
  builder.cylinder('graphite', 0.027, 0.006, [-1.19, 0.833, -2.25])
  builder.cylinder('steel', 0.019, 0.22, [-1.19, 1.05, -2.44])
  builder.roundBox('steel', [0.038, 0.038, 0.20], [-1.19, 1.145, -2.36])
  builder.cylinder('steel', 0.019, 0.055, [-1.19, 1.116, -2.273])

  // 咖啡机的托盘、出水口和杯子沿使用方向排在同一条线上。
  builder.roundBox('graphite', [0.43, 0.39, 0.31], [-0.13, 1.135, -2.34])
  builder.roundBox('steel', [0.41, 0.11, 0.10], [-0.13, 1.267, -2.151])
  builder.roundBox('screen', [0.14, 0.044, 0.012], [-0.15, 1.276, -2.095])
  builder.roundBox('light', [0.038, 0.014, 0.008], [-0.15, 1.277, -2.087])
  builder.cylinder('steel', 0.034, 0.037, [-0.13, 1.194, -2.10])
  builder.roundBox('steel', [0.40, 0.031, 0.22], [-0.13, 0.9555, -2.113])
  builder.cylinder('ivory', 0.047, 0.086, [-0.13, 1.014, -2.105])
  builder.cylinder('walnut', 0.041, 0.003, [-0.13, 1.058, -2.105])
  builder.roundBox('walnut', [0.42, 0.027, 0.30], [0.55, 0.954, -2.20])
  for (const x of [0.44, 0.56, 0.68]) {
    builder.cylinder('ivory', 0.043, 0.085, [x, 1.010, -2.19])
    builder.cylinder('graphite', 0.034, 0.004, [x, 1.052, -2.19])
  }
}
