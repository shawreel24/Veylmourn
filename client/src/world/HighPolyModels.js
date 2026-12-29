import * as THREE from 'three';

/**
 * Ensures UV2 attribute exists for aoMap support.
 */
function ensureUV2(geometry) {
  if (!geometry.attributes.uv2 && geometry.attributes.uv) {
    geometry.setAttribute('uv2', geometry.attributes.uv);
  }
  return geometry;
}

function makeMesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(ensureUV2(geo), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Creates a beveled box using ExtrudeGeometry for smooth high-poly edges.
 */
export function createBeveledBox(w, h, d, bevel = 0.03, segments = 3) {
  const hw = Math.max(0.01, w / 2 - bevel);
  const hh = Math.max(0.01, h / 2 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segments
  });
  geo.center();
  return ensureUV2(geo);
}

/**
 * Creates a turned wooden/brass profile using LatheGeometry.
 */
export function createTurnedProfile(points, radialSegments = 24) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegments);
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/**
 * Turned furniture leg geometry (reusable).
 */
const TURNED_LEG_PROFILE = [
  [0.02, 0], [0.045, 0.04], [0.03, 0.08], [0.055, 0.16],
  [0.035, 0.24], [0.06, 0.34], [0.045, 0.42], [0.05, 0.45]
];

export function buildHighPolyDoor(d, materials) {
  const halfW = d.width / 2;
  const pivot = new THREE.Group();
  // Place pivot at the hinge jamb edge so the door swings normally on its hinges
  pivot.position.set(
    d.x - halfW * Math.cos(d.rotY),
    d.y,
    d.z + halfW * Math.sin(d.rotY)
  );
  pivot.rotation.y = d.rotY;

  const leaf = new THREE.Group();
  leaf.position.x = halfW;
  pivot.add(leaf);

  const style = d.doorStyle || (d.isExit ? 'gate' : 'victorian');

  if (style === 'gate') {
    // Heavy Wrought-Iron Hospital Main Gate + Chains & 3 Padlocks
    leaf.add(makeMesh(createBeveledBox(d.width, 0.14, 0.14, 0.02, 2), materials.metal, 0, 2.65, 0));
    leaf.add(makeMesh(createBeveledBox(d.width, 0.45, 0.14, 0.02, 2), materials.metal, 0, 0.22, 0));
    const bars = 9;
    for (let i = 0; i < bars; i++) {
      const bx = -d.width / 2 + 0.14 + (i / (bars - 1)) * (d.width - 0.28);
      leaf.add(makeMesh(new THREE.CylinderGeometry(0.032, 0.032, 2.6, 12), materials.metal, bx, 1.35, 0));
    }
    leaf.add(makeMesh(createBeveledBox(d.width, 0.1, 0.12, 0.015, 2), materials.metal, 0, 1.35, 0));

    // Crisscrossed Iron Chains & 3 Brass Padlocks
    const chainGroup = new THREE.Group();
    const linkGeo = new THREE.TorusGeometry(0.06, 0.018, 8, 16);
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const cx = -d.width * 0.42 + t * (d.width * 0.84);
      const cy = 1.25 + Math.sin(t * Math.PI) * -0.18;
      const link1 = makeMesh(linkGeo, materials.metal, cx, cy, 0.1);
      link1.rotation.y = i % 2 === 0 ? 0.3 : 1.3;
      chainGroup.add(link1);
      const link2 = makeMesh(linkGeo, materials.metal, cx, 1.55 - Math.sin(t * Math.PI) * 0.15, -0.1);
      link2.rotation.y = i % 2 === 0 ? 1.2 : 0.2;
      chainGroup.add(link2);
    }
    // 3 Padlocks (one per required key)
    [-0.42, 0, 0.42].forEach((px) => {
      chainGroup.add(makeMesh(createBeveledBox(0.14, 0.18, 0.07, 0.015, 2), materials.copper, px, 1.15, 0.14));
      chainGroup.add(makeMesh(new THREE.TorusGeometry(0.045, 0.014, 8, 16, Math.PI), materials.metal, px, 1.25, 0.14));
    });
    leaf.add(chainGroup);
    pivot.userData.chainGroup = chainGroup;
  } else if (style === 'clinical') {
    // Steel-framed Hospital Door with Frosted Glass Window & Push Plate
    leaf.add(makeMesh(createBeveledBox(d.width, 2.7, 0.11, 0.02, 2), materials.linen, 0, 1.35, 0));
    leaf.add(makeMesh(createBeveledBox(0.55, 0.95, 0.13, 0.015, 2), materials.metal, -0.25, 1.75, 0));
    leaf.add(makeMesh(new THREE.BoxGeometry(0.42, 0.82, 0.14), materials.glassSSS, -0.25, 1.75, 0));
    [-0.07, 0.07].forEach((pz) => {
      leaf.add(makeMesh(createBeveledBox(0.18, 0.45, 0.02, 0.005, 2), materials.metal, d.width * 0.34, 1.15, pz));
    });
  } else if (style === 'industrial') {
    // Heavy Reinforced Steel Door with Vent Slats & Porthole
    leaf.add(makeMesh(createBeveledBox(d.width, 2.7, 0.14, 0.02, 2), materials.metal, 0, 1.35, 0));
    leaf.add(makeMesh(new THREE.TorusGeometry(0.24, 0.035, 10, 24), materials.stone, 0, 1.85, 0.07));
    const porthole = makeMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.16, 20), materials.glassSSS, 0, 1.85, 0);
    porthole.rotation.x = Math.PI / 2;
    leaf.add(porthole);
    for (let s = 0; s < 5; s++) {
      leaf.add(makeMesh(new THREE.BoxGeometry(d.width * 0.55, 0.035, 0.16), materials.stone, 0, 0.45 + s * 0.09, 0));
    }
    [-0.08, 0.08].forEach((hz) => {
      leaf.add(makeMesh(createBeveledBox(0.16, 0.04, 0.06, 0.008, 2), materials.copper, d.width * 0.36, 1.15, hz));
    });
  } else {
    // Victorian Carved Mahogany Door
    leaf.add(makeMesh(createBeveledBox(d.width, 2.7, 0.12, 0.02, 2), materials.furniture, 0, 1.35, 0));
    [-0.055, 0.055].forEach((pz) => {
      leaf.add(makeMesh(createBeveledBox(d.width * 0.68, 0.95, 0.04, 0.015, 2), materials.wood, 0, 1.92, pz));
      leaf.add(makeMesh(createBeveledBox(d.width * 0.68, 0.85, 0.04, 0.015, 2), materials.wood, 0, 0.72, pz));
    });
    [-0.08, 0.08].forEach((hz) => {
      leaf.add(makeMesh(createBeveledBox(0.08, 0.26, 0.02, 0.006, 2), materials.copper, d.width * 0.36, 1.12, hz));
      leaf.add(makeMesh(createBeveledBox(0.14, 0.026, 0.026, 0.008, 2), materials.copper, d.width * 0.31, 1.14, hz + (hz > 0 ? 0.05 : -0.05)));
    });
  }

  [0.45, 1.35, 2.25].forEach((hy) => {
    leaf.add(makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 14), materials.copper, -halfW + 0.01, hy, 0));
  });

  return pivot;
}

