import * as THREE from 'three'
import type { AgentPlacementTarget, OfficeFloor, OfficeTeam, PlacementTarget } from '../tower/officeFloor'
import { createFloor } from './createFloor'
import { disposeObjects } from './disposeObjects'
import { FLOOR_HEIGHT } from './floorDimensions'
import { getOfficeSlot, getOfficeSlotAt } from './workstations/officeSlots'

interface FloorView {
  model: ReturnType<typeof createFloor>
  level: number
  progress: number
  team: OfficeTeam | null
}

interface FloorFrame {
  deltaSeconds: number
  reducedMotion: boolean
  wholeView: boolean
  cameraCenterY: number
  selectedFloor: number | null
  hoveredFloor: number | null
  placement: PlacementTarget | null
  activeAgent: AgentPlacementTarget | null
  hoveredAgent: AgentPlacementTarget | null
}

export class TowerFloors {
  readonly group = new THREE.Group()
  readonly pickableMeshes: THREE.Mesh[] = []
  private readonly views = new Map<number, FloorView>()
  private readonly localHit = new THREE.Vector3()

  get count() {
    return this.views.size
  }

  get height() {
    return this.count * FLOOR_HEIGHT
  }

  getActiveLevel(selectedFloor: number | null) {
    const selected = selectedFloor === null ? undefined : this.views.get(selectedFloor)
    return selected?.level ?? Math.max(0, this.count - 1)
  }

  setFloors(floors: readonly OfficeFloor[], reducedMotion: boolean) {
    const startSettled = this.count === 0 || reducedMotion
    const nextIds = new Set(floors.map(({ id }) => id))
    for (const [id, view] of this.views) {
      if (!nextIds.has(id)) {
        view.model.group.removeFromParent()
        disposeObjects(view.model.group)
        this.views.delete(id)
      }
    }

    floors.forEach(({ id, team }, level) => {
      const view = this.views.get(id) ?? this.addFloor(id, level, startSettled ? 1 : 0)
      view.level = level
      if (view.team !== team) {
        view.team = team
        view.model.setTeam(team, reducedMotion)
      }
      this.positionFloor(view)
    })
  }

  setVisibility(whole: boolean, activeLevel: number) {
    for (const { model, level } of this.views.values()) {
      // 上方楼层不参与绘制、阴影和拾取，让镜头始终可以看进当前楼层。
      model.group.visible = whole || (level <= activeLevel && level >= activeLevel - 2)
      model.setContext(!whole && level < activeLevel)
      if (!model.group.visible) {
        model.setHighlight('idle', 0, true)
        model.setPlacement(null, 0, true)
        model.updateOccupancy(0, true)
        model.setAgentHighlights(null, null, 0, true)
      }
    }
    this.refreshPickableMeshes()
  }

  placementAt(id: number, position: THREE.Vector3, canPlaceAgent: boolean): PlacementTarget | null {
    const floor = this.views.get(id)
    if (!floor?.model.group.visible) return null
    if (!floor.team) return { kind: 'team', floorId: id }
    if (!canPlaceAgent) return null

    // 家具可能挡住后方的地板。只有命中办公区的平面，才确定鼠标所在的空格。
    const slot = this.getFloorPointSlot(floor, position)
    if (!slot || floor.team.agents.some(({ slotId }) => slotId === slot.id)) return null
    return { kind: 'agent', floorId: id, slotId: slot.id }
  }

  agentAt(floorId: number, position: THREE.Vector3, meshSlotId?: number): AgentPlacementTarget | null {
    const floor = this.views.get(floorId)
    if (!floor?.model.group.visible || floor.progress < 0.45) return null
    const slotId = meshSlotId ?? this.getFloorPointSlot(floor, position)?.id
    if (slotId === undefined || !floor.model.getAgentAnchor(slotId)) return null
    return { kind: 'agent', floorId, slotId }
  }

  isPlacementAvailable(placement: PlacementTarget) {
    const floor = this.views.get(placement.floorId)
    if (!floor) return false
    if (placement.kind === 'team') return floor.team === null
    return Boolean(floor.team && getOfficeSlot(placement.slotId)
      && !floor.team.agents.some(({ slotId }) => slotId === placement.slotId))
  }

  update({
    deltaSeconds, reducedMotion,
    wholeView, cameraCenterY, selectedFloor, hoveredFloor,
    placement, activeAgent, hoveredAgent,
  }: FloorFrame) {
    let animating = false
    let shadowChanged = false
    let occupancyMoved = false

    for (const [id, view] of this.views) {
      if (view.progress < 1 && (reducedMotion || wholeView
        || Math.abs(view.level * FLOOR_HEIGHT + 1 - cameraCenterY) < FLOOR_HEIGHT * 2.3)) {
        view.progress = reducedMotion ? 1 : Math.min(view.progress + deltaSeconds / 0.62, 1)
        this.positionFloor(view)
        if (view.progress < 1) animating = true
        if (view.model.group.visible) shadowChanged = true
      }

      if (!view.model.group.visible) continue
      const state = id === hoveredFloor ? 'hovered' : id === selectedFloor ? 'selected' : 'idle'
      if (view.model.setHighlight(state, deltaSeconds, reducedMotion)) animating = true
      const guide = placement?.floorId === id
        ? placement.kind === 'team' ? 'team' : getOfficeSlot(placement.slotId) ?? null
        : null
      if (view.model.setPlacement(guide, deltaSeconds, reducedMotion)) animating = true
      const occupancy = view.model.updateOccupancy(deltaSeconds, reducedMotion)
      if (occupancy.revealing || occupancy.moved) animating = true
      if (occupancy.moved) occupancyMoved = true
      if (view.model.setAgentHighlights(
        activeAgent?.floorId === id ? activeAgent.slotId : null,
        hoveredAgent?.floorId === id ? hoveredAgent.slotId : null,
        deltaSeconds,
        reducedMotion,
      )) animating = true
    }

    if (occupancyMoved) this.refreshPickableMeshes()
    return { animating, shadowChanged: shadowChanged || occupancyMoved }
  }

  getLabelAnchor(id: number): THREE.Object3D | undefined {
    const view = this.views.get(id)
    return view?.model.group.visible && view.progress >= 0.45 ? view.model.group : undefined
  }

  getAgentAnchor(target: AgentPlacementTarget): THREE.Object3D | undefined {
    const view = this.views.get(target.floorId)
    return view?.model.group.visible && view.progress >= 0.45 ? view.model.getAgentAnchor(target.slotId) : undefined
  }

  private getFloorPointSlot(floor: FloorView, position: THREE.Vector3) {
    const { x, y, z } = floor.model.group.worldToLocal(this.localHit.copy(position))
    return y >= -0.006 && y <= 0.016 ? getOfficeSlotAt(x, z) : undefined
  }

  private refreshPickableMeshes() {
    this.pickableMeshes.length = 0
    for (const [id, { model }] of this.views) {
      model.group.traverseVisible((object) => {
        if (!(object instanceof THREE.Mesh) || object.userData.ignorePick) return
        object.userData.floorId = id
        this.pickableMeshes.push(object)
      })
    }
  }

  private addFloor(id: number, level: number, progress: number) {
    const model = createFloor()
    const view = { model, level, progress, team: null }
    this.group.add(model.group)
    this.views.set(id, view)
    return view
  }

  private positionFloor({ model, level, progress }: FloorView) {
    const settled = 1 - (1 - progress) ** 3
    model.group.position.y = level * FLOOR_HEIGHT + 0.67 * (1 - settled)
    model.group.scale.y = 0.48 + 0.52 * settled
  }
}
