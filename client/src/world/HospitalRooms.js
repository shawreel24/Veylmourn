import * as THREE from 'three';
import { ELEVATOR, FLOOR1_Y, FLOOR2_Y, FLOOR3_Y, FLOOR_Y_LEVELS } from '@shared/mansionLayout.js';
import { buildHighPolyChandelier, createBeveledBox, createTurnedProfile } from './HighPolyModels.js';
import { createBloodDecalTexture } from './ProceduralTextures.js';
import {
  buildBloodDecal,
  buildCeilingVent,
  buildFilingCabinet,
  buildRollingCart,
  buildScrubSink,
  buildSurgicalLamp,
  buildSwivelArmchair,
  buildTubularHospitalBed,
  buildWheelchair
} from './AbandonedHospitalProps.js';

function ensureUV2(geometry) {
  if (geometry.attributes.uv && !geometry.attributes.uv2) {
    geometry.setAttribute('uv2', geometry.attributes.uv.clone());
  }
  return geometry;
}

function addPart(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(ensureUV2(geo), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Builds the 3-floor Elevator Cab, Call Buttons, and Sliding Shaft Doors.
 * Returns { cabGroup, floorDoors: [{ left, right, floorY }] }.
 */
export function buildElevatorSystem(materials) {
  const group = new THREE.Group();

  // Moving Elevator Cab
  const cab = new THREE.Group();
  cab.position.set(0, 0, -8.25);

  // Cab floor, ceiling, and 3 brushed-metal walls
  addPart(cab, createBeveledBox(3.6, 0.14, 3.3, 0.02, 2), materials.tile, 0, -0.05, 0);
  addPart(cab, createBeveledBox(3.6, 0.14, 3.3, 0.02, 2), materials.metal, 0, 3.15, 0);
  addPart(cab, createBeveledBox(0.12, 3.1, 3.3, 0.02, 2), materials.metal, -1.75, 1.55, 0);
  addPart(cab, createBeveledBox(0.12, 3.1, 3.3, 0.02, 2), materials.metal, 1.75, 1.55, 0);
  addPart(cab, createBeveledBox(3.6, 3.1, 0.12, 0.02, 2), materials.metal, 0, 1.55, -1.6);

  // Cab ceiling light & brass handrail
  addPart(cab, new THREE.BoxGeometry(1.4, 0.06, 0.8), materials.glowGold, 0, 3.06, 0);
  addPart(cab, new THREE.CylinderGeometry(0.03, 0.03, 3.0, 14), materials.copper, 0, 0.95, -1.42).rotation.z = Math.PI / 2;

  // Interior Floor Button Panel (1 / 2 / 3)
  addPart(cab, createBeveledBox(0.1, 0.65, 0.28, 0.015, 2), materials.stone, -1.65, 1.25, 0.05);
  [0, 1, 2].forEach((i) => {
    addPart(cab, new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14), materials.glowCyan, -1.59, 1.1 + i * 0.14, 0.05).rotation.z = Math.PI / 2;
  });

  group.add(cab);

  // Floor Call Buttons & Sliding Shaft Doors on each of the 3 floors
  const floorDoors = [];
  FLOOR_Y_LEVELS.forEach((fy) => {
    // Call button box outside shaft
    addPart(group, createBeveledBox(0.18, 0.34, 0.1, 0.015, 2), materials.metal, ELEVATOR.callButtonX, fy + 1.25, ELEVATOR.callButtonZ);
    addPart(group, new THREE.CylinderGeometry(0.035, 0.035, 0.05, 14), materials.glowGold, ELEVATOR.callButtonX, fy + 1.25, ELEVATOR.callButtonZ + 0.06).rotation.x = Math.PI / 2;

    // Sliding steel doors
    const leftDoor = addPart(group, createBeveledBox(1.08, 2.7, 0.08, 0.015, 2), materials.metal, -0.54, fy + 1.35, ELEVATOR.doorZ);
    const rightDoor = addPart(group, createBeveledBox(1.08, 2.7, 0.08, 0.015, 2), materials.metal, 0.54, fy + 1.35, ELEVATOR.doorZ);
    floorDoors.push({ left: leftDoor, right: rightDoor, floorY: fy });
  });

  return { group, cab, floorDoors };
}

/**
 * Metal Hospital Locker (inspired by "The Ghost" Image 1).
 */
export function buildMetalLocker(c, materials) {
  const g = new THREE.Group();
  g.position.set(c.x, c.y, c.z);
  g.rotation.y = c.rotY || 0;

  // Hollow locker shell (so camera inside sees the interior walls)
  addPart(g, new THREE.BoxGeometry(1.1, 2.24, 0.05), materials.metal, 0, 1.12, -0.4); // Back
  addPart(g, new THREE.BoxGeometry(0.05, 2.24, 0.84), materials.metal, -0.53, 1.12, 0); // Left
  addPart(g, new THREE.BoxGeometry(0.05, 2.24, 0.84), materials.metal, 0.53, 1.12, 0);  // Right
  addPart(g, new THREE.BoxGeometry(1.1, 0.06, 0.86), materials.metal, 0, 2.22, 0);    // Top
  addPart(g, new THREE.BoxGeometry(1.1, 0.06, 0.86), materials.metal, 0, 0.03, 0);    // Bottom
  // Interior coat rod
  addPart(g, new THREE.CylinderGeometry(0.015, 0.015, 1.0, 10), materials.metal, 0, 1.96, 0).rotation.z = Math.PI / 2;

  // Double locker doors with eye-level louvered vent gap (y: 1.48..1.88) to peek out
  [-0.26, 0.26].forEach((dx) => {
    // Lower door panel (y: 0.06..1.48)
    addPart(g, createBeveledBox(0.49, 1.42, 0.04, 0.01, 2), materials.stone, dx, 0.77, 0.42);
    // Upper door header (y: 1.88..2.20)
    addPart(g, createBeveledBox(0.49, 0.32, 0.04, 0.01, 2), materials.stone, dx, 2.04, 0.42);
    // Side stiles around the vent opening
    addPart(g, new THREE.BoxGeometry(0.06, 0.4, 0.04), materials.stone, dx - 0.21, 1.68, 0.42);
    addPart(g, new THREE.BoxGeometry(0.06, 0.4, 0.04), materials.stone, dx + 0.21, 1.68, 0.42);
    // Louvered vent slats with gaps between them
    for (let s = 0; s < 4; s++) {
      addPart(g, new THREE.BoxGeometry(0.36, 0.022, 0.03), materials.metal, dx, 1.53 + s * 0.095, 0.425);
    }
    addPart(g, new THREE.SphereGeometry(0.025, 12, 12), materials.copper, dx > 0 ? 0.08 : -0.08, 1.1, 0.46);
  });
  return g;
}

/**
 * Wall-mounted Security Camera (inspired by "The Ghost" Image 1).
 */
export function buildSecurityCamera(x, y, z, rotY, materials) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  addPart(g, new THREE.CylinderGeometry(0.04, 0.04, 0.24, 12), materials.metal, 0, 0, 0.1).rotation.x = Math.PI / 2;
  addPart(g, createBeveledBox(0.16, 0.14, 0.28, 0.02, 2), materials.linen, 0, -0.06, 0.26);
  addPart(g, new THREE.CylinderGeometry(0.05, 0.05, 0.06, 14), materials.metal, 0, -0.06, 0.42).rotation.x = Math.PI / 2;
  addPart(g, new THREE.SphereGeometry(0.018, 10, 10), materials.glowRed, 0.05, -0.02, 0.41);
  return g;
}

