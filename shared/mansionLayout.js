// Shared 3D 3-Floor Hospital/Asylum Architecture (Inspired by "The Ghost")
// Coordinate system: X (East+/West-), Y (Up+/Down-), Z (South+/North-)
// Floor 1 (Ground): Y = 0, Floor 2: Y = 4.2, Floor 3: Y = 8.4

export const FLOOR_HEIGHT = 4.0;
export const SLAB_THICKNESS = 0.2;
export const FLOOR1_Y = 0;
export const FLOOR2_Y = 4.2;
export const FLOOR3_Y = 8.4;
export const UPPER_Y = FLOOR2_Y;
export const BASEMENT_Y = -4.2;

export const FLOOR_Y_LEVELS = [FLOOR1_Y, FLOOR2_Y, FLOOR3_Y];

// Central Elevator Shaft at North end of Central Hallway
export const ELEVATOR = {
  minX: -2.0,
  maxX: 2.0,
  minZ: -10.0,
  maxZ: -6.5,
  doorZ: -6.5,
  callButtonX: 2.5,
  callButtonZ: -6.3,
  panelX: -1.65,
  panelZ: -8.2
};

// 3 Floors, 5 Distinct Rooms Each (15 Rooms Total) + Central Hallways
export const ROOMS = [
  // === FLOOR 1 (Y = 0) ===
  { id: 'f1_hallway', name: 'F1 Central Corridor', floor: 0, minX: -4, maxX: 4, minZ: -10, maxZ: 15, y: FLOOR1_Y },
  { id: 'f1_reception', name: 'F1 Reception & Waiting', floor: 0, minX: -18, maxX: -4, minZ: 6, maxZ: 15, y: FLOOR1_Y },
  { id: 'f1_cafeteria', name: 'F1 Cafeteria', floor: 0, minX: -18, maxX: -4, minZ: -2, maxZ: 6, y: FLOOR1_Y },
  { id: 'f1_kitchen', name: 'F1 Kitchen & Pantry', floor: 0, minX: -18, maxX: -4, minZ: -10, maxZ: -2, y: FLOOR1_Y },
  { id: 'f1_security', name: 'F1 Security & Lockers', floor: 0, minX: 4, maxX: 18, minZ: 3, maxZ: 15, y: FLOOR1_Y },
  { id: 'f1_boiler', name: 'F1 Boiler Room', floor: 0, minX: 4, maxX: 18, minZ: -10, maxZ: 3, y: FLOOR1_Y },

  // === FLOOR 2 (Y = 4.2) ===
  { id: 'f2_hallway', name: 'F2 Central Corridor', floor: 1, minX: -4, maxX: 4, minZ: -10, maxZ: 15, y: FLOOR2_Y },
  { id: 'f2_surgery', name: 'F2 Operating Theater', floor: 1, minX: -18, maxX: -4, minZ: 6, maxZ: 15, y: FLOOR2_Y },
  { id: 'f2_ward', name: 'F2 Patient Ward', floor: 1, minX: -18, maxX: -4, minZ: -2, maxZ: 6, y: FLOOR2_Y },
  { id: 'f2_pharmacy', name: 'F2 Pharmacy & Lab', floor: 1, minX: -18, maxX: -4, minZ: -10, maxZ: -2, y: FLOOR2_Y },
  { id: 'f2_radiology', name: 'F2 X-Ray & Radiology', floor: 1, minX: 4, maxX: 18, minZ: 3, maxZ: 15, y: FLOOR2_Y },
  { id: 'f2_office', name: "F2 Doctor's Office", floor: 1, minX: 4, maxX: 18, minZ: -10, maxZ: 3, y: FLOOR2_Y },

  // === FLOOR 3 (Y = 8.4) ===
  { id: 'f3_hallway', name: 'F3 Central Corridor', floor: 2, minX: -4, maxX: 4, minZ: -10, maxZ: 15, y: FLOOR3_Y },
  { id: 'f3_morgue', name: 'F3 Morgue & Autopsy', floor: 2, minX: -18, maxX: -4, minZ: 6, maxZ: 15, y: FLOOR3_Y },
  { id: 'f3_isolation', name: 'F3 Padded Isolation', floor: 2, minX: -18, maxX: -4, minZ: -2, maxZ: 6, y: FLOOR3_Y },
  { id: 'f3_archive', name: 'F3 Records Archive', floor: 2, minX: -18, maxX: -4, minZ: -10, maxZ: -2, y: FLOOR3_Y },
  { id: 'f3_chapel', name: 'F3 Asylum Chapel', floor: 2, minX: 4, maxX: 18, minZ: 3, maxZ: 15, y: FLOOR3_Y },
  { id: 'f3_director', name: "F3 Director's Suite", floor: 2, minX: 4, maxX: 18, minZ: -10, maxZ: 3, y: FLOOR3_Y }
];

