<script setup lang="ts">
import { computed, ref } from 'vue'
import TowerControls from './components/TowerControls.vue'
import TowerViewport from './components/TowerViewport.vue'
import type { TowerViewMode } from './scene/createTowerScene'
import { samePlacement, type PlacementTarget } from './tower/officeFloor'
import { INITIAL_SELECTED_FLOOR, useTowerFloors } from './tower/useTowerFloors'

const { floors, appendFloor, canPlace, place } = useTowerFloors()
const floorIds = computed(() => floors.value.map(({ id }) => id))
const selectedFloor = ref(INITIAL_SELECTED_FLOOR)
const hoveredFloor = ref<number | null>(null)
const view = ref<TowerViewMode>('floor')
const announcement = ref('')
const placement = ref<PlacementTarget | null>(null)
const placementError = ref('')
const viewport = ref<InstanceType<typeof TowerViewport> | null>(null)
const controls = ref<InstanceType<typeof TowerControls> | null>(null)

function selectFloor(id: number) {
  if (id !== selectedFloor.value) closePlacement()
  selectedFloor.value = id
  view.value = 'floor'
  controls.value?.closeDirectory(true)
}

function addFloor() {
  closePlacement()
  const id = appendFloor()
  selectedFloor.value = id
  announcement.value = 'Added floor ' + id
  controls.value?.closeDirectory(true)
}

function toggleView() {
  closePlacement()
  controls.value?.closeDirectory()
  hoveredFloor.value = null
  view.value = view.value === 'floor' ? 'tower' : 'floor'
}

function openDirectory() {
  closePlacement()
  void controls.value?.openDirectory()
}

function openPlacement(target: PlacementTarget) {
  if (samePlacement(placement.value, target) || !canPlace(target)) return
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
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @open-directory="openDirectory"
      @activate="openPlacement"
      @cancel-placement="closePlacement"
      @commit-placement="commitPlacement"
    />

    <div class="wordmark" aria-hidden="true">
      <span class="tower-sigil"><i></i><i></i><i></i></span>
      <span>Agent<span class="wordmark-accent">Tower</span></span>
    </div>

    <TowerControls
      ref="controls"
      :floors="floorIds"
      :selected-floor="selectedFloor"
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @add-floor="addFloor"
      @toggle-view="toggleView"
      @directory-opened="closePlacement"
      @zoom="viewport?.zoom($event)"
      @reset-view="viewport?.resetView()"
    />

    <p class="sr-only" role="status">{{ announcement }}</p>
  </main>
</template>
