import * as THREE from 'three'
import { samePlacement, type AgentPlacementTarget, type PlacementTarget } from '../tower/officeFloor'

interface FloorHit {
  floor: number
  opensDirectory: boolean
  placement: PlacementTarget | null
  agent: AgentPlacementTarget | null
}

interface PressedFloor {
  id: number
  x: number
  y: number
  hit: FloorHit | null
  dragged: boolean
}

interface TowerPointerOptions {
  pickableMeshes(): THREE.Mesh[]
  canOpenDirectory(id: number): boolean
  placementAt(id: number, position: THREE.Vector3): PlacementTarget | null
  agentAt(id: number, position: THREE.Vector3, meshSlotId?: number): AgentPlacementTarget | null
  onOrbit(): void
  onSelect(id: number): void
  onHover(id: number | null): void
  onPlacementHover(target: PlacementTarget | null): void
  onAgentHover(target: AgentPlacementTarget | null): void
  onActivate(target: PlacementTarget): void
  onAgentActivate(target: AgentPlacementTarget): void
  onOpenDirectory?(): void
}

export class TowerPointer {
  private readonly listeners = new AbortController()
  private readonly raycaster = new THREE.Raycaster()
  private readonly cursor = new THREE.Vector2()
  private pressed: PressedFloor | null = null
  private hoveredFloor: number | null = null
  private hoveredPlacement: PlacementTarget | null = null
  private hoveredAgent: AgentPlacementTarget | null = null
  private overDirectory = false

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: THREE.Camera,
    private readonly options: TowerPointerOptions,
  ) {}

  connect() {
    const { canvas } = this
    const { signal } = this.listeners
    canvas.style.cursor = 'grab'
    canvas.addEventListener('pointerdown', this.onDown, { signal })
    canvas.addEventListener('pointermove', this.onMove, { signal })
    canvas.addEventListener('pointerup', this.onUp, { signal })
    canvas.addEventListener('pointercancel', this.onCancel, { signal })
    canvas.addEventListener('pointerleave', this.clearHover, { signal })
    canvas.addEventListener('wheel', this.onOrbit, { signal, capture: true, passive: true })
  }

  clearHover = () => this.reportHover(null)

  dispose() {
    this.listeners.abort()
  }

  private onDown = (event: PointerEvent) => {
    if (this.pressed) {
      this.pressed.dragged = true
      this.onOrbit()
    }
    if (!event.isPrimary || event.button !== 0) return
    this.pressed = { id: event.pointerId, x: event.clientX, y: event.clientY, hit: this.pick(event), dragged: false }
  }

  private onMove = (event: PointerEvent) => {
    const pressed = this.pressed
    if (pressed?.id === event.pointerId && !pressed.dragged && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 5) {
      pressed.dragged = true
      this.onOrbit()
      this.canvas.style.cursor = 'grabbing'
    }
    if (event.pointerType !== 'touch') this.reportHover(pressed?.dragged ? null : this.pick(event))
  }

  private onUp = (event: PointerEvent) => {
    const pressed = this.pressed
    if (pressed?.id !== event.pointerId) return
    const hit = this.pick(event)
    this.pressed = null
    this.reportHover(event.pointerType === 'touch' ? null : hit)

    if (!hit || pressed.dragged || pressed.hit?.floor !== hit.floor || pressed.hit.opensDirectory !== hit.opensDirectory
      || !samePlacement(pressed.hit.placement, hit.placement) || !samePlacement(pressed.hit.agent, hit.agent)) return
    if (hit.opensDirectory) this.options.onOpenDirectory?.()
    else if (hit.agent) this.options.onAgentActivate(hit.agent)
    else if (hit.placement) this.options.onActivate(hit.placement)
    else this.options.onSelect(hit.floor)
  }

  private onCancel = () => {
    this.pressed = null
    this.clearHover()
  }

  private onOrbit = () => this.options.onOrbit()

  private pick(event: PointerEvent): FloorHit | null {
    const bounds = this.canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return null
    this.cursor.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
    this.cursor.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    if (Math.abs(this.cursor.x) > 1 || Math.abs(this.cursor.y) > 1) return null

    this.raycaster.setFromCamera(this.cursor, this.camera)
    const hit = this.raycaster.intersectObjects(this.options.pickableMeshes(), false)[0]
    if (!hit) return null
    const { object, point } = hit
    const floor = object.userData.floorId as number
    const elevator = object.userData.action === 'floor-directory'
    const meshSlotId: unknown = object.userData.agentSlotId
    const agent = elevator ? null : this.options.agentAt(floor, point, typeof meshSlotId === 'number' ? meshSlotId : undefined)
    return {
      floor,
      opensDirectory: elevator && this.options.canOpenDirectory(floor),
      placement: elevator || agent || typeof meshSlotId === 'number' ? null : this.options.placementAt(floor, point),
      agent,
    }
  }

  private reportHover(hit: FloorHit | null) {
    const floor = hit?.floor ?? null
    const overDirectory = hit?.opensDirectory === true
    this.canvas.style.cursor = this.pressed?.dragged ? 'grabbing' : floor !== null || overDirectory ? 'pointer' : 'grab'
    if (overDirectory !== this.overDirectory) {
      this.overDirectory = overDirectory
      this.canvas.title = overDirectory ? 'Floor directory' : ''
    }
    if (floor !== this.hoveredFloor) {
      this.hoveredFloor = floor
      this.options.onHover(floor)
    }
    const placement = hit?.placement ?? null
    if (!samePlacement(this.hoveredPlacement, placement)) {
      this.hoveredPlacement = placement
      this.options.onPlacementHover(placement)
    }
    const agent = hit?.agent ?? null
    if (!samePlacement(this.hoveredAgent, agent)) {
      this.hoveredAgent = agent
      this.options.onAgentHover(agent)
    }
  }
}
