<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createTowerScene, type TowerViewMode } from '../scene/createTowerScene'
import { formatFloorNumber } from '../tower/useTowerFloors'

const props = defineProps<{
  floors: readonly number[]
  selectedFloor: number
  hoveredFloor: number | null
  view: TowerViewMode
}>()

const emit = defineEmits<{
  select: [id: number]
  hover: [id: number | null]
  openDirectory: []
}>()

const host = ref<HTMLDivElement | null>(null)
const unavailable = ref(false)
const labelId = computed(() => props.view === 'tower' ? props.hoveredFloor ?? props.selectedFloor : null)
const label = ref<HTMLElement | null>(null)
let tower: ReturnType<typeof createTowerScene> | undefined

onMounted(() => {
  if (!host.value) return

  try {
    tower = createTowerScene(host.value, {
      onSelect: (id) => emit('select', id),
      onHover: (id) => emit('hover', id),
      onOpenDirectory: () => emit('openDirectory'),
      onLabelPosition(id, x, y, visible) {
        const element = label.value
        if (!element || id !== labelId.value) return

        element.hidden = !visible
        if (visible) element.style.transform = 'translate(' + x + 'px, ' + y + 'px)'
      },
    })
    tower.setFloors(props.floors)
    tower.setSelection(props.selectedFloor)
    tower.setHoveredFloor(props.hoveredFloor)
    tower.setView(props.view)
  } catch {
    tower?.dispose()
    tower = undefined
    unavailable.value = true
  }
})

watch(() => props.floors, (floors) => tower?.setFloors(floors), { flush: 'post' })
watch(() => props.selectedFloor, (id) => tower?.setSelection(id), { flush: 'post' })
watch(() => props.view, (mode) => tower?.setView(mode), { flush: 'post' })
watch(() => props.hoveredFloor, (id) => tower?.setHoveredFloor(id))

onBeforeUnmount(() => tower?.dispose())

defineExpose({
  zoom: (direction: 1 | -1) => tower?.zoom(direction),
  resetView: () => tower?.resetView(),
})
</script>

<template>
  <section class="tower-viewport" aria-label="Interactive 3D tower">
    <div ref="host" class="tower-renderer" aria-hidden="true"></div>
    <span v-if="labelId !== null && !unavailable" :key="labelId" ref="label" class="floor-pin" aria-hidden="true" hidden>
      {{ formatFloorNumber(labelId) }}F
    </span>
    <p v-if="unavailable" class="scene-fallback" role="status">3D view unavailable in this browser.</p>
  </section>
</template>
