export interface OfficeAgent {
  readonly slotId: number
  readonly name: string
  readonly skills: readonly string[]
  readonly mcpTools: readonly string[]
  readonly systemPrompt: string
}

export interface OfficeTeam {
  readonly name: string
  readonly agents: readonly OfficeAgent[]
  readonly leaderSlotId: number | null
}

export interface OfficeFloor {
  readonly id: number
  readonly team: OfficeTeam | null
}

export interface AgentPlacementTarget {
  readonly kind: 'agent'
  readonly floorId: number
  readonly slotId: number
}

export type PlacementTarget = { readonly kind: 'team'; readonly floorId: number } | AgentPlacementTarget

export function samePlacement(left: PlacementTarget | null, right: PlacementTarget | null) {
  if (!left || !right) return left === right
  return left.floorId === right.floorId && left.kind === right.kind
    && (left.kind !== 'agent' || (right.kind === 'agent' && left.slotId === right.slotId))
}
