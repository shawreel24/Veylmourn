import * as THREE from 'three';
import { createBeveledBox, createTurnedProfile } from './HighPolyModels.js';

function addPart(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * 4-Drawer Steel Filing Cabinet with individual drawers, brass label frames & folders.
 */
export function buildFilingCabinet(materials) {
  const g = new THREE.Group();
  // Outer cabinet shell
  addPart(g, createBeveledBox(0.68, 1.48, 0.72, 0.015, 2), materials.metal, 0, 0.74, 0);
  // 4 individual drawer fronts + handles + brass label plates
  for (let i = 0; i < 4; i++) {
    const dy = 0.22 + i * 0.34;
    addPart(g, createBeveledBox(0.6, 0.28, 0.04, 0.01, 2), materials.stone, 0, dy, 0.36);
    addPart(g, new THREE.BoxGeometry(0.14, 0.05, 0.02), materials.copper, 0, dy + 0.05, 0.39);
    addPart(g, createBeveledBox(0.18, 0.025, 0.035, 0.005, 2), materials.copper, 0, dy - 0.04, 0.39);
  }
  // Stacked paper folders on top
  addPart(g, createBeveledBox(0.32, 0.03, 0.24, 0.005, 2), materials.linen, -0.06, 1.5, 0.02).rotation.y = 0.15;
  addPart(g, createBeveledBox(0.28, 0.025, 0.22, 0.005, 2), materials.crimsonWall, 0.05, 1.53, -0.04).rotation.y = -0.2;
  return g;
}

/**
 * Ergonomic Swivel Armchair with 5-star caster base, armrests & contoured cushions.
 */
export function buildSwivelArmchair(materials) {
  const g = new THREE.Group();
  // 5-spoke caster base
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = addPart(g, new THREE.CylinderGeometry(0.02, 0.025, 0.32, 8), materials.metal, Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15);
    leg.rotation.z = Math.PI / 2 - 0.22;
    leg.rotation.y = -a;
    addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), materials.stone, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28).rotation.z = Math.PI / 2;
  }
  // Pneumatic stem
  addPart(g, new THREE.CylinderGeometry(0.035, 0.04, 0.36, 12), materials.metal, 0, 0.26, 0);
  // Contoured seat & tilted backrest
  addPart(g, createBeveledBox(0.56, 0.1, 0.54, 0.035, 3), materials.fabric, 0, 0.46, 0);
  const back = addPart(g, createBeveledBox(0.52, 0.62, 0.1, 0.035, 3), materials.fabric, 0, 0.78, -0.24);
  back.rotation.x = -0.14;
  // Curved armrests
  [-0.29, 0.29].forEach((ax) => {
    addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), materials.metal, ax, 0.56, 0.02);
    addPart(g, createBeveledBox(0.06, 0.04, 0.34, 0.012, 2), materials.stone, ax, 0.68, -0.02);
  });
  return g;
}

/**
 * Abandoned Hospital Wheelchair with spoked rear wheels, push handles & slung seat.
 */
export function buildWheelchair(materials) {
  const g = new THREE.Group();
  // Two large spoked rear wheels
  [-0.34, 0.34].forEach((wx) => {
    const tire = addPart(g, new THREE.TorusGeometry(0.32, 0.028, 10, 24), materials.stone, wx, 0.34, -0.08);
    tire.rotation.y = Math.PI / 2;
    const rim = addPart(g, new THREE.TorusGeometry(0.26, 0.012, 8, 22), materials.metal, wx + (wx > 0 ? 0.025 : -0.025), 0.34, -0.08);
    rim.rotation.y = Math.PI / 2;
    for (let s = 0; s < 6; s++) {
      const sp = addPart(g, new THREE.CylinderGeometry(0.008, 0.008, 0.6, 6), materials.metal, wx, 0.34, -0.08);
      sp.rotation.x = (s / 6) * Math.PI;
    }
    // Front caster wheel
    addPart(g, new THREE.TorusGeometry(0.08, 0.018, 8, 16), materials.stone, wx * 0.85, 0.09, 0.32).rotation.y = Math.PI / 2;
    // Frame side rail & push handle
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8), materials.metal, wx * 0.85, 0.48, 0.08).rotation.x = Math.PI / 2;
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8), materials.metal, wx * 0.85, 0.72, -0.18);
    addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), materials.stone, wx * 0.85, 1.05, -0.25).rotation.x = Math.PI / 2;
  });
  // Seat & backrest canvas
  addPart(g, createBeveledBox(0.54, 0.05, 0.48, 0.015, 2), materials.fabric, 0, 0.5, 0.06);
  addPart(g, createBeveledBox(0.54, 0.48, 0.05, 0.015, 2), materials.fabric, 0, 0.78, -0.18);
  return g;
}

/**
 * Multi-Bulb Circular Surgical Lamp (inspired by abandoned hospital photo).
 */