export const RAMPS = [];

function wall(x1, z1, x2, z2, yBase, height = FLOOR_HEIGHT, style = 'tile') {
  return {
    minX: Math.min(x1, x2),
    maxX: Math.max(x1, x2),
    minY: yBase,
    maxY: yBase + height,
    minZ: Math.min(z1, z2),
    maxZ: Math.max(z1, z2),
    style
  };
}

function wallWithDoorX(x1, x2, z, yBase, doorCenterX, doorWidth = 2.2, style = 'tile') {
  const half = doorWidth / 2;
  const t = 0.25;
  const res = [];
  if (doorCenterX - half > x1) {
    res.push(wall(x1, z - t, doorCenterX - half, z + t, yBase, FLOOR_HEIGHT, style));
  }
  if (doorCenterX + half < x2) {
    res.push(wall(doorCenterX + half, z - t, x2, z + t, yBase, FLOOR_HEIGHT, style));
  }
  res.push({
    minX: doorCenterX - half,
    maxX: doorCenterX + half,
    minY: yBase + 2.7,
    maxY: yBase + FLOOR_HEIGHT,
    minZ: z - t,
    maxZ: z + t,
    style
  });
  return res;
}

function wallWithDoorZ(x, z1, z2, yBase, doorCenterZ, doorWidth = 2.2, style = 'tile') {
  const half = doorWidth / 2;
  const t = 0.25;
  const res = [];
  if (doorCenterZ - half > z1) {
    res.push(wall(x - t, z1, x + t, doorCenterZ - half, yBase, FLOOR_HEIGHT, style));
  }
  if (doorCenterZ + half < z2) {
    res.push(wall(x - t, doorCenterZ + half, x + t, z2, yBase, FLOOR_HEIGHT, style));
  }
  res.push({
    minX: x - t,
    maxX: x + t,
    minY: yBase + 2.7,
    maxY: yBase + FLOOR_HEIGHT,
    minZ: doorCenterZ - half,
    maxZ: doorCenterZ + half,
    style
  });
  return res;
}

export const WALLS = [];

