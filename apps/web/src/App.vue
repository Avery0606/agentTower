<script setup lang="ts">
import { ref } from 'vue'
import TowerControls from './components/TowerControls.vue'
import TowerViewport from './components/TowerViewport.vue'
import type { TowerViewMode } from './scene/createTowerScene'
import { INITIAL_SELECTED_FLOOR, useTowerFloors } from './tower/useTowerFloors'

const { floors, appendFloor } = useTowerFloors()
const selectedFloor = ref(INITIAL_SELECTED_FLOOR)
const hoveredFloor = ref<number | null>(null)
const view = ref<TowerViewMode>('floor')
const latestAddedFloor = ref<number | null>(null)
const viewport = ref<InstanceType<typeof TowerViewport> | null>(null)
const controls = ref<InstanceType<typeof TowerControls> | null>(null)

function selectFloor(id: number) {
  selectedFloor.value = id
  view.value = 'floor'
  latestAddedFloor.value = null
  controls.value?.closeDirectory(true)
}

function addFloor() {
  const id = appendFloor()
  selectedFloor.value = id
  latestAddedFloor.value = id
  controls.value?.closeDirectory(true)
}

function toggleView() {
  controls.value?.closeDirectory()
  hoveredFloor.value = null
  view.value = view.value === 'floor' ? 'tower' : 'floor'
}
</script>

<template>
  <main class="tower-world" :data-view="view" aria-label="AgentTower">
    <TowerViewport
      ref="viewport"
      :floors="floors"
      :selected-floor="selectedFloor"
      :hovered-floor="hoveredFloor"
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @open-directory="controls?.openDirectory()"
    />

    <div class="wordmark" aria-hidden="true">
      <span class="tower-sigil"><i></i><i></i><i></i></span>
      <span>Agent<span class="wordmark-accent">Tower</span></span>
    </div>

    <TowerControls
      ref="controls"
      :floors="floors"
      :selected-floor="selectedFloor"
      :view="view"
      @select="selectFloor"
      @hover="hoveredFloor = $event"
      @add-floor="addFloor"
      @toggle-view="toggleView"
      @zoom="viewport?.zoom($event)"
      @reset-view="viewport?.resetView()"
    />

    <p class="sr-only" role="status">{{ latestAddedFloor ? 'Added floor ' + latestAddedFloor : '' }}</p>
  </main>
</template>