export function buildSurgicalLamp(materials) {
  const g = new THREE.Group();
  // Ceiling mount & angled arm
  addPart(g, new THREE.CylinderGeometry(0.14, 0.18, 0.18, 16), materials.metal, 0, 0.9, 0);
  const arm1 = addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 0.85, 12), materials.metal, 0, 0.5, 0.12);
  arm1.rotation.x = 0.28;
  // Circular Dish Housing + Outer Grab Ring
  const head = new THREE.Group();
  head.position.set(0, 0.08, 0.24);
  head.rotation.x = 0.32;
  addPart(head, new THREE.CylinderGeometry(0.52, 0.46, 0.12, 24), materials.linen);
  addPart(head, new THREE.TorusGeometry(0.56, 0.018, 8, 28), materials.metal, 0, -0.02, 0).rotation.x = Math.PI / 2;
  // 7 Individual Circular Reflector Bulbs
  addPart(head, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 14), materials.glowGold, 0, -0.06, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(head, new THREE.CylinderGeometry(0.095, 0.095, 0.04, 14), materials.glowGold, Math.cos(a) * 0.28, -0.06, Math.sin(a) * 0.28);
  }
  g.add(head);
  return g;
}

/**
 * Rusted Tubular Steel Hospital Bedframe (inspired by abandoned hospital photo).
 */
export function buildTubularHospitalBed(materials, stripped = false) {
  const g = new THREE.Group();
  // 4 Tubular Corner Posts
  [[-0.52, -1.05], [0.52, -1.05], [-0.52, 1.05], [0.52, 1.05]].forEach(([px, pz]) => {
    addPart(g, new THREE.CylinderGeometry(0.028, 0.028, 0.92, 10), materials.metal, px, 0.46, pz);
  });
  // Curved Tubular Headboard & Footboard Rails
  [-1.05, 1.05].forEach((bz) => {
    addPart(g, new THREE.CylinderGeometry(0.026, 0.026, 1.04, 10), materials.metal, 0, 0.92, bz).rotation.z = Math.PI / 2;
    addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 1.04, 8), materials.metal, 0, 0.68, bz).rotation.z = Math.PI / 2;
  });
  // Side Rails & Frame
  [-0.52, 0.52].forEach((sx) => {
    addPart(g, new THREE.CylinderGeometry(0.024, 0.024, 2.1, 10), materials.metal, sx, 0.42, 0).rotation.x = Math.PI / 2;
  });
  // Wire Spring Mesh Base
  for (let z = -0.9; z <= 0.9; z += 0.3) {
    addPart(g, new THREE.CylinderGeometry(0.012, 0.012, 1.02, 6), materials.stone, 0, 0.42, z).rotation.z = Math.PI / 2;
  }
  if (!stripped) {
    addPart(g, createBeveledBox(0.98, 0.16, 1.98, 0.04, 3), materials.linen, 0, 0.52, 0);
    addPart(g, createBeveledBox(0.65, 0.12, 0.38, 0.04, 3), materials.linen, 0, 0.64, 0.72);
  }
  return g;
}

/**
 * Double Stainless Surgical Scrub Sink on Tubular Legs.
 */
export function buildScrubSink(materials) {
  const g = new THREE.Group();
  // Two basins
  addPart(g, createBeveledBox(1.3, 0.28, 0.62, 0.03, 2), materials.linen, 0, 0.84, 0);
  [-0.32, 0.32].forEach((bx) => {
    addPart(g, new THREE.BoxGeometry(0.5, 0.04, 0.45), materials.stone, bx, 0.97, 0);
    const faucet = new THREE.CatmullRomCurve3([new THREE.Vector3(bx, 0.98, -0.22), new THREE.Vector3(bx, 1.24, -0.22), new THREE.Vector3(bx, 1.16, -0.05)]);
    addPart(g, new THREE.TubeGeometry(faucet, 12, 0.018, 8, false), materials.metal);
  });
  // 4 Tubular Steel Legs
  [[-0.58, -0.25], [0.58, -0.25], [-0.58, 0.25], [0.58, 0.25]].forEach(([lx, lz]) => {
    addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), materials.metal, lx, 0.37, lz);
  });
  return g;
}

/**
 * Open-Frame Rolling Stainless Medical Cart with Caster Wheels & Trays.
 */
export function buildRollingCart(materials) {
  const g = new THREE.Group();
  [[-0.34, -0.52], [0.34, -0.52], [-0.34, 0.52], [0.34, 0.52]].forEach(([lx, lz]) => {
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.82, 8), materials.metal, lx, 0.44, lz);
    addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), materials.stone, lx, 0.035, lz).rotation.z = Math.PI / 2;
  });
  // Top & Bottom Steel Trays
  [0.24, 0.82].forEach((ty) => {
    addPart(g, createBeveledBox(0.74, 0.04, 1.12, 0.01, 2), materials.linen, 0, ty, 0);
  });
  // Medical Bottles on Top Tray
  addPart(g, createTurnedProfile([[0.045, 0], [0.045, 0.14], [0.02, 0.18], [0.025, 0.2]], 12), materials.glassSSS, -0.15, 0.84, -0.2);
  addPart(g, createTurnedProfile([[0.04, 0], [0.04, 0.12], [0.018, 0.16]], 12), materials.glowCyan, 0.12, 0.84, 0.18);
  return g;
}

/**
 * Ceiling Air-Vent Grille & Exposed Conduit Pipes.
 */
export function buildCeilingVent(materials) {
  const g = new THREE.Group();
  addPart(g, createBeveledBox(0.95, 0.05, 0.95, 0.01, 2), materials.metal, 0, 0, 0);
  for (let i = -3; i <= 3; i++) {
    addPart(g, new THREE.BoxGeometry(0.78, 0.06, 0.04), materials.stone, 0, -0.01, i * 0.11);
  }
  return g;
}

/**
 * Blood-Splatter Decal Plane (Wall or Floor).
 */
export function buildBloodDecal(tex, width = 1.6, height = 1.6) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  return mesh;
}

