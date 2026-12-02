import { readonly, shallowRef, watch } from 'vue'

const STORAGE_KEY = 'agent-tower:floors'
const INITIAL_FLOOR_COUNT = 24

export const INITIAL_SELECTED_FLOOR = 18

function readFloors(): number[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (Array.isArray(saved) && saved.length >= INITIAL_FLOOR_COUNT && saved.every((id, index) => id === index + 1)) {
      return saved
    }
  } catch {
    // 无法读取存储时，从默认楼层开始。
  }
  return Array.from({ length: INITIAL_FLOOR_COUNT }, (_, index) => index + 1)
}

export function useTowerFloors() {
  const floors = shallowRef(readFloors())

  watch(floors, (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // 无法保存时，当前页面仍然可以使用新增楼层。
    }
  })

  function appendFloor() {
    const nextId = floors.value.length + 1
    floors.value = [...floors.value, nextId]
    return nextId
  }

  return { floors: readonly(floors), appendFloor }
}

export function formatFloorNumber(id: number) {
  return String(id).padStart(2, '0')
}
