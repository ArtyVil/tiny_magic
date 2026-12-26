import * as THREE from 'three';

/** Colours that several things share. Spells have their own, and so does each place. */
export const COLORS = { rock: 0x8c86b4, skin: 0xf0c3a0, wood: 0xa05a3c, straw: 0xf0c456, golemGlow: 0xff6a3d } as const;
/** What each place in a team wears on its cape, sash and gems. */
export const ROBES = [0xe0742a, 0x3f66d6, 0xc23f74, 0x2a9d8f];

export const flat = (color: number, emissive = 0) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: emissive ? color : 0, emissiveIntensity: emissive });

export function mesh(shape: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(shape, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** A repeatable number from 0 to 1 for a place, so things look the same every time. */
const noise = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** A rough boulder. Corners shared between faces move together, so it has no gaps. */
export function boulder(radius: number, rough = 0.25, seed = 1, shape: THREE.BufferGeometry = new THREE.DodecahedronGeometry(radius, 0)): THREE.BufferGeometry {
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)].map(v => Math.round(v * 100) / 100);
    const k = 1 - rough / 2 + rough * noise(x + seed, y, z);
    at.setXYZ(i, x * k, y * k, z * k);
  }
  shape.computeVertexNormals();
  return shape;
}

/** The straw practice target. */
export function makeDummy(): THREE.Group {
  const g = new THREE.Group(), straw = flat(COLORS.straw), wood = flat(COLORS.wood);
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.2, 6), wood, 0, 0.6));
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.42, 1.2, 8), straw, 0, 1.5));
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6).rotateZ(Math.PI / 2), wood, 0, 1.75));
  g.add(mesh(new THREE.IcosahedronGeometry(0.36, 1), straw, 0, 2.4));
  for (const [radius, color] of [[0.34, 0xfff1d0], [0.23, 0xd9503f], [0.1, 0xfff1d0]] as const)
    g.add(mesh(new THREE.CylinderGeometry(radius, radius, 0.06, 14).rotateX(Math.PI / 2), flat(color), 0, 1.5, 0.48 + (0.34 - radius) * 0.12));
  g.add(mesh(new THREE.ConeGeometry(0.42, 0.5, 8), wood, 0, 2.85));
  return g;
}