export function buildHighPolyCloset(c, materials) {
  const g = new THREE.Group();
  g.position.set(c.x, c.y, c.z);

  // Turned bun feet
  const footGeo = createTurnedProfile([[0.04, 0], [0.07, 0.05], [0.05, 0.1], [0.06, 0.12]], 18);
  [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]].forEach(([fx, fz]) => {
    g.add(makeMesh(footGeo, materials.wood, fx, 0, fz));
  });

  // Main beveled wardrobe body
  g.add(makeMesh(createBeveledBox(1.42, 2.26, 1.2, 0.03, 2), materials.furniture, 0, 1.25, 0));
  // Tiered crown molding
  g.add(makeMesh(createBeveledBox(1.54, 0.1, 1.32, 0.025, 3), materials.wood, 0, 2.41, 0));
  g.add(makeMesh(createBeveledBox(1.62, 0.07, 1.4, 0.02, 2), materials.wood, 0, 2.48, 0));

  // Double paneled doors & brass knobs
  [-0.33, 0.33].forEach((dx) => {
    g.add(makeMesh(createBeveledBox(0.58, 1.96, 0.05, 0.015, 2), materials.wood, dx, 1.26, 0.6));
    g.add(makeMesh(new THREE.SphereGeometry(0.035, 16, 16), materials.copper, dx > 0 ? 0.08 : -0.08, 1.24, 0.64));
  });

  return g;
}

