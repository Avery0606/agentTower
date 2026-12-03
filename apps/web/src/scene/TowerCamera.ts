import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { FLOOR_DEPTH, FLOOR_HEIGHT, FLOOR_WIDTH } from './floorDimensions'

export type TowerViewMode = 'floor' | 'tower'

interface Framing {
  mode: TowerViewMode
  floorLevel: number
  towerHeight: number
}

const FLOOR_DIRECTION = new THREE.Vector3(0.46, 0.38, 1).normalize()
const TOWER_DIRECTION = new THREE.Vector3(0.63, 0.21, 1).normalize()
const WORLD_UP = new THREE.Vector3(0, 1, 0)
const FIELD_OF_VIEW = 39
const VERTICAL_SLOPE = Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2))
const FLOOR_TARGET_Y = 0.92

export class TowerCamera {
  readonly camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 700)
  private readonly controls: OrbitControls
  private readonly offset = new THREE.Vector3()
  private readonly direction = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly corner = new THREE.Vector3()
  private readonly orbit = new THREE.Spherical()
  private readonly shotOrbit = new THREE.Spherical()
  private width = 1
  private height = 1
  private mode: TowerViewMode = 'floor'
  private alignOrbit = false
  private frameOffset = 0.155
  private sideOffset = 0
  private workspaceOpen = false
  private fitDistance = 20
  private desiredDistance: number | null = null
  private desiredCenterY = 0

  constructor(private reducedMotion: boolean) {
    this.camera.position.copy(FLOOR_DIRECTION).multiplyScalar(20)
    this.controls = new OrbitControls(this.camera)
    this.controls.enableDamping = !reducedMotion
    this.controls.dampingFactor = 0.085
    this.controls.enablePan = false
    this.controls.rotateSpeed = 0.72
    this.controls.minPolarAngle = 0.28
    this.controls.maxPolarAngle = Math.PI * 0.498
  }

  connect(canvas: HTMLCanvasElement, onChange: () => void) {
    this.controls.connect(canvas)
    this.controls.addEventListener('change', onChange)
  }

  get centerY() {
    return this.controls.target.y
  }

  get viewportWidth() {
    return this.width
  }

  get viewportHeight() {
    return this.height
  }

  get canRevealTower() {
    return this.orbit.radius > this.fitDistance * 0.52 || this.desiredDistance === null
  }

  setReducedMotion(enabled: boolean) {
    this.reducedMotion = enabled
    this.controls.enableDamping = !enabled
  }

  setWorkspaceOpen(open: boolean) {
    this.workspaceOpen = open
  }

  setTowerHeight(height: number) {
    this.camera.far = Math.max(700, height * 5 + 400)
    this.camera.updateProjectionMatrix()
  }

  frame(framing: Framing, immediate: boolean) {
    const { mode, floorLevel, towerHeight } = framing
    this.mode = mode
    const direction = mode === 'tower' ? TOWER_DIRECTION : FLOOR_DIRECTION
    if (mode === 'tower') this.desiredCenterY = (towerHeight + 0.62) / 2
    else this.focusFloor(floorLevel)

    this.fitDistance = this.measureFit(direction, framing)
    this.desiredDistance = this.fitDistance
    this.shotOrbit.setFromVector3(direction)
    this.alignOrbit = true
    this.setDistanceBounds()

    if (immediate) {
      this.controls.target.set(0, this.desiredCenterY, 0)
      this.camera.position.copy(this.controls.target).addScaledVector(direction, this.fitDistance)
      this.controls.update()
      this.frameOffset = this.frameOffsetForView()
      this.sideOffset = this.sideOffsetForView()
      this.applyViewOffset()
      this.handOverOrbit()
    }
  }

  focusFloor(level: number) {
    this.desiredCenterY = level * FLOOR_HEIGHT + FLOOR_TARGET_Y
  }

  resize(width: number, height: number, framing?: Framing) {
    if (width === this.width && height === this.height) return false
    this.width = width
    this.height = height
    this.applyViewOffset()

    if (framing) {
      const zoomRatio = (this.desiredDistance ?? this.cameraDistance()) / this.fitDistance
      if (this.alignOrbit) {
        this.direction.setFromSpherical(this.shotOrbit)
      } else {
        this.direction.subVectors(this.camera.position, this.controls.target).normalize()
      }
      this.fitDistance = this.measureFit(this.direction, framing)
      this.setDistanceBounds()
      this.desiredDistance = this.clampDistance(this.fitDistance * zoomRatio)
    }
    return true
  }

  update(deltaSeconds: number) {
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-6.5 * deltaSeconds)
    this.orbit.setFromVector3(this.offset.subVectors(this.camera.position, this.controls.target))

    const wantedOffset = this.frameOffsetForView()
    const wantedSideOffset = this.sideOffsetForView()
    if (this.frameOffset !== wantedOffset || this.sideOffset !== wantedSideOffset) {
      this.frameOffset = this.easeOffset(this.frameOffset, wantedOffset, ease)
      this.sideOffset = this.easeOffset(this.sideOffset, wantedSideOffset, ease)
      this.applyViewOffset()
    }

    if (this.alignOrbit) {
      // 跨过 ±π 时也沿最短的圆弧切换镜头。
      const thetaDelta = this.shotOrbit.theta - this.orbit.theta
      const turn = Math.atan2(Math.sin(thetaDelta), Math.cos(thetaDelta))
      this.orbit.theta += turn * ease
      this.orbit.phi = THREE.MathUtils.lerp(this.orbit.phi, this.shotOrbit.phi, ease)
      if (Math.abs(turn) + Math.abs(this.orbit.phi - this.shotOrbit.phi) < 0.002 || ease === 1) {
        this.orbit.theta = this.shotOrbit.theta
        this.orbit.phi = this.shotOrbit.phi
        this.alignOrbit = false
      }
    }

    const centerY = THREE.MathUtils.lerp(this.controls.target.y, this.desiredCenterY, ease)
    this.controls.target.y = Math.abs(centerY - this.desiredCenterY) < 0.001 ? this.desiredCenterY : centerY
    const movingDistance = this.desiredDistance !== null
    if (this.desiredDistance !== null) {
      this.orbit.radius = THREE.MathUtils.lerp(this.orbit.radius, this.desiredDistance, ease)
      if (Math.abs(this.orbit.radius - this.desiredDistance) < 0.012) {
        this.orbit.radius = this.desiredDistance
        this.desiredDistance = null
      }
    }

    this.camera.position.copy(this.controls.target).add(this.offset.setFromSpherical(this.orbit))
    const orbitChanged = this.controls.update()
    if (movingDistance && this.desiredDistance === null) this.setDistanceBounds()
    return orbitChanged || this.alignOrbit || this.desiredDistance !== null
      || this.controls.target.y !== this.desiredCenterY
      || this.frameOffset !== wantedOffset || this.sideOffset !== wantedSideOffset
  }

  zoom(direction: 1 | -1) {
    const distance = (this.desiredDistance ?? this.cameraDistance()) / 1.2 ** direction
    this.desiredDistance = this.clampDistance(distance)
  }

  handOverOrbit() {
    this.alignOrbit = false
    this.desiredDistance = null
    this.setDistanceBounds()
  }

  dispose() {
    if (this.controls.domElement) this.controls.dispose()
  }

  private cameraDistance() {
    return this.camera.position.distanceTo(this.controls.target)
  }

  private setDistanceBounds() {
    const current = this.cameraDistance()
    this.controls.minDistance = Math.min(current, this.fitDistance * 0.32)
    this.controls.maxDistance = Math.max(current, this.fitDistance * (this.mode === 'tower' ? 1.85 : 1.55))
  }

  private clampDistance(distance: number) {
    return THREE.MathUtils.clamp(distance, this.controls.minDistance, this.controls.maxDistance)
  }

  private frameOffsetForView() {
    if (this.mode === 'tower') return 0.045
    const base = this.width < 640 ? 0.105 : 0.155
    return this.workspaceOpen && this.workspaceIsSheet() ? base + 0.135 : base
  }

  private sideOffsetForView() {
    return this.mode === 'floor' && this.workspaceOpen && !this.workspaceIsSheet() ? 0.115 : 0
  }

  private workspaceIsSheet() {
    return this.width <= 760 || this.height <= 510
  }

  private easeOffset(current: number, desired: number, ease: number) {
    const next = THREE.MathUtils.lerp(current, desired, ease)
    return Math.abs(next - desired) < 0.0005 ? desired : next
  }

  private applyViewOffset() {
    // 给电梯控件和对话面板留出空间，保持当前镜头方向。
    this.camera.setViewOffset(
      this.width, this.height, this.width * this.sideOffset, this.height * this.frameOffset, this.width, this.height,
    )
  }

  private measureFit(shotDirection: THREE.Vector3, { mode, floorLevel, towerHeight }: Framing) {
    const whole = mode === 'tower'
    const floorY = floorLevel * FLOOR_HEIGHT
    const yRange = whole ? [-0.75, towerHeight + 1.48] : [floorY - 0.25, floorY + FLOOR_HEIGHT]
    const spanX = FLOOR_WIDTH / 2 + (whole ? 0.95 : 0.16)
    const spanZ = FLOOR_DEPTH / 2 + (whole ? 0.70 : 0.17)
    const usableWidth = this.width < 640 ? 0.88 : 0.73
    const usableHeight = whole ? 0.77 : 0.71
    const horizontalSlope = VERTICAL_SLOPE * this.width / this.height
    this.right.crossVectors(WORLD_UP, shotDirection).normalize()
    this.up.crossVectors(shotDirection, this.right)

    // 取能容纳包围盒八个角的最小相机距离。
    let distance = 0
    for (const x of [-spanX, spanX]) {
      for (const y of yRange) {
        for (const z of [-spanZ, spanZ]) {
          this.corner.set(x, y - this.desiredCenterY, z)
          const horizontal = Math.abs(this.corner.dot(this.right)) / (horizontalSlope * usableWidth)
          const vertical = Math.abs(this.corner.dot(this.up)) / (VERTICAL_SLOPE * usableHeight)
          distance = Math.max(distance, this.corner.dot(shotDirection) + Math.max(horizontal, vertical))
        }
      }
    }
    return distance
  }
}
