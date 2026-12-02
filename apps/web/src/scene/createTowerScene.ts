import * as THREE from 'three'
import { disposeObjects } from './disposeObjects'
import { TowerCamera, type TowerViewMode } from './TowerCamera'
import { TowerEnvironment } from './TowerEnvironment'
import { TowerFloors } from './TowerFloors'
import { TowerPointer } from './TowerPointer'

export type { TowerViewMode } from './TowerCamera'

interface TowerSceneOptions {
  onSelect(id: number): void
  onHover(id: number | null): void
  onLabelPosition(id: number, x: number, y: number, visible: boolean): void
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
  let towerRevealed = false
  let hasFramed = false
  let frameId = 0
  let previousTime = performance.now()
  let observer: ResizeObserver | undefined
  let disposed = false

  const pointer = new TowerPointer(canvas, camera, {
    pickableMeshes: () => floors.pickableMeshes,
    isTowerView: () => viewMode === 'tower',
    onOrbit: () => towerCamera.handOverOrbit(),
    onSelect: (id) => options.onSelect(id),
    onHover: (id) => options.onHover(id),
    onOpenDirectory: () => options.onOpenDirectory?.(),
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
  }

  function placeLabel() {
    if (viewMode !== 'tower') return
    const id = hoveredFloor ?? selectedFloor
    if (id === null) return
    const anchor = towerRevealed ? floors.getLabelAnchor(id) : undefined
    if (!anchor) {
      options.onLabelPosition(id, 0, 0, false)
      return
    }

    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0)
    const x = -5.66 * THREE.MathUtils.clamp(cameraRight.x * 6, -1, 1)
    const z = -3.17 * THREE.MathUtils.clamp(cameraRight.z * 6, -1, 1)
    anchor.localToWorld(projected.set(x, 1.47, z)).project(camera)
    const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1
    const screenX = (projected.x + 1) * towerCamera.viewportWidth / 2
    const screenY = (1 - projected.y) * towerCamera.viewportHeight / 2
    options.onLabelPosition(id, screenX, screenY, visible)
  }

  function animate(time: number) {
    const deltaSeconds = Math.min((time - previousTime) / 1000, 0.05)
    previousTime = time
    if (!hasFramed && floors.count > 0) {
      hasFramed = true
      frameView(true)
    }
    if (hasFramed) {
      towerCamera.update(deltaSeconds)
      if (viewMode === 'tower' && !towerRevealed && towerCamera.canRevealTower) {
        towerRevealed = true
        updateVisibility()
      }
    }

    const shadowMoved = floors.update({
      deltaSeconds,
      elapsedSeconds: time / 1000,
      reducedMotion: motionPreference.matches,
      wholeView: viewMode === 'tower',
      cameraCenterY: towerCamera.centerY,
      selectedFloor,
      hoveredFloor,
    })
    if (shadowMoved) environment.invalidateShadows()
    renderer.render(scene, camera)
    placeLabel()
    frameId = requestAnimationFrame(animate)
  }

  function onMotionChange() {
    towerCamera.setReducedMotion(motionPreference.matches)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frameId)
    observer?.disconnect()
    motionPreference.removeEventListener('change', onMotionChange)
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
    towerCamera.connect(canvas)
    pointer.connect()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    observer = new ResizeObserver(resize)
    observer.observe(host)
    motionPreference.addEventListener('change', onMotionChange)
    resize()
    frameId = requestAnimationFrame(animate)
  } catch (error) {
    dispose()
    throw error
  }

  return {
    setFloors(ids: readonly number[]) {
      const previousHeight = floors.height
      floors.setFloors(ids, motionPreference.matches)
      const height = floors.height
      environment.setHeight(height)
      towerCamera.setTowerHeight(height)

      if (hasFramed && viewMode === 'tower' && previousHeight !== height) frameView()
      else updateVisibility()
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
    },
    setView(mode: TowerViewMode) {
      if (mode === viewMode) return
      viewMode = mode
      towerRevealed = false
      pointer.clearHover()
      if (hasFramed) frameView()
    },
    setHoveredFloor(id: number | null) {
      hoveredFloor = id
    },
    zoom(direction: 1 | -1) {
      towerCamera.zoom(direction)
    },
    resetView() {
      if (hasFramed) frameView()
    },
    dispose,
  }
}