export function buildHighPolyStairs(r, materials) {
  const g = new THREE.Group();
  const width = r.maxX - r.minX;
  const cx = (r.minX + r.maxX) / 2;
  const steps = 16;
  const dz = (r.endZ - r.startZ) / steps;
  const dy = (r.endY - r.startY) / steps;

  for (let i = 0; i < steps; i++) {
    const sy = r.startY + (i + 0.5) * dy;
    const sz = r.startZ + (i + 0.5) * dz;
    g.add(makeMesh(createBeveledBox(width, Math.abs(dy) + 0.06, Math.abs(dz) + 0.08, 0.015, 2), materials.wood, cx, sy, sz));
  }

  // Handrails + Turned Balusters on both sides
  const balGeo = createTurnedProfile([
    [0.03, 0], [0.04, 0.12], [0.022, 0.35], [0.042, 0.55], [0.025, 0.78], [0.035, 0.9]
  ], 14);
  const newelGeo = createTurnedProfile([
    [0.065, 0], [0.07, 0.2], [0.05, 0.6], [0.075, 0.92], [0.06, 1.02], [0.02, 1.08]
  ], 20);

  [-width / 2 + 0.1, width / 2 - 0.1].forEach((offsetX) => {
    const rx = cx + offsetX;
    g.add(makeMesh(newelGeo, materials.furniture, rx, r.startY, r.startZ));
    g.add(makeMesh(newelGeo, materials.furniture, rx, r.endY, r.endZ));

    for (let i = 1; i < steps; i += 2) {
      const by = r.startY + i * dy;
      const bz = r.startZ + i * dz;
      g.add(makeMesh(balGeo, materials.wood, rx, by, bz));
    }

    const railCurve = new THREE.LineCurve3(
      new THREE.Vector3(rx, r.startY + 0.92, r.startZ),
      new THREE.Vector3(rx, r.endY + 0.92, r.endZ)
    );
    const railGeo = new THREE.TubeGeometry(railCurve, 20, 0.04, 14, false);
    g.add(makeMesh(railGeo, materials.furniture));
  });

  return g;
}

export function buildHighPolyChandelier(x, y, z, materials) {
  const chand = new THREE.Group();
  chand.position.set(x, y, z);

  const stemGeo = createTurnedProfile([
    [0.04, -0.35], [0.12, -0.25], [0.05, -0.1], [0.09, 0.05], [0.04, 0.25], [0.06, 0.48], [0.03, 0.7]
  ], 24);
  chand.add(makeMesh(stemGeo, materials.copper));
  chand.add(makeMesh(new THREE.TorusGeometry(0.68, 0.04, 18, 42), materials.copper, 0, -0.12, 0)).rotation.x = Math.PI / 2;

  const arms = 6;
  const cupGeo = createTurnedProfile([[0.02, 0], [0.07, 0.03], [0.05, 0.06]], 16);
  const candleGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.2, 16);
  const flameGeo = new THREE.SphereGeometry(0.026, 12, 12);

  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2;
    const ax = Math.cos(a) * 0.68;
    const az = Math.sin(a) * 0.68;

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(ax * 0.55, -0.35, az * 0.55),
      new THREE.Vector3(ax, -0.1, az)
    );
    chand.add(makeMesh(new THREE.TubeGeometry(curve, 16, 0.02, 12, false), materials.copper));
    chand.add(makeMesh(cupGeo, materials.copper, ax, -0.1, az));
    chand.add(makeMesh(candleGeo, materials.waxSSS, ax, 0.02, az));
    chand.add(makeMesh(flameGeo, materials.glowGold, ax, 0.14, az));
  }
  return chand;
}

