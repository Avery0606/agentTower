<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { createTowerScene, type TowerViewMode } from '../scene/createTowerScene'
import { OFFICE_SLOTS } from '../scene/workstations/officeSlots'
import { samePlacement, type OfficeFloor, type PlacementTarget } from '../tower/officeFloor'
import { formatFloorNumber } from '../tower/useTowerFloors'

const props = defineProps<{
  floors: readonly OfficeFloor[]
  selectedFloor: number
  hoveredFloor: number | null
  placement: PlacementTarget | null
  placementError: string
  view: TowerViewMode
}>()

const emit = defineEmits<{
  select: [id: number]
  hover: [id: number | null]
  openDirectory: []
  activate: [target: PlacementTarget]
  cancelPlacement: []
  commitPlacement: [name: string]
}>()

const viewport = ref<HTMLElement | null>(null)
const host = ref<HTMLDivElement | null>(null)
const unavailable = ref(false)
const labelId = computed(() => props.view === 'tower' ? props.hoveredFloor ?? props.selectedFloor : null)
const label = ref<HTMLElement | null>(null)
const placementHint = ref<HTMLElement | null>(null)
const placementForm = ref<HTMLFormElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
const draftName = ref('')
const keyboardTarget = shallowRef<PlacementTarget | null>(null)
const lockedTarget = computed(() => props.placement ?? keyboardTarget.value)
const selectedTeam = computed(() => props.floors.find(({ id }) => id === props.selectedFloor)?.team ?? null)
const emptySlots = computed(() => {
  const team = selectedTeam.value
  return team ? OFFICE_SLOTS.filter(({ id }) => !team.agents.some(({ slotId }) => slotId === id)) : []
})
const keyboardHint = computed(() => {
  const team = selectedTeam.value
  if (!team) return '当前楼层为空，按回车新建团队。'
  return team.name + '，' + team.agents.length + ' 位 Agent。'
    + (emptySlots.value.length ? '使用方向键选择空工位，按回车新建 Agent。' : '办公区工位已满。')
})
let tower: ReturnType<typeof createTowerScene> | undefined
const lastProjection = { target: null as PlacementTarget | null, x: 0, y: 0, visible: false }

function projectPlacement(target: PlacementTarget | null, x: number, y: number, visible: boolean) {
  lastProjection.target = target
  lastProjection.x = x
  lastProjection.y = y
  lastProjection.visible = visible
  const hint = placementHint.value
  if (hint) {
    hint.hidden = !target || !visible || props.placement !== null
    if (!hint.hidden && target) {
      const text = target.kind === 'team' ? '新建团队' : '新建 Agent'
      if (hint.textContent !== text) hint.textContent = text
      hint.style.left = x + 'px'
      hint.style.top = y + 'px'
    }
  }

  const form = placementForm.value
  const surface = host.value
  if (!form || !surface || !props.placement || !samePlacement(props.placement, target)) return
  if (!visible) {
    form.style.removeProperty('left')
    form.style.removeProperty('top')
    return
  }

  const sidePadding = form.offsetWidth / 2 + 12
  const minY = form.offsetHeight + 16
  form.style.left = Math.max(sidePadding, Math.min(surface.clientWidth - sidePadding, x)) + 'px'
  form.style.top = Math.max(minY, Math.min(surface.clientHeight - 80, y - 15)) + 'px'
}

function onSceneKey(event: KeyboardEvent) {
  const activate = event.key === 'Enter' || event.key === ' '
  const offset = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1
    : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
  if (props.placement || (!activate && !offset)) return

  const floorId = props.selectedFloor
  if (!selectedTeam.value) {
    if (!activate) return
    event.preventDefault()
    emit('activate', { kind: 'team', floorId })
    return
  }

  const openSlots = emptySlots.value
  if (!openSlots.length) return
  event.preventDefault()
  const current = keyboardTarget.value
  const index = current?.kind === 'agent' ? openSlots.findIndex(({ id }) => id === current.slotId) : -1
  const next = index < 0 ? (offset < 0 ? openSlots.length - 1 : 0)
    : (index + offset + openSlots.length) % openSlots.length
  const target: PlacementTarget = { kind: 'agent', floorId, slotId: openSlots[next].id }

  if (activate) emit('activate', target)
  else keyboardTarget.value = target
}