FLOOR_Y_LEVELS.forEach((yBase, floorIdx) => {
  const outerStyle = floorIdx === 2 ? 'crimsonWall' : floorIdx === 1 ? 'sageWall' : 'plaster';
  const westStyle = floorIdx === 2 ? 'whiteTile' : floorIdx === 1 ? 'whiteTile' : 'plaster';
  const eastStyle = floorIdx === 2 ? 'crimsonWall' : floorIdx === 1 ? 'sageWall' : 'wood';

  // Outer Perimeter (x: -18..18, z: -10..15)
  if (floorIdx === 0) {
    WALLS.push(...wallWithDoorX(-18, 18, 15, yBase, 0, 2.6, 'stone')); // Main Entrance at South
  } else {
    WALLS.push(wall(-18.25, 14.75, 18.25, 15.25, yBase, FLOOR_HEIGHT, outerStyle));
  }
  WALLS.push(wall(-18.25, -10.25, 18.25, -9.75, yBase, FLOOR_HEIGHT, outerStyle)); // North outer
  WALLS.push(wall(-18.25, -10, -17.75, 15, yBase, FLOOR_HEIGHT, westStyle)); // West outer
  WALLS.push(wall(17.75, -10, 18.25, 15, yBase, FLOOR_HEIGHT, eastStyle)); // East outer

  // Elevator Shaft Side Walls (x = -2, x = 2, from z = -10 to -6.5) & Front Door Frame
  WALLS.push(wall(-2.2, -10, -1.85, -6.5, yBase, FLOOR_HEIGHT, 'metal'));
  WALLS.push(wall(1.85, -10, 2.2, -6.5, yBase, FLOOR_HEIGHT, 'metal'));
  WALLS.push(...wallWithDoorX(-4, 4, -6.5, yBase, 0, 2.2, 'metal'));

  // West Corridor Wall (x = -4) with 3 Room Doors (all south of elevator shaft z = -6.5)
  WALLS.push(...wallWithDoorZ(-4, 6, 15, yBase, 10.5, 2.2, westStyle));
  WALLS.push(...wallWithDoorZ(-4, -2, 6, yBase, 2.0, 2.2, westStyle));
  WALLS.push(...wallWithDoorZ(-4, -10, -2, yBase, -4.0, 2.2, westStyle));

  // East Corridor Wall (x = 4) with 2 Room Doors
  WALLS.push(...wallWithDoorZ(4, 3, 15, yBase, 9.0, 2.2, eastStyle));
  WALLS.push(...wallWithDoorZ(4, -10, 3, yBase, -3.5, 2.2, eastStyle));

  // West Wing Room Dividers
  WALLS.push(wall(-18, 5.75, -4, 6.25, yBase, FLOOR_HEIGHT, westStyle));
  WALLS.push(wall(-18, -2.25, -4, -1.75, yBase, FLOOR_HEIGHT, westStyle));

  // East Wing Room Divider
  WALLS.push(wall(4, 2.75, 18, 3.25, yBase, FLOOR_HEIGHT, eastStyle));
});

// Interactive Doors (5 room doors per floor + Chained Main Gate on F1)
export const DOORS = [
  { id: 'door_main_exit', x: 0, y: FLOOR1_Y, z: 15, rotY: 0, width: 2.6, locked: true, isExit: true, doorStyle: 'gate', label: 'Hospital Main Gate' },

  // Floor 1
  { id: 'door_f1_reception', x: -4, y: FLOOR1_Y, z: 10.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'victorian', label: 'Reception Door' },
  { id: 'door_f1_cafeteria', x: -4, y: FLOOR1_Y, z: 2.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'clinical', label: 'Cafeteria Door' },
  { id: 'door_f1_kitchen', x: -4, y: FLOOR1_Y, z: -4.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'industrial', label: 'Kitchen Door' },
  { id: 'door_f1_security', x: 4, y: FLOOR1_Y, z: 9.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'industrial', label: 'Security Room Door' },
  { id: 'door_f1_boiler', x: 4, y: FLOOR1_Y, z: -3.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'industrial', label: 'Boiler Room Door' },

  // Floor 2
  { id: 'door_f2_surgery', x: -4, y: FLOOR2_Y, z: 10.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'clinical', label: 'Operating Theater Door' },
  { id: 'door_f2_ward', x: -4, y: FLOOR2_Y, z: 2.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'clinical', label: 'Patient Ward Door' },
  { id: 'door_f2_pharmacy', x: -4, y: FLOOR2_Y, z: -4.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'clinical', label: 'Pharmacy Door' },
  { id: 'door_f2_radiology', x: 4, y: FLOOR2_Y, z: 9.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'clinical', label: 'Radiology Door' },
  { id: 'door_f2_office', x: 4, y: FLOOR2_Y, z: -3.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'victorian', label: "Doctor's Office Door" },

  // Floor 3
  { id: 'door_f3_morgue', x: -4, y: FLOOR3_Y, z: 10.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'industrial', label: 'Morgue Door' },
  { id: 'door_f3_isolation', x: -4, y: FLOOR3_Y, z: 2.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'industrial', label: 'Isolation Cell Door' },
  { id: 'door_f3_archive', x: -4, y: FLOOR3_Y, z: -4.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'victorian', label: 'Archive Door' },
  { id: 'door_f3_chapel', x: 4, y: FLOOR3_Y, z: 9.0, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'victorian', label: 'Chapel Door' },
  { id: 'door_f3_director', x: 4, y: FLOOR3_Y, z: -3.5, rotY: Math.PI / 2, width: 2.2, locked: false, doorStyle: 'victorian', label: "Director's Suite Door" }
];