export function buildHighPolyLivingRoom(materials) {
  const g = new THREE.Group();

  // Tufted Chesterfield Sofa
  const sofa = new THREE.Group();
  sofa.position.set(-12, 0, 13);
  const legGeo = createTurnedProfile(TURNED_LEG_PROFILE.map(([r, y]) => [r, y * 0.45]), 18);
  [[-1.55, -0.45], [1.55, -0.45], [-1.55, 0.45], [1.55, 0.45]].forEach(([lx, lz]) => {
    sofa.add(makeMesh(legGeo, materials.wood, lx, 0, lz));
  });
  sofa.add(makeMesh(createBeveledBox(3.4, 0.22, 1.15, 0.04, 3), materials.furniture, 0, 0.26, 0));
  // 3 Seat cushions
  [-1.02, 0, 1.02].forEach((cx) => {
    sofa.add(makeMesh(createBeveledBox(0.98, 0.18, 0.96, 0.05, 4), materials.fabric, cx, 0.44, -0.05));
  });
  // Tufted backrest + rolled arms
  sofa.add(makeMesh(createBeveledBox(3.4, 0.72, 0.3, 0.06, 4), materials.fabric, 0, 0.74, 0.45));
  [-1.62, 1.62].forEach((ax) => {
    const arm = makeMesh(new THREE.CylinderGeometry(0.2, 0.2, 1.15, 24), materials.fabric, ax, 0.62, 0);
    arm.rotation.x = Math.PI / 2;
    sofa.add(arm);
    sofa.add(makeMesh(new THREE.SphereGeometry(0.2, 20, 16), materials.fabric, ax, 0.62, -0.57));
    sofa.add(makeMesh(new THREE.SphereGeometry(0.2, 20, 16), materials.fabric, ax, 0.62, 0.57));
  });
  g.add(sofa);

  // Carved Coffee Table
  const coffee = new THREE.Group();
  coffee.position.set(-12, 0, 10.2);
  coffee.add(makeMesh(createBeveledBox(2.25, 0.09, 1.15, 0.03, 4), materials.furniture, 0, 0.46, 0));
  const cLegGeo = createTurnedProfile(TURNED_LEG_PROFILE, 20);
  [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]].forEach(([lx, lz]) => {
    coffee.add(makeMesh(cLegGeo, materials.wood, lx, 0, lz));
  });
  g.add(coffee);

  // Ornate Stone Fireplace with Fluted Columns & Logs
  const fp = new THREE.Group();
  fp.position.set(-12, 0, 15.4);
  fp.add(makeMesh(createBeveledBox(3.2, 0.18, 1.1, 0.04, 3), materials.stone, 0, 0.09, -0.1));
  fp.add(makeMesh(createBeveledBox(2.8, 1.7, 0.65, 0.04, 3), materials.stone, 0, 0.95, 0));
  fp.add(makeMesh(createBeveledBox(3.25, 0.18, 0.9, 0.04, 4), materials.wood, 0, 1.88, -0.05));
  [-1.15, 1.15].forEach((cx) => {
    fp.add(makeMesh(new THREE.CylinderGeometry(0.14, 0.16, 1.65, 24), materials.stone, cx, 0.95, -0.32));
  });
  // Firebox logs & glowing embers
  [-0.25, 0, 0.25].forEach((lx, i) => {
    const log = makeMesh(new THREE.CylinderGeometry(0.08, 0.09, 0.8, 16), materials.wood, lx, 0.26 + (i % 2) * 0.08, -0.35);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i - 1) * 0.25;
    fp.add(log);
  });
  fp.add(makeMesh(new THREE.SphereGeometry(0.32, 18, 14), materials.glowRed, 0, 0.22, -0.35));
  g.add(fp);

  return g;
}

export function buildHighPolyDiningRoom(materials) {
  const dining = new THREE.Group();
  dining.position.set(12, 0, 10);

  // Beveled Table Top + Turned Legs
  dining.add(makeMesh(createBeveledBox(2.3, 0.11, 5.3, 0.035, 4), materials.furniture, 0, 0.84, 0));
  dining.add(makeMesh(createBeveledBox(1.95, 0.12, 4.9, 0.02, 2), materials.wood, 0, 0.74, 0));
  const tLegGeo = createTurnedProfile(TURNED_LEG_PROFILE.map(([r, y]) => [r * 1.4, y * 1.75]), 22);
  [[-0.9, -2.25], [0.9, -2.25], [-0.9, 2.25], [0.9, 2.25]].forEach(([lx, lz]) => {
    dining.add(makeMesh(tLegGeo, materials.wood, lx, 0, lz));
  });

  // Tableware: Plates & Turned Goblets
  const plateGeo = createTurnedProfile([[0, 0], [0.14, 0.01], [0.2, 0.03], [0.19, 0.035]], 24);
  const gobletGeo = createTurnedProfile([[0.045, 0], [0.012, 0.02], [0.012, 0.09], [0.055, 0.14], [0.05, 0.19]], 20);
  [-1.6, 0, 1.6].forEach((cz) => {
    [-0.65, 0.65].forEach((px) => {
      dining.add(makeMesh(plateGeo, materials.linen, px, 0.9, cz));
      dining.add(makeMesh(gobletGeo, materials.copper, px * 0.72, 0.9, cz + 0.22));
    });
  });

  // 6 High-Back Chairs
  const cLegGeo = createTurnedProfile(TURNED_LEG_PROFILE, 16);
  [-1.6, 0, 1.6].forEach((cz) => {
    [-1.35, 1.35].forEach((cx) => {
      const chair = new THREE.Group();
      chair.position.set(cx, 0, cz);
      chair.rotation.y = cx > 0 ? Math.PI : 0;
      chair.add(makeMesh(createBeveledBox(0.52, 0.08, 0.52, 0.025, 3), materials.fabric, 0, 0.48, 0));
      [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([lx, lz]) => {
        chair.add(makeMesh(cLegGeo, materials.wood, lx, 0, lz));
      });
      chair.add(makeMesh(createBeveledBox(0.07, 0.68, 0.52, 0.02, 3), materials.furniture, -0.22, 0.84, 0));
      dining.add(chair);
    });
  });

  return dining;
}

