import { readonly, shallowRef } from 'vue'
import { getOfficeSlot } from '../scene/workstations/officeSlots'
import type { OfficeFloor, PlacementTarget } from './officeFloor'

const INITIAL_FLOOR_COUNT = 3

export const INITIAL_SELECTED_FLOOR = INITIAL_FLOOR_COUNT

export function useTowerFloors() {
  const floors = shallowRef<readonly OfficeFloor[]>(
    Array.from({ length: INITIAL_FLOOR_COUNT }, (_, index) => ({ id: index + 1, team: null })),
  )

  function appendFloor() {
    const nextId = floors.value.length + 1
    floors.value = [...floors.value, { id: nextId, team: null }]
    return nextId
  }

  function canPlace(target: PlacementTarget) {
    const floor = floors.value.find(({ id }) => id === target.floorId)
    if (!floor) return false
    if (target.kind === 'team') return floor.team === null

    return floor.team !== null
      && getOfficeSlot(target.slotId) !== undefined
      && !floor.team.agents.some(({ slotId }) => slotId === target.slotId)
  }

  function place(target: PlacementTarget, rawName: string) {
    const name = rawName.trim()
    if (!name || !canPlace(target)) return false
    floors.value = floors.value.map((floor) => {
      if (floor.id !== target.floorId) return floor
      if (target.kind === 'team') return { ...floor, team: { name, agents: [] } }
      if (!floor.team) return floor
      return {
        ...floor,
        team: { ...floor.team, agents: [...floor.team.agents, { slotId: target.slotId, name }] },
      }
    })
    return true
  }

  return { floors: readonly(floors), appendFloor, canPlace, place }
}

export function formatFloorNumber(id: number) {
  return String(id).padStart(2, '0')
}
