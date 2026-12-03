export interface OfficeAgent {
  readonly slotId: number
  readonly name: string
}

export interface OfficeTeam {
  readonly name: string
  readonly agents: readonly OfficeAgent[]
}

export interface OfficeFloor {
  readonly id: number
  readonly team: OfficeTeam | null
}

export type PlacementTarget =
  | { readonly kind: 'team'; readonly floorId: number }
  | { readonly kind: 'agent'; readonly floorId: number; readonly slotId: number }

export function samePlacement(left: PlacementTarget | null, right: PlacementTarget | null) {
  if (!left || !right) return left === right
  return left.floorId === right.floorId && left.kind === right.kind
    && (left.kind !== 'agent' || (right.kind === 'agent' && left.slotId === right.slotId))
}