export function buildHighPolyBedroom(materials, upperY) {
  const bed = new THREE.Group();
  bed.position.set(-11, upperY, 4);

  bed.add(makeMesh(createBeveledBox(2.65, 0.34, 3.25, 0.04, 3), materials.furniture, 0, 0.32, 0));
  bed.add(makeMesh(createBeveledBox(2.42, 0.32, 3.02, 0.08, 4), materials.linen, 0, 0.62, 0));
  bed.add(makeMesh(createBeveledBox(2.46, 0.24, 2.05, 0.07, 4), materials.fabric, 0, 0.68, -0.4));
  // Rounded pillows
  [-0.56, 0.56].forEach((px) => {
    bed.add(makeMesh(createBeveledBox(0.88, 0.18, 0.52, 0.06, 4), materials.linen, px, 0.82, 1.1));
  });
  // Carved headboard
  bed.add(makeMesh(createBeveledBox(2.6, 1.1, 0.14, 0.03, 3), materials.wood, 0, 1.0, 1.56));

  // Turned Four-Poster Columns with Finials
  const postGeo = createTurnedProfile([
    [0.08, 0], [0.09, 0.3], [0.06, 0.9], [0.08, 1.5], [0.055, 2.05], [0.085, 2.15], [0.03, 2.3]
  ], 22);
  [[-1.25, -1.55], [1.25, -1.55], [-1.25, 1.55], [1.25, 1.55]].forEach(([px, pz]) => {
    bed.add(makeMesh(postGeo, materials.wood, px, 0, pz));
  });

  return bed;
}

export function buildHighPolyBathroom(materials, upperY) {
  const g = new THREE.Group();

  // Clawfoot Tub
  const tub = new THREE.Group();
  tub.position.set(10, upperY, 4);
  tub.add(makeMesh(createBeveledBox(2.2, 0.58, 1.18, 0.12, 4), materials.linen, 0, 0.38, 0));
  tub.add(makeMesh(createBeveledBox(1.85, 0.12, 0.85, 0.04, 3), materials.glassSSS, 0, 0.63, 0));
  const clawGeo = createTurnedProfile([[0.05, 0], [0.03, 0.06], [0.06, 0.12]], 14);
  [[-0.85, -0.4], [0.85, -0.4], [-0.85, 0.4], [0.85, 0.4]].forEach(([fx, fz]) => {
    tub.add(makeMesh(clawGeo, materials.copper, fx, 0, fz));
  });
  // Curved Brass Faucet
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.95, 0.65, 0),
    new THREE.Vector3(-0.95, 0.85, 0),
    new THREE.Vector3(-0.78, 0.82, 0)
  ]);
  tub.add(makeMesh(new THREE.TubeGeometry(faucetCurve, 16, 0.025, 12, false), materials.copper));
  g.add(tub);

  // Pedestal Sink & Ornate Mirror
  const sinkPedestal = createTurnedProfile([
    [0.2, 0], [0.16, 0.1], [0.1, 0.45], [0.13, 0.72], [0.34, 0.84], [0.36, 0.9]
  ], 24);
  g.add(makeMesh(sinkPedestal, materials.linen, 13.3, upperY, 4));
  g.add(makeMesh(new THREE.TorusGeometry(0.55, 0.045, 16, 36), materials.copper, 13.6, upperY + 1.65, 4)).rotation.y = Math.PI / 2;
  g.add(makeMesh(new THREE.CylinderGeometry(0.52, 0.52, 0.04, 32), materials.mirror, 13.62, upperY + 1.65, 4)).rotation.z = Math.PI / 2;

  return g;
}