onMounted(() => {
  if (!host.value) return

  try {
    tower = createTowerScene(host.value, {
      onSelect: (id) => emit('select', id),
      onHover: (id) => emit('hover', id),
      onOpenDirectory: () => emit('openDirectory'),
      onActivate: (target) => emit('activate', target),
      onPlacementPosition: projectPlacement,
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
    tower.setPlacementTarget(lockedTarget.value)
  } catch {
    tower?.dispose()
    tower = undefined
    unavailable.value = true
  }
})

watch(() => props.floors, (floors) => tower?.setFloors(floors), { flush: 'post' })
watch(() => props.selectedFloor, (id) => {
  keyboardTarget.value = null
  tower?.setSelection(id)
}, { flush: 'post' })
watch(() => props.view, (mode) => tower?.setView(mode), { flush: 'post' })
watch(() => props.hoveredFloor, (id) => tower?.setHoveredFloor(id))
watch(lockedTarget, (target) => tower?.setPlacementTarget(target), { flush: 'post' })
watch(() => props.placementError, (error) => {
  if (error) nameInput.value?.focus({ preventScroll: true })
}, { flush: 'post' })
watch(() => props.placement, (target, previous) => {
  if (target) {
    draftName.value = ''
    projectPlacement(lastProjection.target, lastProjection.x, lastProjection.y, lastProjection.visible)
    nameInput.value?.focus({ preventScroll: true })
  } else if (previous && document.activeElement === document.body) {
    viewport.value?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

onBeforeUnmount(() => tower?.dispose())

defineExpose({
  zoom: (direction: 1 | -1) => tower?.zoom(direction),
  resetView: () => tower?.resetView(),
})
</script>

<template>
  <section
    ref="viewport"
    class="tower-viewport"
    tabindex="0"
    aria-label="Interactive 3D tower"
    aria-describedby="tower-keyboard-hint"
    @keydown.self="onSceneKey"
    @blur.self="keyboardTarget = null"
  >
    <div ref="host" class="tower-renderer" aria-hidden="true" @pointermove="keyboardTarget = null"></div>
    <span v-if="labelId !== null && !unavailable" :key="labelId" ref="label" class="floor-pin" aria-hidden="true" hidden>
      {{ formatFloorNumber(labelId) }}F
    </span>

    <span ref="placementHint" class="placement-hint" lang="zh-CN" aria-hidden="true" hidden></span>
    <form
      v-if="placement"
      :key="placement.kind + placement.floorId + (placement.kind === 'agent' ? '-' + placement.slotId : '')"
      ref="placementForm"
      class="placement-form"
      lang="zh-CN"
      aria-labelledby="placement-name-label"
      @submit.prevent="emit('commitPlacement', draftName)"
      @keydown.esc.stop.prevent="emit('cancelPlacement')"
    >
      <label id="placement-name-label" for="placement-name">
        {{ placement.kind === 'team' ? '团队名称' : 'Agent 名称' }}
      </label>
      <input
        id="placement-name"
        ref="nameInput"
        v-model="draftName"
        autocomplete="off"
        :aria-invalid="placementError ? 'true' : undefined"
        :aria-describedby="placementError ? 'placement-error' : undefined"
      />
      <p v-if="placementError" id="placement-error" class="placement-error" role="alert">{{ placementError }}</p>
      <div class="placement-actions">
        <button type="submit">{{ placement.kind === 'team' ? '创建团队' : '创建 Agent' }}</button>
        <button type="button" @click="emit('cancelPlacement')">取消</button>
      </div>
    </form>

    <p id="tower-keyboard-hint" class="sr-only" lang="zh-CN">{{ keyboardHint }}</p>
    <p v-if="unavailable" class="scene-fallback" role="status">3D view unavailable in this browser.</p>
  </section>
</template>