/**
 * Builds distinct high-poly interiors for all 15 rooms across 3 floors.
 */
export function buildAll15HospitalRooms(materials) {
  const root = new THREE.Group();

  // Corridor Security Cameras, Cyan Ceiling Lamps, Vents, Wheelchairs & Blood Stains on all 3 floors
  const bloodTex1 = createBloodDecalTexture(11);
  const bloodTex2 = createBloodDecalTexture(27);
  const bloodTex3 = createBloodDecalTexture(43);

  FLOOR_Y_LEVELS.forEach((fy, fIdx) => {
    root.add(buildSecurityCamera(-3.6, fy + 3.1, 13.5, Math.PI * 0.25, materials));
    root.add(buildSecurityCamera(3.6, fy + 3.1, -5.0, -Math.PI * 0.75, materials));
    [-2.5, 4.5, 11.5].forEach((cz) => {
      addPart(root, new THREE.CylinderGeometry(0.28, 0.34, 0.14, 18), materials.glowCyan, 0, fy + 3.9, cz);
    });
    // Ceiling Air Vents & Exposed Conduit Pipe
    [-0.5, 8.0].forEach((vz) => {
      const vent = buildCeilingVent(materials);
      vent.position.set(1.8, fy + 3.95, vz);
      root.add(vent);
    });
    addPart(root, new THREE.CylinderGeometry(0.04, 0.04, 21, 10), materials.copper, -3.7, fy + 3.75, 4.5).rotation.x = Math.PI / 2;

    // Abandoned Wheelchair in corridor
    const wc = buildWheelchair(materials);
    wc.position.set(fIdx % 2 === 0 ? 2.8 : -2.8, fy, fIdx === 0 ? 7.5 : 1.0);
    wc.rotation.y = fIdx % 2 === 0 ? -0.5 : 0.6;
    root.add(wc);

    // Blood Stains on Corridor Floor & Wall
    const floorBlood = buildBloodDecal(fIdx === 1 ? bloodTex2 : bloodTex1, 1.9, 1.9);
    floorBlood.rotation.x = -Math.PI / 2;
    floorBlood.position.set(fIdx === 0 ? -0.6 : 0.5, fy + 0.02, fIdx === 2 ? 6.5 : 2.5);
    root.add(floorBlood);

    const wallBlood = buildBloodDecal(bloodTex3, 1.8, 1.8);
    wallBlood.position.set(-3.72, fy + 1.5, 4.0);
    wallBlood.rotation.y = Math.PI / 2;
    root.add(wallBlood);

    // Glowing Red EXIT Sign at South Corridor End
    addPart(root, createBeveledBox(0.85, 0.32, 0.1, 0.015, 2), materials.metal, 0, fy + 3.15, 14.55);
    addPart(root, new THREE.BoxGeometry(0.7, 0.2, 0.04), materials.glowRed, 0, fy + 3.15, 14.48);
  });

  // =========================================================================
  // FLOOR 1 (Y = 0) — 5 Distinct Rooms
  // =========================================================================

  // 1. F1 Reception & Waiting Room (x: -18..-4, z: 6..15)
  const rec = new THREE.Group();
  rec.position.set(0, FLOOR1_Y, 0);
  addPart(rec, createBeveledBox(4.8, 1.05, 0.9, 0.03, 3), materials.furniture, -13, 0.52, 8.5);
  addPart(rec, createBeveledBox(5.0, 0.08, 1.05, 0.02, 2), materials.tile, -13, 1.08, 8.5);
  addPart(rec, new THREE.BoxGeometry(4.6, 0.9, 0.06), materials.glassSSS, -13, 1.58, 8.5);
  // Desktop CRT Monitor, Keyboard & Desk Lamp
  addPart(rec, createBeveledBox(0.5, 0.42, 0.4, 0.02, 2), materials.linen, -13.6, 1.32, 8.45);
  addPart(rec, new THREE.BoxGeometry(0.4, 0.3, 0.04), materials.glowCyan, -13.6, 1.34, 8.66);
  addPart(rec, createBeveledBox(0.42, 0.03, 0.16, 0.008, 2), materials.metal, -13.6, 1.13, 8.85);
  addPart(rec, createTurnedProfile([[0.09, 0], [0.02, 0.04], [0.02, 0.25], [0.12, 0.34]], 14), materials.copper, -12.1, 1.12, 8.5);
  // Potted Plant in Corner
  addPart(rec, createTurnedProfile([[0.18, 0], [0.24, 0.32], [0.26, 0.36]], 16), materials.copper, -16.8, 0, 14.0);
  for (let l = 0; l < 6; l++) {
    const a = (l / 6) * Math.PI * 2;
    const leaf = addPart(rec, new THREE.ConeGeometry(0.08, 0.42, 6), materials.emeraldVelvet, -16.8 + Math.cos(a) * 0.16, 0.55, 14.0 + Math.sin(a) * 0.16);
    leaf.rotation.z = -Math.cos(a) * 0.55;
    leaf.rotation.x = Math.sin(a) * 0.55;
  }
  // Waiting row chairs with tubular legs & armrests
  [-15, -13.5, -12, -10.5].forEach((cx) => {
    addPart(rec, createBeveledBox(0.55, 0.08, 0.55, 0.02, 2), materials.fabric, cx, 0.45, 13.5);
    addPart(rec, createBeveledBox(0.55, 0.5, 0.08, 0.02, 2), materials.fabric, cx, 0.72, 13.8);
    [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([lx, lz]) => {
      addPart(rec, new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8), materials.metal, cx + lx, 0.22, 13.5 + lz);
    });
  });
  root.add(rec);

  // 2. F1 Cafeteria (x: -18..-4, z: -2..6) — Inspired by Image 2
  const cafe = new THREE.Group();
  cafe.position.set(0, FLOOR1_Y, 0);
  addPart(cafe, new THREE.CylinderGeometry(0.42, 0.42, 3.9, 24), materials.tile, -11, 1.95, 2.0);
  addPart(cafe, new THREE.CylinderGeometry(0.5, 0.5, 0.18, 24), materials.stone, -11, 0.09, 2.0);
  const plateGeo = createTurnedProfile([[0, 0], [0.1, 0.01], [0.14, 0.025]], 16);
  const mugGeo = createTurnedProfile([[0.035, 0], [0.04, 0.09], [0.038, 0.1]], 14);
  [-14.8, -7.8].forEach((tx) => {
    addPart(cafe, createBeveledBox(2.4, 0.08, 1.1, 0.02, 2), materials.linen, tx, 0.78, 2.2);
    [-0.9, 0.9].forEach((lx) => {
      addPart(cafe, new THREE.CylinderGeometry(0.04, 0.04, 0.76, 10), materials.metal, tx + lx, 0.38, 1.8);
      addPart(cafe, new THREE.CylinderGeometry(0.04, 0.04, 0.76, 10), materials.metal, tx + lx, 0.38, 2.6);
    });
    // Trays, Plates & Mugs
    addPart(cafe, createBeveledBox(0.45, 0.02, 0.32, 0.005, 2), materials.metal, tx - 0.5, 0.83, 2.2);
    addPart(cafe, plateGeo, materials.linen, tx - 0.55, 0.84, 2.2);
    addPart(cafe, mugGeo, materials.copper, tx + 0.45, 0.82, 2.15);
    [-0.85, 0.85].forEach((bz) => {
      addPart(cafe, createBeveledBox(2.2, 0.07, 0.38, 0.015, 2), materials.wood, tx, 0.44, 2.2 + bz);
    });
  });
  // Finned Cast-Iron Radiator & Vending Machine
  for (let r = 0; r < 8; r++) {
    addPart(cafe, createBeveledBox(0.14, 0.68, 0.2, 0.02, 2), materials.metal, -12.0 + r * 0.24, 0.4, 5.5);
  }
  addPart(cafe, createBeveledBox(1.1, 2.0, 0.85, 0.03, 2), materials.crimsonWall, -16.8, 1.0, 4.5);
  addPart(cafe, new THREE.BoxGeometry(0.04, 1.1, 0.62), materials.glassSSS, -16.24, 1.15, 4.5);
  root.add(cafe);

  // 3. F1 Kitchen & Pantry (x: -18..-4, z: -10..-2)
  const kit = new THREE.Group();
  kit.position.set(0, FLOOR1_Y, 0);
  addPart(kit, createBeveledBox(6.5, 0.95, 1.1, 0.02, 2), materials.metal, -12, 0.48, -9.1);
  addPart(kit, createBeveledBox(1.6, 0.95, 1.2, 0.02, 2), materials.stone, -16.5, 0.48, -5.5);
  // Gooseneck Faucet
  const faucetCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-12, 0.96, -9.2), new THREE.Vector3(-12, 1.32, -9.2), new THREE.Vector3(-12, 1.22, -8.9)]);
  addPart(kit, new THREE.TubeGeometry(faucetCurve, 14, 0.025, 10, false), materials.copper);
  // Prep island, cutting board, pots & stacked plates
  addPart(kit, createBeveledBox(3.4, 0.08, 1.4, 0.02, 2), materials.metal, -11, 0.9, -5.8);
  addPart(kit, createBeveledBox(0.6, 0.04, 0.4, 0.01, 2), materials.wood, -10.0, 0.96, -5.8);
  const potGeo = createTurnedProfile([[0.18, 0], [0.22, 0.02], [0.22, 0.24], [0.24, 0.26]], 20);
  addPart(kit, potGeo, materials.copper, -11.5, 0.94, -5.8);
  addPart(kit, potGeo, materials.metal, -10.6, 0.94, -5.5);
  root.add(kit);

  // 4. F1 Security & Lockers (x: 4..18, z: 3..15) — Inspired by Image 1
  const sec = new THREE.Group();
  sec.position.set(0, FLOOR1_Y, 0);
  addPart(sec, createBeveledBox(3.2, 0.85, 1.1, 0.025, 2), materials.furniture, 10, 0.42, 5.5);
  [-0.9, 0, 0.9].forEach((mx) => {
    addPart(sec, createBeveledBox(0.65, 0.5, 0.45, 0.02, 2), materials.metal, 10 + mx, 1.12, 5.5);
    addPart(sec, new THREE.BoxGeometry(0.52, 0.36, 0.03), materials.glowCyan, 10 + mx, 1.12, 5.74);
  });
  // Swivel Office Chair
  addPart(sec, new THREE.CylinderGeometry(0.04, 0.04, 0.45, 10), materials.metal, 10, 0.25, 6.8);
  addPart(sec, createBeveledBox(0.56, 0.1, 0.54, 0.03, 2), materials.fabric, 10, 0.5, 6.8);
  addPart(sec, createBeveledBox(0.54, 0.62, 0.1, 0.03, 2), materials.fabric, 10, 0.84, 7.05);
  [8, 10, 12, 14].forEach((lx) => {
    sec.add(buildMetalLocker({ x: lx, y: 0, z: 14.2, rotY: Math.PI }, materials));
  });
  root.add(sec);

  // 5. F1 Boiler Room (x: 4..18, z: -10..3)
  const boil = new THREE.Group();
  boil.position.set(0, FLOOR1_Y, 0);
  addPart(boil, new THREE.CylinderGeometry(1.1, 1.1, 3.8, 24), materials.metal, 12, 1.35, -6).rotation.z = Math.PI / 2;
  addPart(boil, new THREE.CylinderGeometry(1.14, 1.14, 0.12, 24), materials.copper, 11, 1.35, -6).rotation.z = Math.PI / 2;
  addPart(boil, new THREE.CylinderGeometry(1.14, 1.14, 0.12, 24), materials.copper, 13, 1.35, -6).rotation.z = Math.PI / 2;
  const pipeCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(12, 2.4, -6), new THREE.Vector3(12, 3.2, -6), new THREE.Vector3(15.5, 3.2, -6), new THREE.Vector3(15.5, 1.2, -6)]);
  addPart(boil, new THREE.TubeGeometry(pipeCurve, 20, 0.14, 14, false), materials.copper);
  // Valve Wheel & Pressure Gauge
  addPart(boil, new THREE.TorusGeometry(0.24, 0.03, 10, 20), materials.glowRed, 15.5, 1.5, -5.82);
  addPart(boil, createBeveledBox(1.4, 1.8, 0.35, 0.02, 2), materials.metal, 17.5, 1.4, -3);
  addPart(boil, new THREE.BoxGeometry(0.25, 0.25, 0.05), materials.glowRed, 17.3, 1.7, -3);
  root.add(boil);

  // =========================================================================
  // FLOOR 2 (Y = 4.2) — 5 Distinct Rooms
  // =========================================================================

  // 6. F2 Operating Theater / Surgery (x: -18..-4, z: 6..15) — Inspired by Image 2
  const surg = new THREE.Group();
  surg.position.set(0, FLOOR2_Y, 0);
  const sBed = buildTubularHospitalBed(materials, true);
  sBed.position.set(-11, 0, 10.5);
  surg.add(sBed);
  // Multi-Bulb Circular Surgical Lamp
  const sLamp = buildSurgicalLamp(materials);
  sLamp.position.set(-11, 2.9, 10.5);
  surg.add(sLamp);
  // Double Stainless Scrub Sink & Rolling Medical Cart
  const sSink = buildScrubSink(materials);
  sSink.position.set(-16.5, 0, 10.5);
  sSink.rotation.y = Math.PI / 2;
  surg.add(sSink);
  const sCart = buildRollingCart(materials);
  sCart.position.set(-13.8, 0, 10.5);
  surg.add(sCart);
  // ECG Heart Monitor & IV Stand
  addPart(surg, createBeveledBox(0.65, 1.25, 0.55, 0.02, 2), materials.metal, -9.2, 0.62, 10.5);
  addPart(surg, new THREE.BoxGeometry(0.48, 0.34, 0.04), materials.glowCyan, -9.54, 1.0, 10.5);
  addPart(surg, new THREE.CylinderGeometry(0.025, 0.025, 1.9, 10), materials.metal, -9.8, 0.95, 11.4);
  addPart(surg, createBeveledBox(0.14, 0.24, 0.06, 0.01, 2), materials.glassSSS, -9.8, 1.72, 11.35);
  // Fallen stained mattress & Blood on Surgery Wall/Floor
  const fallenMat = addPart(surg, createBeveledBox(1.0, 0.14, 1.95, 0.04, 3), materials.linen, -8.2, 0.08, 12.2);
  fallenMat.rotation.y = 0.35;
  const surgBlood = buildBloodDecal(bloodTex2, 2.2, 2.2);
  surgBlood.rotation.x = -Math.PI / 2;
  surgBlood.position.set(-11, 0.02, 10.5);
  surg.add(surgBlood);
  const surgWallBlood = buildBloodDecal(bloodTex1, 2.2, 1.8);
  surgWallBlood.position.set(-11, 1.6, 14.7);
  surg.add(surgWallBlood);
  root.add(surg);

  // 7. F2 Patient Ward (x: -18..-4, z: -2..6)
  const ward = new THREE.Group();
  ward.position.set(0, FLOOR2_Y, 0);
  [-15, -11, -7].forEach((bx, idx) => {
    const wBed = buildTubularHospitalBed(materials, idx === 1);
    wBed.position.set(bx, 0, 2.5);
    ward.add(wBed);
    addPart(ward, new THREE.CylinderGeometry(0.02, 0.02, 1.9, 10), materials.metal, bx + 0.72, 0.95, 3.3);
    addPart(ward, createBeveledBox(0.12, 0.22, 0.05, 0.01, 2), materials.glassSSS, bx + 0.72, 1.72, 3.25);
  });
  const wardWC = buildWheelchair(materials);
  wardWC.position.set(-15.5, 0, 0.2);
  wardWC.rotation.y = 0.8;
  ward.add(wardWC);
  root.add(ward);

  // 8. F2 Pharmacy & Lab (x: -18..-4, z: -10..-2)
  const pharm = new THREE.Group();
  pharm.position.set(0, FLOOR2_Y, 0);
  [-15, -11.5, -8].forEach((cx) => {
    addPart(pharm, createBeveledBox(2.2, 2.4, 0.7, 0.02, 2), materials.furniture, cx, 1.2, -9.2);
    addPart(pharm, new THREE.BoxGeometry(1.9, 1.3, 0.05), materials.glassSSS, cx, 1.6, -8.83);
  });
  addPart(pharm, createBeveledBox(3.8, 0.9, 1.2, 0.025, 2), materials.stone, -11.5, 0.45, -5.5);
  // Flasks & Microscope
  addPart(pharm, createTurnedProfile([[0.12, 0], [0.05, 0.15], [0.1, 0.3]], 16), materials.glassSSS, -11.5, 0.92, -5.5);
  addPart(pharm, createTurnedProfile([[0.09, 0], [0.04, 0.12], [0.04, 0.24]], 14), materials.glowCyan, -10.8, 0.92, -5.4);
  addPart(pharm, createBeveledBox(0.24, 0.04, 0.28, 0.01, 2), materials.metal, -12.3, 0.92, -5.5);
  addPart(pharm, new THREE.CylinderGeometry(0.03, 0.03, 0.28, 12), materials.metal, -12.3, 1.12, -5.5).rotation.x = 0.3;
  root.add(pharm);

  // 9. F2 X-Ray & Radiology (x: 4..18, z: 3..15)
  const xray = new THREE.Group();
  xray.position.set(0, FLOOR2_Y, 0);
  addPart(xray, createBeveledBox(1.2, 0.75, 2.4, 0.03, 2), materials.metal, 11, 0.38, 9.5);
  addPart(xray, new THREE.CylinderGeometry(0.07, 0.07, 1.4, 14), materials.metal, 11, 2.9, 9.5);
  addPart(xray, createBeveledBox(0.65, 0.35, 0.65, 0.03, 2), materials.linen, 11, 2.15, 9.5);
  [8, 10.5, 13].forEach((lx) => {
    addPart(xray, createBeveledBox(1.4, 1.0, 0.1, 0.02, 2), materials.metal, lx, 1.7, 14.5);
    addPart(xray, new THREE.BoxGeometry(1.2, 0.8, 0.04), materials.glowCyan, lx, 1.7, 14.43);
  });
  root.add(xray);

  // 10. F2 Doctor's Office (x: 4..18, z: -10..3)
  const doc = new THREE.Group();
  doc.position.set(0, FLOOR2_Y, 0);
  // Carved Executive Desk with Turned Legs
  addPart(doc, createBeveledBox(2.8, 0.1, 1.3, 0.03, 3), materials.furniture, 11, 0.78, -4.0);
  [[-1.25, -0.52], [1.25, -0.52], [-1.25, 0.52], [1.25, 0.52]].forEach(([lx, lz]) => {
    addPart(doc, createTurnedProfile([[0.04, 0], [0.06, 0.35], [0.05, 0.74]], 14), materials.wood, 11 + lx, 0, -4.0 + lz);
  });
  // Swivel Leather Armchair (replaces plain cube!)
  const docChair = buildSwivelArmchair(materials);
  docChair.position.set(11, 0, -5.2);
  doc.add(docChair);
  // Brass Banker's Lamp, Monitor & Books on Desk
  addPart(doc, createTurnedProfile([[0.12, 0], [0.03, 0.06], [0.03, 0.28], [0.16, 0.36]], 16), materials.copper, 10.1, 0.83, -4.1);
  addPart(doc, createBeveledBox(0.3, 0.08, 0.22, 0.01, 2), materials.crimsonWall, 11.7, 0.86, -3.9);
  // Detailed 4-Drawer Steel Filing Cabinets (replaces plain gray blocks!)
  [-8.5, -5.5].forEach((fz) => {
    const cab = buildFilingCabinet(materials);
    cab.position.set(17.1, 0, fz);
    cab.rotation.y = -Math.PI / 2;
    doc.add(cab);
  });
  root.add(doc);

  // =========================================================================
  // FLOOR 3 (Y = 8.4) — 5 Distinct Rooms
  // =========================================================================

  // 11. F3 Morgue & Autopsy (x: -18..-4, z: 6..15)
  const morgue = new THREE.Group();
  morgue.position.set(0, FLOOR3_Y, 0);
  addPart(morgue, new THREE.CylinderGeometry(0.28, 0.35, 0.78, 20), materials.metal, -11, 0.39, 10.5);
  addPart(morgue, createBeveledBox(1.1, 0.12, 2.4, 0.03, 2), materials.metal, -11, 0.84, 10.5);
  const mLamp = buildSurgicalLamp(materials);
  mLamp.position.set(-11, 2.9, 10.5);
  morgue.add(mLamp);
  const mCart = buildRollingCart(materials);
  mCart.position.set(-13.8, 0, 10.5);
  morgue.add(mCart);
  [-15, -13, -11, -9].forEach((dx) => {
    [0.65, 1.55].forEach((dy) => {
      addPart(morgue, createBeveledBox(1.4, 0.72, 0.9, 0.02, 2), materials.metal, dx, dy, 14.3);
      addPart(morgue, new THREE.CylinderGeometry(0.03, 0.03, 0.35, 12), materials.copper, dx, dy, 13.82).rotation.z = Math.PI / 2;
    });
  });
  const mBlood = buildBloodDecal(bloodTex3, 2.0, 2.0);
  mBlood.rotation.x = -Math.PI / 2;
  mBlood.position.set(-11, 0.02, 10.5);
  morgue.add(mBlood);
  root.add(morgue);

  // 12. F3 Padded Isolation Cell (x: -18..-4, z: -2..6)
  const iso = new THREE.Group();
  iso.position.set(0, FLOOR3_Y, 0);
  for (let px = -16.5; px <= -5.5; px += 1.8) {
    addPart(iso, createBeveledBox(1.6, 2.2, 0.14, 0.05, 3), materials.linen, px, 1.15, 5.55);
    addPart(iso, createBeveledBox(1.6, 2.2, 0.14, 0.05, 3), materials.linen, px, 1.15, -1.55);
  }
  const isoBed = buildTubularHospitalBed(materials, false);
  isoBed.position.set(-15.5, 0, 2.0);
  iso.add(isoBed);
  const isoBlood = buildBloodDecal(bloodTex1, 1.8, 1.8);
  isoBlood.position.set(-11, 1.5, 5.45);
  iso.add(isoBlood);
  root.add(iso);

  // 13. F3 Records Archive (x: -18..-4, z: -10..-2)
  const arch = new THREE.Group();
  arch.position.set(0, FLOOR3_Y, 0);
  [-15, -11.5, -8].forEach((ax) => {
    // Open-frame steel shelving with stacked binder files
    [0.15, 0.95, 1.75, 2.55].forEach((sy) => {
      addPart(arch, createBeveledBox(0.9, 0.06, 4.2, 0.01, 2), materials.metal, ax, sy, -7.2);
      for (let b = 0; b < 5; b++) {
        addPart(arch, createBeveledBox(0.55, 0.32, 0.45, 0.015, 2), b % 2 === 0 ? materials.crimsonWall : materials.linen, ax, sy + 0.2, -8.8 + b * 0.78);
      }
    });
    [[-0.4, -9.2], [0.4, -9.2], [-0.4, -5.2], [0.4, -5.2]].forEach(([px, pz]) => {
      addPart(arch, new THREE.CylinderGeometry(0.03, 0.03, 2.8, 8), materials.metal, ax + px, 1.4, pz);
    });
  });
  addPart(arch, createBeveledBox(2.2, 0.08, 1.2, 0.02, 2), materials.wood, -11.5, 0.78, -3.5);
  [[-0.95, -0.48], [0.95, -0.48], [-0.95, 0.48], [0.95, 0.48]].forEach(([lx, lz]) => {
    addPart(arch, new THREE.CylinderGeometry(0.04, 0.03, 0.76, 10), materials.wood, -11.5 + lx, 0.38, -3.5 + lz);
  });
  root.add(arch);

  // 14. F3 Asylum Chapel (x: 4..18, z: 3..15)
  const chap = new THREE.Group();
  chap.position.set(0, FLOOR3_Y, 0);
  // Stone Altar with Carved Cloth & Twin Brass Candelabras
  addPart(chap, createBeveledBox(2.8, 1.05, 1.2, 0.04, 3), materials.stone, 11, 0.52, 13.5);
  addPart(chap, createBeveledBox(2.2, 0.06, 1.24, 0.02, 2), materials.fabric, 11, 1.06, 13.5);
  const candBase = createTurnedProfile([[0.12, 0], [0.04, 0.06], [0.04, 0.28], [0.1, 0.34]], 16);
  [9.9, 12.1].forEach((cx) => {
    addPart(chap, candBase, materials.copper, cx, 1.08, 13.5);
    addPart(chap, new THREE.CylinderGeometry(0.03, 0.035, 0.22, 12), materials.waxSSS, cx, 1.52, 13.5);
    addPart(chap, new THREE.ConeGeometry(0.02, 0.05, 10), materials.glowGold, cx, 1.66, 13.5);
  });
  // Carved Wooden Lectern
  addPart(chap, createTurnedProfile([[0.22, 0], [0.1, 0.2], [0.08, 0.95], [0.24, 1.1]], 16), materials.wood, 8.8, 0, 12.2);
  addPart(chap, createBeveledBox(0.65, 0.06, 0.48, 0.015, 2), materials.furniture, 8.8, 1.12, 12.2).rotation.x = 0.25;
  // Wooden Pews
  [6.0, 8.2, 10.4].forEach((pz) => {
    addPart(chap, createBeveledBox(4.8, 0.12, 0.6, 0.02, 2), materials.wood, 11, 0.45, pz);
    addPart(chap, createBeveledBox(4.8, 0.65, 0.12, 0.02, 2), materials.wood, 11, 0.78, pz - 0.24);
  });
  root.add(chap);

  // 15. F3 Director's Suite (x: 4..18, z: -10..3) — Victorian Parlor inspired by Image 1
  const dir = new THREE.Group();
  dir.position.set(0, FLOOR3_Y, 0);
  // Warm Carpet Rug + Golden Chandelier
  addPart(dir, new THREE.BoxGeometry(6.2, 0.04, 7.2), materials.fabric, 10.5, 0.02, -3.5);
  dir.add(buildHighPolyChandelier(10.5, 3.35, -3.5, materials));

  // Emerald-Green Velvet Tufted Sofa (Image 1)
  const vSofa = new THREE.Group();
  vSofa.position.set(9.5, 0, -0.5);
  addPart(vSofa, createBeveledBox(3.1, 0.24, 1.05, 0.04, 3), materials.furniture, 0, 0.24, 0);
  [-0.95, 0, 0.95].forEach((cx) => {
    addPart(vSofa, createBeveledBox(0.92, 0.18, 0.88, 0.05, 3), materials.emeraldVelvet, cx, 0.44, -0.04);
  });
  addPart(vSofa, createBeveledBox(3.1, 0.72, 0.28, 0.06, 3), materials.emeraldVelvet, 0, 0.72, 0.4);
  [-1.48, 1.48].forEach((ax) => {
    addPart(vSofa, new THREE.CylinderGeometry(0.18, 0.18, 1.05, 18), materials.emeraldVelvet, ax, 0.58, 0).rotation.x = Math.PI / 2;
  });
  dir.add(vSofa);

  // Emerald-Green Velvet Armchair & Carved Coffee Table
  addPart(dir, createBeveledBox(1.05, 0.42, 1.0, 0.05, 3), materials.emeraldVelvet, 7.2, 0.32, -3.2);
  addPart(dir, createBeveledBox(1.05, 0.65, 0.24, 0.05, 3), materials.emeraldVelvet, 7.2, 0.68, -3.65);
  addPart(dir, createBeveledBox(1.8, 0.09, 1.0, 0.03, 3), materials.furniture, 9.5, 0.44, -3.0);
  const cLeg = createTurnedProfile([[0.03, 0], [0.05, 0.2], [0.04, 0.42]], 14);
  [[-0.75, -0.38], [0.75, -0.38], [-0.75, 0.38], [0.75, 0.38]].forEach(([lx, lz]) => {
    addPart(dir, cLeg, materials.wood, 9.5 + lx, 0, -3.0 + lz);
  });

  // Ornate Gold-Framed Mirror & Fireplace (Image 1)
  addPart(dir, createBeveledBox(2.4, 1.5, 0.6, 0.04, 3), materials.stone, 11.5, 0.75, -9.4);
  addPart(dir, createBeveledBox(2.7, 0.16, 0.75, 0.03, 3), materials.wood, 11.5, 1.55, -9.35);
  addPart(dir, createBeveledBox(1.7, 1.9, 0.1, 0.03, 3), materials.copper, 11.5, 2.65, -9.55);
  addPart(dir, new THREE.BoxGeometry(1.35, 1.55, 0.05), materials.mirror, 11.5, 2.65, -9.48);

  // Four-Poster Bed in corner
  addPart(dir, createBeveledBox(2.4, 0.42, 2.9, 0.04, 3), materials.furniture, 15.6, 0.26, -6.5);
  addPart(dir, createBeveledBox(2.15, 0.26, 2.65, 0.06, 3), materials.linen, 15.6, 0.56, -6.5);
  const postGeo = createTurnedProfile([[0.07, 0], [0.05, 1.2], [0.07, 2.1], [0.02, 2.25]], 18);
  [[-1.08, -1.32], [1.08, -1.32], [-1.08, 1.32], [1.08, 1.32]].forEach(([px, pz]) => {
    addPart(dir, postGeo, materials.wood, 15.6 + px, 0, -6.5 + pz);
  });
  root.add(dir);

  return root;
}