export function buildHighPolyProps(materials, basementY) {
  const g = new THREE.Group();

  // Basement Wooden Barrels (LatheGeometry + Iron Hoops)
  const barrelGeo = createTurnedProfile([
    [0.34, 0], [0.42, 0.25], [0.45, 0.52], [0.42, 0.8], [0.34, 1.05]
  ], 24);
  const hoopGeo = new THREE.TorusGeometry(0.43, 0.02, 12, 28);
  [[-8, basementY, -10], [-7.0, basementY, -10.3], [8, basementY, -6]].forEach(([bx, by, bz]) => {
    const b = new THREE.Group();
    b.position.set(bx, by, bz);
    b.add(makeMesh(barrelGeo, materials.wood));
    b.add(makeMesh(hoopGeo, materials.metal, 0, 0.24, 0)).rotation.x = Math.PI / 2;
    b.add(makeMesh(hoopGeo, materials.metal, 0, 0.8, 0)).rotation.x = Math.PI / 2;
    g.add(b);
  });

  // Entrance Hall Framed Oil Paintings (Beveled Gold Frames)
  [-5.7, 5.7].forEach((px) => {
    const frame = makeMesh(createBeveledBox(0.08, 1.5, 1.1, 0.025, 3), materials.copper, px, 1.85, 10);
    const canvas = makeMesh(new THREE.BoxGeometry(0.04, 1.2, 0.82), materials.fabric, px + (px < 0 ? 0.03 : -0.03), 1.85, 10);
    g.add(frame, canvas);
  });

  // Library Brass Globe
  const globeStand = createTurnedProfile([[0.16, 0], [0.04, 0.06], [0.04, 0.22], [0.08, 0.26]], 18);
  const globe = new THREE.Group();
  globe.position.set(-14.5, 0.85, -4);
  globe.add(makeMesh(createBeveledBox(0.9, 0.78, 1.4, 0.03, 3), materials.furniture, 0, -0.46, 0));
  globe.add(makeMesh(globeStand, materials.copper, 0, -0.06, 0));
  globe.add(makeMesh(new THREE.TorusGeometry(0.26, 0.018, 12, 32), materials.copper, 0, 0.42, 0));
  globe.add(makeMesh(new THREE.SphereGeometry(0.22, 28, 20), materials.tile, 0, 0.42, 0));
  g.add(globe);

  return g;
}


/**
 * Builds realistic 3D pickup models for Battery, Fuse, Medkit, and Escape Key.
 */
