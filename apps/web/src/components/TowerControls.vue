<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { TowerViewMode } from '../scene/createTowerScene'
import { formatFloorNumber } from '../tower/useTowerFloors'

const props = defineProps<{
  floors: readonly number[]
  selectedFloor: number
  view: TowerViewMode
}>()

const emit = defineEmits<{
  select: [id: number]
  hover: [id: number | null]
  addFloor: []
  toggleView: []
  directoryOpened: []
  zoom: [direction: 1 | -1]
  resetView: []
}>()

const directoryOpen = ref(false)
const dock = ref<HTMLElement | null>(null)
const directoryTrigger = ref<HTMLButtonElement | null>(null)
const directory = ref<HTMLElement | null>(null)
const floorsFromTop = computed(() => [...props.floors].reverse())

async function openDirectory() {
  if (directoryOpen.value) return
  emit('directoryOpened')
  directoryOpen.value = true
  await nextTick()
  const active = directory.value?.querySelector<HTMLButtonElement>('[aria-current="true"]')
  active?.scrollIntoView({ block: 'nearest' })
  active?.focus({ preventScroll: true })
}

function closeDirectory(restoreFocus = false) {
  if (!directoryOpen.value) return
  directoryOpen.value = false
  emit('hover', null)
  if (restoreFocus) directoryTrigger.value?.focus({ preventScroll: true })
}

function toggleDirectory() {
  if (directoryOpen.value) {
    closeDirectory(true)
  } else {
    void openDirectory()
  }
}

function onOutsidePointer(event: PointerEvent) {
  if (event.target instanceof Node && !dock.value?.contains(event.target)) closeDirectory()
}

function onEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && directoryOpen.value) {
    event.preventDefault()
    closeDirectory(true)
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutsidePointer)
  document.addEventListener('keydown', onEscape)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsidePointer)
  document.removeEventListener('keydown', onEscape)
})

defineExpose({ openDirectory, closeDirectory })
</script>

<template>
  <div ref="dock" class="dock-anchor">
    <Transition name="directory">
      <section
        v-if="directoryOpen"
        id="floor-directory"
        ref="directory"
        class="floor-directory"
        aria-labelledby="floor-directory-title"
      >
        <header class="directory-heading">
          <h2 id="floor-directory-title">Floor directory</h2>
          <span>{{ floors.length }} levels</span>
        </header>
        <div class="floor-grid" @pointerleave="emit('hover', null)">
          <button
            v-for="id in floorsFromTop"
            :key="id"
            :aria-current="id === selectedFloor ? 'true' : undefined"
            :aria-label="'Go to floor ' + id"
            type="button"
            @pointerenter="emit('hover', id)"
            @click="emit('select', id)"
          >{{ formatFloorNumber(id) }}</button>
        </div>
        <button class="add-floor" type="button" @click="emit('addFloor')">
          <span class="icon icon-plus" aria-hidden="true"></span>Add floor
        </button>
      </section>
    </Transition>

    <div class="view-dock" role="group" aria-label="Tower controls">
      <div class="zoom-controls" role="group" aria-label="Zoom">
        <button class="dock-icon" type="button" title="Zoom out" aria-label="Zoom out" @click="emit('zoom', -1)">
          <span class="icon icon-minus" aria-hidden="true"></span>
        </button>
        <button class="dock-icon" type="button" title="Zoom in" aria-label="Zoom in" @click="emit('zoom', 1)">
          <span class="icon icon-plus" aria-hidden="true"></span>
        </button>
      </div>

      <button
        ref="directoryTrigger"
        class="directory-trigger"
        type="button"
        :aria-expanded="directoryOpen"
        :aria-label="'Floors, current floor ' + selectedFloor"
        aria-controls="floor-directory"
        @click="toggleDirectory"
      >
        <span class="dock-floor-number">{{ formatFloorNumber(selectedFloor) }}<small>F</small></span>
        <span class="dock-caption">Floors</span>
      </button>

      <button class="mode-toggle" type="button" @click="emit('toggleView')">
        <span class="icon" :class="view === 'floor' ? 'icon-tower' : 'icon-floor'" aria-hidden="true"></span>
        {{ view === 'floor' ? 'Tower view' : 'Floor view' }}
      </button>
      <button class="dock-icon reset-view" type="button" title="Reset view" aria-label="Reset view" @click="emit('resetView')">
        <span class="icon icon-reset" aria-hidden="true"></span>
      </button>
    </div>
  </div>
</template>
