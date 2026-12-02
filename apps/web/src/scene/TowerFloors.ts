import * as THREE from 'three'
import { createFloor, FLOOR_HEIGHT } from './createFloor'
import { disposeObjects } from './disposeObjects'

interface FloorView {
  model: ReturnType<typeof createFloor>
  meshes: THREE.Mesh[]
  level: number
  progress: number
}

interface FloorFrame {
  deltaSeconds: number
  elapsedSeconds: number
  reducedMotion: boolean
  wholeView: boolean
  cameraCenterY: number
  selectedFloor: number | null
  hoveredFloor: number | null
}

export class TowerFloors {
  readonly group = new THREE.Group()
  readonly pickableMeshes: THREE.Mesh[] = []
  private readonly views = new Map<number, FloorView>()
  private visibleThroughLevel = 0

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

  setFloors(ids: readonly number[], reducedMotion: boolean) {
    const startSettled = this.count === 0 || reducedMotion
    const nextIds = new Set(ids)
    for (const [id, view] of this.views) {
      if (!nextIds.has(id)) {
        view.model.group.removeFromParent()
        disposeObjects(view.model.group)
        this.views.delete(id)
      }
    }

    ids.forEach((id, level) => {
      const view = this.views.get(id) ?? this.addFloor(id, level, startSettled ? 1 : 0)
      view.level = level
      this.positionFloor(view)
    })
  }

  setVisibility(whole: boolean, activeLevel: number) {
    this.visibleThroughLevel = whole ? this.count - 1 : activeLevel
    this.pickableMeshes.length = 0

    for (const { model, level, meshes } of this.views.values()) {
      // 上方楼层不参与绘制、阴影和拾取，让镜头始终可以看进当前楼层。
      model.group.visible = whole || (level <= activeLevel && level >= activeLevel - 2)
      model.setContext(!whole && level < activeLevel)
      if (whole || level === activeLevel) this.pickableMeshes.push(...meshes)
    }
  }

  update({ deltaSeconds, elapsedSeconds, reducedMotion, wholeView, cameraCenterY, selectedFloor, hoveredFloor }: FloorFrame) {
    let shadowChanged = false
    const highlightTime = reducedMotion ? 0 : elapsedSeconds

    for (const [id, view] of this.views) {
      if (view.progress < 1 && (reducedMotion || wholeView
        || Math.abs(view.level * FLOOR_HEIGHT + 1 - cameraCenterY) < FLOOR_HEIGHT * 2.3)) {
        view.progress = reducedMotion ? 1 : Math.min(view.progress + deltaSeconds / 0.62, 1)
        this.positionFloor(view)
        if (view.level <= this.visibleThroughLevel) shadowChanged = true
      }

      const state = id === selectedFloor ? 'selected' : id === hoveredFloor ? 'hovered' : 'idle'
      view.model.setHighlight(state, highlightTime)
    }

    return shadowChanged
  }

  getLabelAnchor(id: number): THREE.Object3D | undefined {
    const view = this.views.get(id)
    return view && view.progress >= 0.45 ? view.model.group : undefined
  }

  private addFloor(id: number, level: number, progress: number) {
    const model = createFloor()
    const meshes: THREE.Mesh[] = []
    model.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.userData.floorId = id
        meshes.push(object)
      }
    })

    const view = { model, meshes, level, progress }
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