// Metal Lockers (like "The Ghost") for hiding
export const CLOSETS = [
  { id: 'locker_f1_hall', x: -3.2, y: FLOOR1_Y, z: 5.0, rotY: Math.PI / 2, room: 'F1 Central Corridor' },
  { id: 'locker_f1_sec', x: 16.5, y: FLOOR1_Y, z: 13.5, rotY: 0, room: 'F1 Security & Lockers' },
  { id: 'locker_f2_hall', x: 3.2, y: FLOOR2_Y, z: 4.5, rotY: -Math.PI / 2, room: 'F2 Central Corridor' },
  { id: 'locker_f2_ward', x: -16.5, y: FLOOR2_Y, z: 4.5, rotY: 0, room: 'F2 Patient Ward' },
  { id: 'locker_f3_hall', x: -3.2, y: FLOOR3_Y, z: 4.5, rotY: Math.PI / 2, room: 'F3 Central Corridor' },
  { id: 'locker_f3_archive', x: -16.5, y: FLOOR3_Y, z: -8.5, rotY: 0, room: 'F3 Records Archive' }
];

export const GHOST_WAYPOINTS = [
  { id: 'wp_f1_hall', x: 0, y: FLOOR1_Y, z: 5 },
  { id: 'wp_f1_cafe', x: -11, y: FLOOR1_Y, z: 2 },
  { id: 'wp_f2_hall', x: 0, y: FLOOR2_Y, z: 5 },
  { id: 'wp_f2_surg', x: -11, y: FLOOR2_Y, z: 10 },
  { id: 'wp_f3_hall', x: 0, y: FLOOR3_Y, z: 5 },
  { id: 'wp_f3_morgue', x: -11, y: FLOOR3_Y, z: 10 }
];

export const ITEM_SPAWN_POINTS = [
  { x: -10, y: FLOOR1_Y, z: 10, room: 'F1 Reception & Waiting' },
  { x: 10, y: FLOOR1_Y, z: 9, room: 'F1 Security & Lockers' },
  { x: -10, y: FLOOR2_Y, z: 2, room: 'F2 Patient Ward' },
  { x: 10, y: FLOOR2_Y, z: 9, room: 'F2 X-Ray & Radiology' },
  { x: -10, y: FLOOR3_Y, z: 10, room: 'F3 Morgue & Autopsy' },
  { x: 10, y: FLOOR3_Y, z: -4, room: "F3 Director's Suite" }
];

export const PUZZLE_STATIONS = {
  generator: { x: 12, y: FLOOR1_Y, z: -3.2, label: 'Boiler Generator (Key #1)' },
  libraryBooks: [
    { id: 'book_0', x: -14.2, y: FLOOR2_Y, z: 10.5, label: 'Surgical Chart (Digit 1)' },
    { id: 'book_1', x: -11.0, y: FLOOR2_Y, z: 0.5, label: 'Ward Clipboard (Digit 2)' },
    { id: 'book_2', x: 10.5, y: FLOOR2_Y, z: 13.8, label: 'X-Ray Log (Digit 3)' }
  ],
  libraryKeypad: { x: 11.0, y: FLOOR2_Y, z: -4.0, label: "Doctor's Office Safe (Key #2)" },
  symbolClues: [
    { id: 'clue_0', x: -11.0, y: FLOOR3_Y, z: 10.5, room: 'F3 Morgue & Autopsy' },
    { id: 'clue_1', x: -15.5, y: FLOOR3_Y, z: 2.0, room: 'F3 Padded Isolation' },
    { id: 'clue_2', x: -11.5, y: FLOOR3_Y, z: -3.5, room: 'F3 Records Archive' }
  ],
  symbolAltar: { x: 11.0, y: FLOOR3_Y, z: 13.5, label: 'Chapel Ritual Altar (Key #3)' },
  valveA: { x: 8, y: FLOOR1_Y, z: -7, label: 'Valve A' },
  valveB: { x: 15, y: FLOOR1_Y, z: -7, label: 'Valve B' }
};

