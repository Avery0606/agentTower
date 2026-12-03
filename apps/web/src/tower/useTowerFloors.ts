import { readonly, shallowRef } from 'vue'
import { getOfficeSlot } from '../scene/workstations/officeSlots'
import type { AgentPlacementTarget, OfficeAgent, OfficeFloor, PlacementTarget } from './officeFloor'

const INITIAL_FLOOR_COUNT = 3
const DEFAULT_AGENT_PROMPT = '你是团队的 AI 助手。先确认任务目标和约束，再给出清晰、可执行的结果。信息不足时，指出需要补充的内容。'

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
      if (target.kind === 'team') return { ...floor, team: { name, agents: [], leaderSlotId: null } }
      if (!floor.team) return floor
      const agent: OfficeAgent = {
        slotId: target.slotId,
        name,
        skills: [],
        mcpTools: [],
        systemPrompt: DEFAULT_AGENT_PROMPT,
      }
      return {
        ...floor,
        team: { ...floor.team, agents: [...floor.team.agents, agent] },
      }
    })
    return true
  }

  function setLeader(target: AgentPlacementTarget) {
    const floorIndex = floors.value.findIndex(({ id }) => id === target.floorId)
    const floor = floors.value[floorIndex]
    const team = floor?.team
    if (!team?.agents.some(({ slotId }) => slotId === target.slotId) || team.leaderSlotId === target.slotId) {
      return false
    }

    const next = [...floors.value]
    next[floorIndex] = { ...floor, team: { ...team, leaderSlotId: target.slotId } }
    floors.value = next
    return true
  }

  return { floors: readonly(floors), appendFloor, canPlace, place, setLeader }
}

export function formatFloorNumber(id: number) {
  return String(id).padStart(2, '0')
}