export function buildItemMesh(type) {
  const g = new THREE.Group();

  if (type === 'battery') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45, roughness: 0.4 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 20), bodyMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.09, 20), bandMat);
    band.position.y = 0.04;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 16), copperMat);
    cap.position.y = 0.145;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.025, 20), copperMat);
    base.position.y = -0.12;
    g.add(body, band, cap, base);
  } else if (type === 'fuse') {
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, transmission: 0.65, roughness: 0.15, thickness: 0.2 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9 });

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 16), glassMat);
    const filament = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 10), glowMat);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 16), brassMat);
    capTop.position.y = 0.11;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 16), brassMat);
    capBot.position.y = -0.11;
    g.add(tube, filament, capTop, capBot);
    g.rotation.z = Math.PI / 4;
  } else if (type === 'medkit') {
    const caseMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.4 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });

    const box = new THREE.Mesh(createBeveledBox(0.32, 0.14, 0.24, 0.018, 2), caseMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.045), redMat);
    crossH.position.y = 0.072;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.14), redMat);
    crossV.position.y = 0.072;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 14, Math.PI), metalMat);
    handle.position.set(0, 0.02, 0.12);
    handle.rotation.x = Math.PI / 2;
    g.add(box, crossH, crossV, handle);
  } else if (type === 'diary_page' || type === 'time_doc' || type === 'evidence' || type === 'music_clue') {
    // Aged Parchment / Medical Chart with Wax Seal & Ink Lines
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xe7d7b9, roughness: 0.9 });
    const inkMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 });
    const sheet = new THREE.Mesh(createBeveledBox(0.24, 0.015, 0.3, 0.005, 2), paperMat);
    sheet.rotation.x = 0.15;
    g.add(sheet);
    for (let l = 0; l < 4; l++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.004, 0.012), inkMat);
      line.position.set(0, 0.012, -0.07 + l * 0.04);
      line.rotation.x = 0.15;
      g.add(line);
    }
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.012, 14), waxMat);
    seal.position.set(0.06, 0.014, 0.09);
    g.add(seal);
  } else if (type === 'ancient_book') {
    // Leather-bound Tome with Gold Clasp & Pages
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.82 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    g.add(new THREE.Mesh(createBeveledBox(0.24, 0.06, 0.3, 0.008, 2), leatherMat));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.042, 0.27), pageMat);
    pages.position.x = 0.01;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 12), leatherMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.x = -0.11;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.068, 0.05), goldMat);
    clasp.position.x = 0.12;
    g.add(pages, spine, clasp);
  } else if (type === 'crystal') {
    // Faceted Energy Crystal Cluster on Brass Base
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.85, roughness: 0.28 });
    const crysMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, transmission: 0.6, roughness: 0.15, thickness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 16), brassMat);
    base.position.y = -0.1;
    const main = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), crysMat);
    main.position.y = 0.02;
    const side1 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 6), crysMat);
    side1.position.set(0.05, -0.02, 0.02);
    side1.rotation.z = -0.35;
    const side2 = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 6), crysMat);
    side2.position.set(-0.04, -0.03, -0.02);
    side2.rotation.z = 0.4;
    g.add(base, main, side1, side2);
  } else if (type === 'ritual_candle') {
    // Wax Candle in Brass Saucer with Flame
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.3 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const saucer = new THREE.Mesh(createTurnedProfile([[0.06, 0], [0.11, 0.02], [0.1, 0.03]], 18), brassMat);
    saucer.position.y = -0.12;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.2, 14), waxMat);
    candle.position.y = -0.01;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 10), flameMat);
    flame.position.y = 0.12;
    g.add(saucer, candle, flame);
  } else if (type === 'mech_part') {
    // Toothed Brass Gear & Steel Axle
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.82, roughness: 0.28 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 10, 20), brassMat);
    ring.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 14), steelMat);
    g.add(ring, hub);
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.035), brassMat);
      tooth.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
      tooth.rotation.y = -a;
      g.add(tooth);
    }
  } else if (type === 'bell_part') {
    // Turned Bronze Bell
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.85, roughness: 0.28 });
    const bell = new THREE.Mesh(createTurnedProfile([[0.11, 0], [0.08, 0.05], [0.06, 0.14], [0.03, 0.2], [0.02, 0.22]], 20), bronzeMat);
    bell.position.y = -0.1;
    g.add(bell);
  } else if (type === 'mirror_fragment') {
    // Jagged Reflective Mirror Shard (bright silver-cyan so clearly visible in 3D & UI)
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      metalness: 0.35,
      roughness: 0.14
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
    const shape = new THREE.Shape();
    shape.moveTo(-0.08, -0.12);
    shape.lineTo(0.09, -0.07);
    shape.lineTo(0.11, 0.06);
    shape.lineTo(-0.02, 0.14);
    shape.lineTo(-0.11, 0.03);
    shape.closePath();
    const shardGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 });
    shardGeo.center();
    const shard = new THREE.Mesh(shardGeo, mirrorMat);
    const backing = new THREE.Mesh(shardGeo, frameMat);
    backing.position.z = -0.008;
    g.add(shard, backing);
    g.rotation.y = 0.2;
  } else if (type === 'whisper_object' || type === 'ritual_object') {
    // Ornate Brass Chalice / Relic
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const chalice = new THREE.Mesh(createTurnedProfile([[0.07, 0], [0.02, 0.04], [0.02, 0.11], [0.09, 0.19], [0.08, 0.24]], 20), goldMat);
    chalice.position.y = -0.11;
    g.add(chalice);
  } else {
    // Escape Key
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.25, emissive: 0x92400e, emissiveIntensity: 0.35 });
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 10, 20), goldMat);
    bow.position.y = 0.11;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 12), goldMat);
    shaft.position.y = -0.04;
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.02), goldMat);
    tooth1.position.set(0.03, -0.11, 0);
    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.02), goldMat);
    tooth2.position.set(0.025, -0.06, 0);
    g.add(bow, shaft, tooth1, tooth2);
  }

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Builds an interactive 3D Drawer Cabinet or Supply Box for item pickups.
 */