export function isInsideElevator(x, z) {
  return x >= ELEVATOR.minX && x <= ELEVATOR.maxX && z >= ELEVATOR.minZ && z <= ELEVATOR.maxZ;
}

export function getFloorYAt(x, z, currentY, elevatorState = null) {
  if (elevatorState && isInsideElevator(x, z)) {
    if (Math.abs(currentY - elevatorState.y) < 2.2) {
      return elevatorState.y;
    }
  }
  if (currentY >= FLOOR3_Y - 1.5) return FLOOR3_Y;
  if (currentY >= FLOOR2_Y - 1.5) return FLOOR2_Y;
  return FLOOR1_Y;
}

export function getRoomNameAt(x, y, z) {
  if (isInsideElevator(x, z)) return 'Elevator';
  for (const r of ROOMS) {
    if (
      Math.abs(y - r.y) < 2.2 &&
      x >= r.minX && x <= r.maxX &&
      z >= r.minZ && z <= r.maxZ
    ) {
      return r.name;
    }
  }
  return 'Corridor';
}

export function resolveCircleWallCollision(x, y, z, radius, doorsState = {}, elevatorState = null) {
  let nx = x;
  let nz = z;

  const colliders = [...WALLS];

  // Add closed doors as colliders
  for (const d of DOORS) {
    if (Math.abs(d.y - y) > 1.8) continue;
    const st = doorsState[d.id];
    if (st && st.open) continue;

    if (Math.abs(d.rotY) < 0.1) {
      colliders.push({
        minX: d.x - d.width / 2,
        maxX: d.x + d.width / 2,
        minY: d.y,
        maxY: d.y + 3,
        minZ: d.z - 0.2,
        maxZ: d.z + 0.2
      });
    } else {
      colliders.push({
        minX: d.x - 0.2,
        maxX: d.x + 0.2,
        minY: d.y,
        maxY: d.y + 3,
        minZ: d.z - d.width / 2,
        maxZ: d.z + d.width / 2
      });
    }
  }

  // Elevator shaft door barrier when elevator is not open at player's floor
  const playerFloor = y >= FLOOR3_Y - 1.5 ? 2 : y >= FLOOR2_Y - 1.5 ? 1 : 0;
  const elevAtThisFloor =
    elevatorState &&
    elevatorState.doorOpen &&
    !elevatorState.moving &&
    elevatorState.currentFloor === playerFloor;

  if (!elevAtThisFloor) {
    colliders.push({
      minX: -1.1,
      maxX: 1.1,
      minY: playerFloor * FLOOR2_Y,
      maxY: playerFloor * FLOOR2_Y + 3,
      minZ: ELEVATOR.doorZ - 0.22,
      maxZ: ELEVATOR.doorZ + 0.22
    });
  }

  for (const c of colliders) {
    if (y + 1.6 < c.minY || y + 0.2 > c.maxY) continue;

    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));

    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const overlapLeft = Math.abs(nx - c.minX);
        const overlapRight = Math.abs(c.maxX - nx);
        const overlapTop = Math.abs(nz - c.minZ);
        const overlapBottom = Math.abs(c.maxZ - nz);
        const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
        if (minOverlap === overlapLeft) nx = c.minX - radius;
        else if (minOverlap === overlapRight) nx = c.maxX + radius;
        else if (minOverlap === overlapTop) nz = c.minZ - radius;
        else nz = c.maxZ + radius;
      }
    }
  }

  return { x: nx, z: nz };
}
