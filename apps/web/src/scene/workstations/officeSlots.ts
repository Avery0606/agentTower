export const OFFICE_BOUNDS = {
  left: -4.8,
  right: 8.6,
  back: -0.45,
  front: 4.7,
} as const

export interface OfficeSlot {
  readonly id: number
  readonly x: number
  readonly z: number
  readonly width: number
  readonly depth: number
  readonly yaw: number
}

const centerX = (OFFICE_BOUNDS.left + OFFICE_BOUNDS.right) / 2
const centerZ = (OFFICE_BOUNDS.back + OFFICE_BOUNDS.front) / 2
const columnOffsets = [-4.92, -1.64, 1.64, 4.92]
const rowOffsets = [-1.39, 1.39]

// 座椅背朝中间通道，前后两排各有独立的进出空间。
export const OFFICE_SLOTS: readonly OfficeSlot[] = rowOffsets.flatMap((row, rowIndex) => (
  columnOffsets.map((column, columnIndex) => ({
    id: rowIndex * columnOffsets.length + columnIndex + 1,
    x: centerX + column,
    z: centerZ + row,
    width: 2.18,
    depth: 1.84,
    yaw: rowIndex === 0 ? 0 : Math.PI,
  }))
))

export function getOfficeSlot(id: number) {
  return OFFICE_SLOTS.find((slot) => slot.id === id)
}

export function getOfficeSlotAt(x: number, z: number) {
  return OFFICE_SLOTS.find((slot) => (
    Math.abs(x - slot.x) <= slot.width / 2
    && Math.abs(z - slot.z) <= slot.depth / 2
  ))
}
