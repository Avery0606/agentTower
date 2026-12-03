import * as THREE from 'three'
import { samePlacement, type AgentPlacementTarget, type OfficeFloor, type PlacementTarget } from '../tower/officeFloor'
import { disposeObjects } from './disposeObjects'
import { FLOOR_DEPTH, FLOOR_WIDTH } from './floorDimensions'
import { TowerCamera, type TowerViewMode } from './TowerCamera'
import { TowerEnvironment } from './TowerEnvironment'
import { TowerFloors } from './TowerFloors'
import { TowerPointer } from './TowerPointer'
import { getOfficeSlot } from './workstations/officeSlots'

export type { TowerViewMode } from './TowerCamera'

interface TowerSceneOptions {
  onSelect(id: number): void
  onHover(id: number | null): void
  onLabelPosition(id: number, x: number, y: number, visible: boolean): void
  onActivate(target: PlacementTarget): void
  onPlacementPosition(target: PlacementTarget | null, x: number, y: number, visible: boolean): void
  onAgentActivate(target: AgentPlacementTarget): void
  onAgentPosition(target: AgentPlacementTarget | null, x: number, y: number, visible: boolean): void
  onOpenDirectory?(): void
}

export function createTowerScene(host: HTMLElement, options: TowerSceneOptions) {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setClearAlpha(0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.2
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const canvas = renderer.domElement
  const environment = new TowerEnvironment(scene)
  const floors = new TowerFloors()
  scene.add(floors.group)
  const towerCamera = new TowerCamera(motionPreference.matches)
  const { camera } = towerCamera

  let viewMode: TowerViewMode = 'floor'
  let selectedFloor: number | null = null
  let hoveredFloor: number | null = null
  let hoveredPlacement: PlacementTarget | null = null
  let lockedPlacement: PlacementTarget | null = null
  let hoveredAgent: AgentPlacementTarget | null = null
  let activeAgent: AgentPlacementTarget | null = null
  let towerRevealed = false
  let hasFramed = false
  let frameId: number | null = null
  let previousTime: number | null = null
  let observer: ResizeObserver | undefined
  let disposed = false

  const pointer = new TowerPointer(canvas, camera, {
    pickableMeshes: () => floors.pickableMeshes,
    canOpenDirectory: (id) => viewMode === 'floor' && floors.getActiveLevel(id) === floors.getActiveLevel(selectedFloor),
    placementAt: (id, point) => floors.placementAt(id, point, viewMode === 'floor' && id === selectedFloor),
    agentAt: (id, point, meshSlotId) => viewMode === 'floor' && id === selectedFloor ? floors.agentAt(id, point, meshSlotId) : null,
    onOrbit: () => towerCamera.handOverOrbit(),
    onSelect: (id) => options.onSelect(id),
    onHover: (id) => {
      setHoveredFloor(id)
      options.onHover(id)
    },
    onOpenDirectory: () => options.onOpenDirectory?.(),
    onPlacementHover: (target) => {
      hoveredPlacement = target
      requestRender()
    },
    onActivate: (target) => options.onActivate(target),
    onAgentHover: (target) => {
      hoveredAgent = target
      requestRender()
    },
    onAgentActivate: (target) => options.onAgentActivate(target),
  })

  const cameraRight = new THREE.Vector3()
  const projected = new THREE.Vector3()

  function framing() {
    return { mode: viewMode, floorLevel: floors.getActiveLevel(selectedFloor), towerHeight: floors.height }
  }

  function updateVisibility() {
    const whole = viewMode === 'tower' && towerRevealed
    const level = floors.getActiveLevel(selectedFloor)
    floors.setVisibility(whole, level)
    environment.setVisibility(whole, level, floors.height)
  }

  function frameView(immediate = false) {
    const snap = immediate || motionPreference.matches
    towerCamera.frame(framing(), snap)
    if (snap && viewMode === 'tower') towerRevealed = true
    updateVisibility()
  }

  function resize() {
    const width = Math.max(1, host.clientWidth)
    const height = Math.max(1, host.clientHeight)
    if (!towerCamera.resize(width, height, hasFramed ? framing() : undefined)) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setSize(width, height, false)
    requestRender()
  }

  function placeLabel() {
    const id = hoveredFloor ?? (viewMode === 'tower' && towerRevealed ? selectedFloor : null)
    if (id === null) return
    const anchor = floors.getLabelAnchor(id)
    if (!anchor) {
      options.onLabelPosition(id, 0, 0, false)
      return
    }

    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0)
    const x = -(FLOOR_WIDTH / 2 + 0.16) * THREE.MathUtils.clamp(cameraRight.x * 6, -1, 1)
    const z = -(FLOOR_DEPTH / 2 + 0.17) * THREE.MathUtils.clamp(cameraRight.z * 6, -1, 1)
    anchor.localToWorld(projected.set(x, 1.47, z)).project(camera)
    const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1
    const screenX = (projected.x + 1) * towerCamera.viewportWidth / 2
    const screenY = (1 - projected.y) * towerCamera.viewportHeight / 2
    options.onLabelPosition(id, screenX, screenY, visible)
  }

  function placeAction(target: PlacementTarget | null) {
    const anchor = target ? floors.getLabelAnchor(target.floorId) : undefined
    if (!target || !anchor) {
      options.onPlacementPosition(target, 0, 0, false)
      return
    }

    if (target.kind === 'agent') {
      const slot = getOfficeSlot(target.slotId)
      if (!slot) {
        options.onPlacementPosition(null, 0, 0, false)
        return
      }
      projected.set(slot.x, 0.035, slot.z)
    } else if (viewMode === 'floor' && target.floorId !== selectedFloor) {
      // 在层间剖切位置，用靠镜头的一侧露出的地面作锚点。
      const distance = Math.hypot(camera.position.x, camera.position.z) || 1
      projected.set(
        camera.position.x / distance * FLOOR_WIDTH * 0.43,
        0.035,
        camera.position.z / distance * FLOOR_DEPTH * 0.43,
      )
    } else {
      projected.set(0, 0.035, 0)
    }

    anchor.localToWorld(projected).project(camera)
    const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1
    options.onPlacementPosition(
      target,
      (projected.x + 1) * towerCamera.viewportWidth / 2,
      (1 - projected.y) * towerCamera.viewportHeight / 2,
      visible,
    )
  }

  function placeAgent(target: AgentPlacementTarget | null) {
    const anchor = target && floors.getAgentAnchor(target)
    if (!anchor) {
      options.onAgentPosition(null, 0, 0, false)
      return
    }

    anchor.getWorldPosition(projected).project(camera)
    const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1
    options.onAgentPosition(
      target,
      (projected.x + 1) * towerCamera.viewportWidth / 2,
      (1 - projected.y) * towerCamera.viewportHeight / 2,
      visible,
    )
  }

  function agentOnSelectedFloor(target: AgentPlacementTarget | null) {
    return viewMode === 'floor' && target?.floorId === selectedFloor ? target : null
  }

  function requestRender() {
    if (!disposed && frameId === null) frameId = requestAnimationFrame(renderFrame)
  }

  function setHoveredFloor(id: number | null) {
    if (hoveredFloor === id) return
    hoveredFloor = id
    requestRender()
  }

  function renderFrame(time: number) {
    const deltaSeconds = previousTime === null ? 1 / 60 : Math.min((time - previousTime) / 1000, 0.05)
    previousTime = time
    if (!hasFramed && floors.count > 0) {
      hasFramed = true
      frameView(true)
    }
    const cameraMoving = hasFramed && towerCamera.update(deltaSeconds)
    if (hasFramed && viewMode === 'tower' && !towerRevealed && towerCamera.canRevealTower) {
      towerRevealed = true
      updateVisibility()
    }

    const candidate = lockedPlacement ?? hoveredPlacement
    const placement = candidate && floors.isPlacementAvailable(candidate) ? candidate : null
    const focusedAgent = agentOnSelectedFloor(activeAgent)
    const pointedAgent = agentOnSelectedFloor(hoveredAgent)
    const { animating, shadowChanged } = floors.update({
      deltaSeconds,
      reducedMotion: motionPreference.matches,
      wholeView: viewMode === 'tower',
      cameraCenterY: towerCamera.centerY,
      selectedFloor,
      hoveredFloor,
      placement,
      activeAgent: focusedAgent,
      hoveredAgent: pointedAgent,
    })
    if (shadowChanged) environment.invalidateShadows()
    renderer.render(scene, camera)
    placeLabel()
    placeAction(placement)
    placeAgent(pointedAgent ?? focusedAgent)
    frameId = null
    if (cameraMoving || animating) requestRender()
    else previousTime = null
  }

  function onMotionChange() {
    towerCamera.setReducedMotion(motionPreference.matches)
    requestRender()
  }

  function onContextRestored() {
    environment.invalidateShadows()
    requestRender()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (frameId !== null) cancelAnimationFrame(frameId)
    observer?.disconnect()
    motionPreference.removeEventListener('change', onMotionChange)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
    pointer.dispose()
    towerCamera.dispose()
    disposeObjects(scene)
    environment.dispose()
    renderer.dispose()
    canvas.remove()
  }

  try {
    canvas.setAttribute('aria-hidden', 'true')
    host.appendChild(canvas)
    // OrbitControls 监听画布所在文档的组合键，连接时画布需要已挂载。
    towerCamera.connect(canvas, requestRender)
    pointer.connect()
    canvas.addEventListener('webglcontextrestored', onContextRestored)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    observer = new ResizeObserver(resize)
    observer.observe(host)
    motionPreference.addEventListener('change', onMotionChange)
    resize()
    requestRender()
  } catch (error) {
    dispose()
    throw error
  }

  return {
    setFloors(state: readonly OfficeFloor[]) {
      const previousHeight = floors.height
      floors.setFloors(state, motionPreference.matches)
      pointer.clearHover()
      const height = floors.height
      environment.setHeight(height)
      towerCamera.setTowerHeight(height)

      if (hasFramed && viewMode === 'tower' && previousHeight !== height) frameView()
      else updateVisibility()
      requestRender()
    },
    setSelection(id: number | null) {
      if (selectedFloor === id) return
      selectedFloor = id
      if (hasFramed && viewMode === 'floor') {
        // 电梯换层只移动镜头的关注高度。
        towerCamera.focusFloor(floors.getActiveLevel(id))
        updateVisibility()
        pointer.clearHover()
      }
      requestRender()
    },
    setView(mode: TowerViewMode) {
      if (mode === viewMode) return
      viewMode = mode
      towerRevealed = false
      pointer.clearHover()
      if (hasFramed) frameView()
      requestRender()
    },
    setHoveredFloor,
    setPlacementTarget(target: PlacementTarget | null) {
      if (samePlacement(lockedPlacement, target)) return
      lockedPlacement = target
      requestRender()
    },
    setActiveAgent(target: AgentPlacementTarget | null) {
      if (samePlacement(activeAgent, target)) return
      activeAgent = target
      requestRender()
    },
    setWorkspaceOpen(open: boolean) {
      towerCamera.setWorkspaceOpen(open)
      pointer.clearHover()
      requestRender()
    },
    zoom(direction: 1 | -1) {
      towerCamera.zoom(direction)
      requestRender()
    },
    resetView() {
      if (!hasFramed) return
      frameView()
      requestRender()
    },
    dispose,
  }
}
