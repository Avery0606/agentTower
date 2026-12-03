<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import AgentWorkspace from './components/AgentWorkspace.vue'
import TowerControls from './components/TowerControls.vue'
import TowerViewport from './components/TowerViewport.vue'
import type { TowerViewMode } from './scene/createTowerScene'
import { samePlacement, type AgentPlacementTarget, type PlacementTarget } from './tower/officeFloor'
import { useAgentConversations, type AgentConversationInbox } from './tower/useAgentConversations'
import { formatFloorNumber, INITIAL_SELECTED_FLOOR, useTowerFloors } from './tower/useTowerFloors'

const { floors, appendFloor, canPlace, place, setLeader } = useTowerFloors()
const conversations = useAgentConversations()
const floorIds = computed(() => floors.value.map(({ id }) => id))
const selectedFloor = ref(INITIAL_SELECTED_FLOOR)
const hoveredFloor = ref<number | null>(null)
const view = ref<TowerViewMode>('floor')
const announcement = ref('')
const placement = ref<PlacementTarget | null>(null)
const placementError = ref('')
const activeAgent = shallowRef<{ target: AgentPlacementTarget; inbox: AgentConversationInbox } | null>(null)
const workspace = computed(() => {
  const active = activeAgent.value
  if (!active) return null
  const { floorId, slotId } = active.target
  const team = floors.value.find(({ id }) => id === floorId)?.team
  const agent = team?.agents.find((member) => member.slotId === slotId)
  return agent && team ? { ...active, agent, team, key: floorId + '-' + slotId } : null
})
const viewport = ref<InstanceType<typeof TowerViewport> | null>(null)
const controls = ref<InstanceType<typeof TowerControls> | null>(null)

function selectFloor(id: number) {
  if (id !== selectedFloor.value) {
    closePlacement()
    closeAgent()
  }
  selectedFloor.value = id
  view.value = 'floor'
  controls.value?.closeDirectory(true)
}

function addFloor() {
  closePlacement()
  closeAgent()
  const id = appendFloor()
  selectedFloor.value = id
  announcement.value = 'Added floor ' + id
  controls.value?.closeDirectory(true)
}

function toggleView() {
  closePlacement()
  closeAgent()
  controls.value?.closeDirectory()
  hoveredFloor.value = null
  view.value = view.value === 'floor' ? 'tower' : 'floor'
}

function openDirectory() {
  closeFloorOverlays()
  void controls.value?.openDirectory()
}

function openPlacement(target: PlacementTarget) {
  if (samePlacement(placement.value, target) || !canPlace(target)) return
  closeAgent()
  controls.value?.closeDirectory()
  hoveredFloor.value = null
  selectedFloor.value = target.floorId
  view.value = 'floor'
  placementError.value = ''
  placement.value = target
}

function closePlacement() {
  placement.value = null
  placementError.value = ''
}

function openAgent(target: AgentPlacementTarget) {
  const team = floors.value.find(({ id }) => id === target.floorId)?.team
  if (!team?.agents.some(({ slotId }) => slotId === target.slotId)) return
  if (samePlacement(activeAgent.value?.target ?? null, target)) return

  closePlacement()
  controls.value?.closeDirectory()
  hoveredFloor.value = null
  selectedFloor.value = target.floorId
  view.value = 'floor'
  activeAgent.value = { target, inbox: conversations.open(target) }
}

function closeAgent(restoreFocus = false) {
  const target = activeAgent.value?.target
  activeAgent.value = null
  if (target && restoreFocus) void nextTick(() => viewport.value?.focusAgent(target))
}

function closeFloorOverlays() {
  closePlacement()
  closeAgent()
}

function assignLeader() {
  const active = workspace.value
  if (active && setLeader(active.target)) announcement.value = active.agent.name + ' 已设为团队 Leader'
}

function commitPlacement(name: string) {
  const target = placement.value
  if (!target) return
  const displayName = name.trim()
  if (!displayName) {
    placementError.value = target.kind === 'team' ? '请输入团队名称。' : '请输入 Agent 名称。'
    return
  }
  if (!place(target, displayName)) {
    placementError.value = '这个位置已被占用，请关闭后重新选择。'
    return
  }
  announcement.value = (target.kind === 'team' ? '已创建团队 ' : '已创建 Agent ') + displayName
  closePlacement()
}
</script>

<template>
  <main class="tower-world" :data-view="view" aria-label="AgentTower">
    <TowerViewport
      ref="viewport"
      :floors="floors"
      :selected-floor="selectedFloor"
      :hovered-floor="hoveredFloor"
      :placement="placement"
      :placement-error="placementError"
      :active-agent="activeAgent?.target ?? null"
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @open-directory="openDirectory"
      @activate="openPlacement"
      @activate-agent="openAgent"
      @close-agent="closeAgent(true)"
      @cancel-placement="closePlacement"
      @commit-placement="commitPlacement"
    />

    <div class="wordmark" aria-hidden="true">
      <span class="tower-sigil"><i></i><i></i><i></i></span>
      <span>Agent<span class="wordmark-accent">Tower</span></span>
    </div>

    <Transition name="agent-workspace" mode="out-in">
      <AgentWorkspace
        v-if="workspace"
        :key="workspace.key"
        :agent="workspace.agent"
        :team-name="workspace.team.name"
        :floor-label="formatFloorNumber(workspace.target.floorId) + 'F'"
        :is-leader="workspace.team.leaderSlotId === workspace.agent.slotId"
        :inbox="workspace.inbox"
        :conversations="conversations"
        @close="closeAgent(true)"
        @set-leader="assignLeader"
      />
    </Transition>

    <TowerControls
      ref="controls"
      :floors="floorIds"
      :selected-floor="selectedFloor"
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @add-floor="addFloor"
      @toggle-view="toggleView"
      @directory-opened="closeFloorOverlays"
      @zoom="viewport?.zoom($event)"
      @reset-view="viewport?.resetView()"
    />

    <p class="sr-only" role="status">{{ announcement }}</p>
  </main>
</template>
