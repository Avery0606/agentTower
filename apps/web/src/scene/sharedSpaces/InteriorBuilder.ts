import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type MeshStandardMaterialParameters,
  type Shape,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const finishes = {
  oak: { color: 0x89694e, roughness: 0.68 },
  walnut: { color: 0x674638, roughness: 0.58 },
  stone: { color: 0xb4b2a8, roughness: 0.57 },
  graphite: { color: 0x27343e, roughness: 0.65 },
  steel: { color: 0x879ba4, roughness: 0.33, metalness: 0.53 },
  brass: { color: 0xa7845b, roughness: 0.46, metalness: 0.43 },
  ivory: { color: 0xcbbfa8, roughness: 0.66 },
  fabric: { color: 0x447a76, roughness: 0.88 },
  rug: { color: 0x303a48, roughness: 1 },
  glass: { color: 0x648d99, roughness: 0.24, transparent: true, opacity: 0.23, depthWrite: false },
  accent: { color: 0x50768b, roughness: 0.76 },
  green: { color: 0x477453, roughness: 0.89 },
  leaf: { color: 0x789264, roughness: 0.86 },
  soil: { color: 0x302a24, roughness: 0.98 },
  workspace: { color: 0x74695a, roughness: 0.89 },
  floorJoint: { color: 0x675c4f, roughness: 0.93 },
  screen: { color: 0x222f3e, roughness: 0.28 },
  light: { color: 0xe9c796, emissive: 0xe9bd7e, emissiveIntensity: 0.48, roughness: 0.62 },
  robotShell: { color: 0xe4dfd2, roughness: 0.58 },
  robotFace: { color: 0x14242c, roughness: 0.32 },
  robotSignal: { color: 0x98eadb, emissive: 0x69d5c6, emissiveIntensity: 1.3, roughness: 0.38 },
} satisfies Record<string, MeshStandardMaterialParameters>

type Finish = keyof typeof finishes
type Dimensions = readonly [number, number, number]

const primitives = {
  box: () => new BoxGeometry(1, 1, 1),
  roundBox: () => new RoundedBoxGeometry(1, 1, 1, 1, 0.065),
  cylinder: () => new CylinderGeometry(1, 1, 1, 16),
  ellipsoid: () => new SphereGeometry(0.5, 12, 8),
}

type Primitive = keyof typeof primitives
type Batch = { primitive: Primitive; finish: Finish; transforms: Matrix4[] }
type Profile = { finish: Finish; outline: Shape; height: number; position: Vector3 }
const up = new Vector3(0, 1, 0)

export class InteriorBuilder {
  private readonly batches = new Map<string, Batch>()
  private readonly profiles: Profile[] = []
  private offset = new Vector3()

  place(offset: Dimensions, assemble: (builder: InteriorBuilder) => void) {
    const previous = this.offset
    this.offset = previous.clone().add(new Vector3(...offset))
    try {
      assemble(this)
    } finally {
      this.offset = previous
    }
  }

  box(finish: Finish, size: Dimensions, position: Dimensions, yaw = 0) {
    this.add('box', finish, size, position, yaw)
  }

  roundBox(finish: Finish, size: Dimensions, position: Dimensions, yaw = 0) {
    this.add('roundBox', finish, size, position, yaw)
  }

  cylinder(finish: Finish, radius: number, height: number, position: Dimensions) {
    this.add('cylinder', finish, [radius, height, radius], position, 0)
  }

  ellipsoid(finish: Finish, size: Dimensions, position: Dimensions, yaw = 0) {
    this.add('ellipsoid', finish, size, position, yaw)
  }

  profile(finish: Finish, outline: Shape, height: number, position: Dimensions) {
    this.profiles.push({ finish, outline, height, position: new Vector3(...position).add(this.offset) })
  }

  private add(primitive: Primitive, finish: Finish, size: Dimensions, position: Dimensions, yaw: number) {
    const key = primitive + ':' + finish
    let batch = this.batches.get(key)
    if (!batch) {
      batch = { primitive, finish, transforms: [] }
      this.batches.set(key, batch)
    }

    batch.transforms.push(new Matrix4().compose(
      new Vector3(...position).add(this.offset),
      new Quaternion().setFromAxisAngle(up, yaw),
      new Vector3(...size),
    ))
  }

  build() {
    const group = new Group()
    group.name = 'Shared spaces'
    const geometries = new Map<Primitive, BufferGeometry>()
    const materials = new Map<Finish, MeshStandardMaterial>()

    function materialFor(finish: Finish) {
      let material = materials.get(finish)
      if (!material) {
        material = new MeshStandardMaterial(finishes[finish])
        materials.set(finish, material)
      }
      return material
    }

    // 同一楼层上相同形状与材质的零件共用一次绘制。
    for (const { primitive, finish, transforms } of this.batches.values()) {
      let geometry = geometries.get(primitive)
      if (!geometry) {
        geometry = primitives[primitive]()
        geometries.set(primitive, geometry)
      }
      const material = materialFor(finish)
      const mesh = new InstancedMesh(geometry, material, transforms.length)
      mesh.name = 'Shared spaces · ' + finish
      transforms.forEach((transform, index) => mesh.setMatrixAt(index, transform))
      mesh.instanceMatrix.needsUpdate = true
      mesh.castShadow = !material.transparent && !('emissive' in finishes[finish]) && finish !== 'rug' && finish !== 'floorJoint'
      mesh.receiveShadow = !material.transparent
      group.add(mesh)
    }

    for (const { finish, outline, height, position } of this.profiles) {
      const geometry = new ExtrudeGeometry(outline, { depth: height, bevelEnabled: false, curveSegments: 10 })
      geometry.rotateX(-Math.PI / 2)
      const mesh = new Mesh(geometry, materialFor(finish))
      mesh.name = 'Shared spaces · ' + finish
      mesh.position.copy(position)
      mesh.castShadow = height > 0.08
      mesh.receiveShadow = true
      group.add(mesh)
    }

    return {
      group,
      setContextScale(scale: number) {
        for (const [finish, material] of materials) {
          const appearance = finishes[finish]
          material.color.setHex(appearance.color).multiplyScalar(scale)
          if ('emissiveIntensity' in appearance) material.emissiveIntensity = appearance.emissiveIntensity * scale
        }
      },
    }
  }
}