export function buildContainerMesh(containerType = 'drawer') {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.82, roughness: 0.28 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 });

  if (containerType === 'box') {
    // Wooden Supply Crate with hinged lid
    const base = new THREE.Mesh(createBeveledBox(0.68, 0.42, 0.56, 0.02, 2), woodMat);
    base.position.y = 0.21;
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.43, 0.58), metalMat);
    strapL.position.set(-0.22, 0.21, 0);
    const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.43, 0.58), metalMat);
    strapR.position.set(0.22, 0.21, 0);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.43, -0.26);
    const lid = new THREE.Mesh(createBeveledBox(0.72, 0.08, 0.58, 0.018, 2), darkWoodMat);
    lid.position.set(0, 0.02, 0.26);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), brassMat);
    latch.position.set(0, -0.02, 0.55);
    lidPivot.add(lid, latch);

    g.add(base, strapL, strapR, lidPivot);
    g.userData.lidPivot = lidPivot;
  } else {
    // Wooden Drawer Cabinet with sliding top drawer
    const body = new THREE.Mesh(createBeveledBox(0.72, 0.72, 0.56, 0.02, 2), darkWoodMat);
    body.position.y = 0.36;
    const botDrawer = new THREE.Mesh(createBeveledBox(0.62, 0.24, 0.04, 0.01, 2), woodMat);
    botDrawer.position.set(0, 0.22, 0.28);
    const botPull = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), brassMat);
    botPull.position.set(0, 0.22, 0.31);

    const topDrawer = new THREE.Group();
    topDrawer.position.set(0, 0.54, 0.28);
    const front = new THREE.Mesh(createBeveledBox(0.62, 0.24, 0.05, 0.01, 2), woodMat);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.44), darkWoodMat);
    tray.position.set(0, -0.09, -0.22);
    const pull = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), brassMat);
    pull.position.set(0, 0, 0.04);
    topDrawer.add(front, tray, pull);

    g.add(body, botDrawer, botPull, topDrawer);
    g.userData.topDrawer = topDrawer;
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Builds an ornate carved pedestal & glass reliquary for mission stations.
 */
export function buildMissionStationMesh(category = 'whispers') {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3f4756, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.75 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.82, roughness: 0.28 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transmission: 0.72, roughness: 0.12, thickness: 0.2, transparent: true, opacity: 0.45 });
  const glowColor = category === 'whispers' ? 0x38bdf8 : category === 'shadows' ? 0xa855f7 : 0xf59e0b;
  const keyMat = new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 0.85, metalness: 0.85, roughness: 0.2 });

  // Tiered Plinth & Turned Column
  const plinth = new THREE.Mesh(createBeveledBox(0.82, 0.14, 0.82, 0.02, 2), stoneMat);
  plinth.position.y = 0.07;
  const col = new THREE.Mesh(
    createTurnedProfile([[0.28, 0], [0.22, 0.12], [0.16, 0.4], [0.2, 0.65], [0.3, 0.78]]),
    woodMat
  );
  col.position.y = 0.14;
  const cap = new THREE.Mesh(createBeveledBox(0.74, 0.08, 0.74, 0.02, 2), brassMat);
  cap.position.y = 0.96;

  // Glass Display Case & 3D Cursed Key inside
  const glassCase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), glassMat);
  glassCase.position.y = 1.24;

  const keyGroup = new THREE.Group();
  keyGroup.position.y = 1.24;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 10, 20), keyMat);
  bow.position.y = 0.09;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 12), keyMat);
  shaft.position.y = -0.04;
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.022, 0.018), keyMat);
  tooth1.position.set(0.028, -0.1, 0);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.022, 0.018), keyMat);
  tooth2.position.set(0.022, -0.055, 0);
  keyGroup.add(bow, shaft, tooth1, tooth2);

  g.add(plinth, col, cap, glassCase, keyGroup);
  g.userData.glassCase = glassCase;
  g.userData.keyGroup = keyGroup;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Builds a visible 3D wall light switch with toggle rocker and glowing status LED.
 */
export function buildLightSwitchMesh() {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.45, metalness: 0.15 });
  const rockerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.9 });

  const plate = new THREE.Mesh(createBeveledBox(0.03, 0.22, 0.14, 0.006, 2), plateMat);
  const rocker = new THREE.Mesh(createBeveledBox(0.025, 0.08, 0.05, 0.004, 2), rockerMat);
  rocker.position.set(0.015, 0, 0);
  rocker.rotation.z = 0.28;

  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), ledMat);
  led.position.set(0.018, 0.075, 0);

  g.add(plate, rocker, led);
  g.userData.rocker = rocker;
  g.userData.ledMat = ledMat;
  return g;
}
