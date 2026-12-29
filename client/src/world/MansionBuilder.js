import * as THREE from 'three';
import {
  BASEMENT_Y,
  CLOSETS,
  DOORS,
  FLOOR_HEIGHT,
  PUZZLE_STATIONS,
  RAMPS,
  ROOMS,
  UPPER_Y,
  WALLS
} from '@shared/mansionLayout.js';
import { createPBRTextureSet } from './ProceduralTextures.js';
import {
  buildHighPolyDoor,
  buildLightSwitchMesh
} from './HighPolyModels.js';
import {
  buildAll15HospitalRooms,
  buildElevatorSystem,
  buildMetalLocker
} from './HospitalRooms.js';

function ensureUV2(geometry) {
  if (geometry.attributes.uv && !geometry.attributes.uv2) {
    geometry.setAttribute('uv2', geometry.attributes.uv.clone());
  }
  return geometry;
}

export class MansionBuilder {
  constructor(scene) {
    this.scene = scene;
    this.mansionGroup = new THREE.Group();
    this.menuGroup = new THREE.Group();
    this.doorMeshes = new Map();
    this.switchMeshes = new Map();
    this.flickerLights = [];
    this.dustPoints = null;
    this.lightningLight = null;
    this.moonShadowLight = null;
    this.graphicsQuality = 'medium';

    this.pbrSets = {
      wood: createPBRTextureSet({ baseHex: '#6b472e', accentHex: '#3f2717', pattern: 'wood', repeatX: 2, repeatY: 2 }),
      floorWood: createPBRTextureSet({ baseHex: '#593a24', accentHex: '#331e10', pattern: 'wood', repeatX: 4, repeatY: 4 }),
      stone: createPBRTextureSet({ baseHex: '#585f68', accentHex: '#343940', pattern: 'stone', repeatX: 3, repeatY: 2 }),
      concrete: createPBRTextureSet({ baseHex: '#5a6068', accentHex: '#3d4249', pattern: 'concrete', repeatX: 3, repeatY: 3 }),
      tile: createPBRTextureSet({ baseHex: '#7d8f96', accentHex: '#526168', pattern: 'tile', repeatX: 4, repeatY: 4 }),
      whiteTile: createPBRTextureSet({ baseHex: '#cbd5e1', accentHex: '#94a3b8', pattern: 'tile', repeatX: 5, repeatY: 5 }),
      plaster: createPBRTextureSet({ baseHex: '#8d9ca3', accentHex: '#68767d', pattern: 'concrete', repeatX: 3, repeatY: 2 }),
      sageWall: createPBRTextureSet({ baseHex: '#6d9184', accentHex: '#4b695e', pattern: 'concrete', repeatX: 3, repeatY: 2 }),
      crimsonWall: createPBRTextureSet({ baseHex: '#692a34', accentHex: '#42171e', pattern: 'wood', repeatX: 3, repeatY: 2 })
    };

    this.materials = this._createMaterials();
  }

  _makePBRMat(setKey, roughness = 0.85, metalness = 0.05) {
    const s = this.pbrSets[setKey];
    return new THREE.MeshStandardMaterial({
      map: s.map,
      normalMap: s.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: s.roughnessMap,
      aoMap: s.aoMap,
      aoMapIntensity: 0.85,
      roughness,
      metalness
    });
  }

  _createMaterials() {
    return {
      wood: this._makePBRMat('wood', 0.78),
      stone: this._makePBRMat('stone', 0.88),
      concrete: this._makePBRMat('concrete', 0.92),
      tile: this._makePBRMat('tile', 0.35, 0.08),
      whiteTile: this._makePBRMat('whiteTile', 0.28, 0.1),
      plaster: this._makePBRMat('plaster', 0.82),
      sageWall: this._makePBRMat('sageWall', 0.8),
      crimsonWall: this._makePBRMat('crimsonWall', 0.84),
      attic: this._makePBRMat('wood', 0.9),
      floorWood: this._makePBRMat('floorWood', 0.68),
      furniture: new THREE.MeshStandardMaterial({
        map: this.pbrSets.wood.map,
        normalMap: this.pbrSets.wood.normalMap,
        aoMap: this.pbrSets.wood.aoMap,
        color: 0x7c5035,
        roughness: 0.7
      }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x6e2430, roughness: 0.9 }),
      emeraldVelvet: new THREE.MeshStandardMaterial({ color: 0x0f6b50, roughness: 0.85 }),
      linen: new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x525b66, metalness: 0.72, roughness: 0.35 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.3 }),
      mirror: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.95, roughness: 0.08 }),
      // Subsurface Scattering (SSS) Materials
      waxSSS: new THREE.MeshPhysicalMaterial({
        color: 0xfef3c7,
        roughness: 0.38,
        transmission: 0.55,
        thickness: 0.45,
        attenuationColor: new THREE.Color(0xf59e0b),
        attenuationDistance: 0.35,
        emissive: 0x78350f,
        emissiveIntensity: 0.25
      }),
      glassSSS: new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        roughness: 0.18,
        transmission: 0.72,
        thickness: 0.5,
        attenuationColor: new THREE.Color(0x0284c7),
        attenuationDistance: 0.6,
        ior: 1.45
      }),
      glowCyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }),
      glowRed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.95 }),
      glowGold: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.85 })
    };
  }

  applyGraphicsQuality(quality) {
    this.graphicsQuality = quality;
    const useMaps = quality !== 'low';
    const useSSS = quality === 'high' || quality === 'ultra';

    ['wood', 'stone', 'concrete', 'tile', 'attic', 'floorWood', 'furniture'].forEach((k) => {
      const m = this.materials[k];
      const src = this.pbrSets[k === 'attic' || k === 'furniture' ? 'wood' : k];
      m.normalMap = useMaps ? src.normalMap : null;
      m.aoMap = useMaps ? src.aoMap : null;
      m.roughnessMap = useMaps ? src.roughnessMap : null;
      m.needsUpdate = true;
    });

    this.materials.waxSSS.transmission = useSSS ? 0.55 : 0;
    this.materials.glassSSS.transmission = useSSS ? 0.72 : 0.2;
    this.materials.waxSSS.needsUpdate = true;
    this.materials.glassSSS.needsUpdate = true;

    if (this.moonShadowLight) {
      this.moonShadowLight.castShadow = quality !== 'low';
      const res = quality === 'ultra' ? 2048 : quality === 'high' ? 1024 : 512;
      if (this.moonShadowLight.shadow.mapSize.width !== res) {
        this.moonShadowLight.shadow.mapSize.set(res, res);
        this.moonShadowLight.shadow.map?.dispose();
        this.moonShadowLight.shadow.map = null;
      }
    }
  }

  buildMenuBackdrop() {
    this.menuGroup.clear();
    const ground = new THREE.Mesh(
      ensureUV2(new THREE.PlaneGeometry(80, 80)),
      this.materials.stone
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.menuGroup.add(ground);

    const facade = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(22, 10, 12)), this.materials.stone);
    facade.position.set(0, 5, -14);
    facade.castShadow = true;
    facade.receiveShadow = true;
    this.menuGroup.add(facade);

    const roof = new THREE.Mesh(ensureUV2(new THREE.ConeGeometry(16, 6, 4)), this.materials.wood);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 13, -14);
    roof.castShadow = true;
    this.menuGroup.add(roof);

    const winMat = new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xd97706, emissiveIntensity: 1.1 });
    [-6, -2, 2, 6].forEach((x) => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), winMat);
      w.position.set(x, 6.2, -7.9);
      this.menuGroup.add(w);
    });

    const moon = new THREE.DirectionalLight(0x94a3b8, 0.75);
    moon.position.set(14, 24, 12);
    moon.castShadow = true;
    this.menuGroup.add(moon);

    this.lightningLight = new THREE.DirectionalLight(0xcbd5e1, 0);
    this.lightningLight.position.set(-15, 25, 5);
    this.menuGroup.add(this.lightningLight);

    this.scene.add(this.menuGroup);
  }

  buildMansion(graphicsQuality = 'medium') {
    this.mansionGroup.clear();
    this.doorMeshes.clear();
    this.flickerLights = [];

    // Soft Directional Moonlight for Soft Shadows
    this.moonShadowLight = new THREE.DirectionalLight(0x64748b, 0.45);
    this.moonShadowLight.position.set(18, 28, 16);
    this.moonShadowLight.castShadow = true;
    this.moonShadowLight.shadow.camera.left = -24;
    this.moonShadowLight.shadow.camera.right = 24;
    this.moonShadowLight.shadow.camera.top = 24;
    this.moonShadowLight.shadow.camera.bottom = -24;
    this.moonShadowLight.shadow.camera.near = 1;
    this.moonShadowLight.shadow.camera.far = 65;
    this.moonShadowLight.shadow.bias = -0.0005;
    this.moonShadowLight.shadow.radius = 3.5;
    this.mansionGroup.add(this.moonShadowLight);

    // Floors & Ceilings (leave elevator shaft z: -10..-6.5 open in hallways)
    ROOMS.forEach((r) => {
      const isHallway = r.id.endsWith('hallway');
      const minZ = isHallway ? -6.5 : r.minZ;
      const w = r.maxX - r.minX;
      const d = r.maxZ - minZ;
      const cx = (r.minX + r.maxX) / 2;
      const cz = (minZ + r.maxZ) / 2;

      let floorMat = this.materials.tile;
      let lightColor = 0xffe6cc;
      if (r.id.endsWith('hallway')) {
        floorMat = this.materials.whiteTile;
        lightColor = 0x67e8f9; // Cool cyan corridor glow (Image 2)
      } else if (r.id.includes('reception') || r.id.includes('office') || r.id.includes('chapel') || r.id.includes('director') || r.id.includes('archive')) {
        floorMat = this.materials.floorWood;
        lightColor = 0xffc478; // Warm golden Victorian glow (Image 1)
      } else if (r.id.includes('surgery') || r.id.includes('ward') || r.id.includes('pharmacy') || r.id.includes('radiology') || r.id.includes('morgue')) {
        floorMat = this.materials.whiteTile;
        lightColor = 0xe0f2fe; // Crisp clinical light
      } else if (r.id.includes('boiler') || r.id.includes('isolation')) {
        floorMat = this.materials.concrete;
        lightColor = 0xfde68a;
      }

      const floor = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(w, 0.2, d)), floorMat);
      floor.position.set(cx, r.y - 0.1, cz);
      floor.receiveShadow = true;
      this.mansionGroup.add(floor);

      const ceilMat = r.id.includes('director') || r.id.includes('chapel') ? this.materials.wood : this.materials.plaster;
      const ceil = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(w, 0.2, d)), ceilMat);
      ceil.position.set(cx, r.y + FLOOR_HEIGHT + 0.1, cz);
      this.mansionGroup.add(ceil);

      // Center Ceiling Lamp Fixture + PointLight
      const bulbMat = new THREE.MeshStandardMaterial({
        color: lightColor,
        emissive: lightColor,
        emissiveIntensity: 0.9,
        roughness: 0.25
      });
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.08, 16), this.materials.metal);
      lampBase.position.set(cx, r.y + FLOOR_HEIGHT - 0.04, cz);
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6), bulbMat);
      lampBulb.position.set(cx, r.y + FLOOR_HEIGHT - 0.08, cz);
      this.mansionGroup.add(lampBase, lampBulb);

      const light = new THREE.PointLight(lightColor, 0.92, 16, 1.35);
      light.position.set(cx, r.y + FLOOR_HEIGHT - 0.45, cz);
      this.mansionGroup.add(light);
      const haunted = /hallway|morgue|isolation|boiler|surgery|chapel/.test(r.id);
      this.flickerLights.push({ roomId: r.id, light, bulbMat, baseIntensity: 0.92, haunted, phase: Math.random() * 10 });
    });

    // Walls
    WALLS.forEach((w) => {
      const sx = w.maxX - w.minX;
      const sy = w.maxY - w.minY;
      const sz = w.maxZ - w.minZ;
      const mat = this.materials[w.style] || this.materials.wood;
      const mesh = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(sx, sy, sz)), mat);
      mesh.position.set((w.minX + w.maxX) / 2, (w.minY + w.maxY) / 2, (w.minZ + w.maxZ) / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.mansionGroup.add(mesh);
    });

    // High-Poly Interactive Doors (beveled panels, raised trim, brass lever handles & hinges)
    DOORS.forEach((d) => {
      const pivot = buildHighPolyDoor(d, this.materials);
      this.mansionGroup.add(pivot);
      this.doorMeshes.set(d.id, { pivot, baseRotY: d.rotY, targetOpen: false });

      if (!d.isExit) {
        const roomId = d.id.replace('door_', '');
        const sw = buildLightSwitchMesh();
        const isWest = d.x < 0;
        sw.position.set(d.x + (isWest ? -0.27 : 0.27), d.y + 1.35, d.z + 1.45);
        sw.rotation.y = isWest ? Math.PI : 0;
        this.mansionGroup.add(sw);
        this.switchMeshes.set(roomId, sw);
      }
    });

    // Metal Lockers (like "The Ghost")
    CLOSETS.forEach((c) => {
      this.mansionGroup.add(buildMetalLocker(c, this.materials));
    });

    // 3-Floor Elevator System
    this.elevatorVisuals = buildElevatorSystem(this.materials);
    this.mansionGroup.add(this.elevatorVisuals.group);

    // 15 Distinct Hospital/Asylum Rooms (5 per floor)
    this.mansionGroup.add(buildAll15HospitalRooms(this.materials));

    // 3D Mission Stations (Generator, Medical Charts/Safe, Symbol Carvings/Altar)
    // (Dynamic randomized stations are spawned by main.js via buildMissionStationMesh)

    this.applyGraphicsQuality(graphicsQuality);
    this.scene.add(this.mansionGroup);
  }

  _buildInstancedArchitecture() {
    // 1. Instanced Ceiling Rafters across all rooms
    const beamGeo = ensureUV2(new THREE.BoxGeometry(0.24, 0.24, 10));
    const beamTransforms = [];
    const dummy = new THREE.Object3D();

    ROOMS.forEach((r) => {
      const w = r.maxX - r.minX;
      const d = r.maxZ - r.minZ;
      const cx = (r.minX + r.maxX) / 2;
      const cz = (r.minZ + r.maxZ) / 2;
      const count = Math.max(2, Math.floor(w / 4));
      for (let i = 0; i < count; i++) {
        const bx = r.minX + ((i + 0.5) / count) * w;
        dummy.position.set(bx, r.y + FLOOR_HEIGHT - 0.12, cz);
        dummy.scale.set(1, 1, d / 10);
        dummy.updateMatrix();
        beamTransforms.push(dummy.matrix.clone());
      }
    });

    const beamMesh = new THREE.InstancedMesh(beamGeo, this.materials.wood, beamTransforms.length);
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    beamTransforms.forEach((mat, i) => beamMesh.setMatrixAt(i, mat));
    beamMesh.instanceMatrix.needsUpdate = true;
    this.mansionGroup.add(beamMesh);

    // 2. Instanced Library Books (180 books across 3 bookshelves)
    const bookGeo = new THREE.BoxGeometry(0.26, 0.34, 0.08);
    const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    const bookCount = 180;
    const bookInst = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
    const palette = [new THREE.Color(0x7f1d1d), new THREE.Color(0x1e3a8a), new THREE.Color(0x14532d), new THREE.Color(0x78350f), new THREE.Color(0x3f3f46)];
    let bIdx = 0;
    [-6.2, -2.0, 2.2].forEach((shelfZ) => {
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 20; col++) {
          if (bIdx >= bookCount) break;
          dummy.position.set(-16.45, 0.65 + row * 0.85, shelfZ - 0.95 + col * 0.1);
          dummy.scale.set(1, 0.8 + (col % 3) * 0.12, 1);
          dummy.rotation.set(0, 0, (col % 7 === 0) ? 0.08 : 0);
          dummy.updateMatrix();
          bookInst.setMatrixAt(bIdx, dummy.matrix);
          bookInst.setColorAt(bIdx, palette[(bIdx + row) % palette.length]);
          bIdx++;
        }
      }
    });
    bookInst.instanceMatrix.needsUpdate = true;
    if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
    this.mansionGroup.add(bookInst);

    // 3. Instanced Wax Candles (SSS Material)
    const candleGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.28, 8);
    const candlePositions = [
      [0, 3.1, 11], [-0.4, 3.1, 11], [0.4, 3.1, 11], [0, 3.1, 10.6], [0, 3.1, 11.4],
      [12, 1.0, 8.5], [12, 1.0, 11.5], [-12, 1.6, 15.1], [0, UPPER_Y + 1.25, -12.5]
    ];
    const candleInst = new THREE.InstancedMesh(candleGeo, this.materials.waxSSS, candlePositions.length);
    candlePositions.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      candleInst.setMatrixAt(i, dummy.matrix);
    });
    candleInst.instanceMatrix.needsUpdate = true;
    this.mansionGroup.add(candleInst);
  }

  _addPart(parent, geo, mat, x, y, z) {
    const m = new THREE.Mesh(ensureUV2(geo), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _buildDetailedFurniture() {
    // Entrance Hall Rug & High-Poly 6-Arm Chandelier
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(4.2, 0.04, 6.5), this.materials.fabric, 0, 0.02, 11);
    this.mansionGroup.add(buildHighPolyChandelier(0, 3.3, 11, this.materials));

    // Living Room: Tufted Sofa, Carved Coffee Table, Ornate Fireplace
    this.mansionGroup.add(buildHighPolyLivingRoom(this.materials));

    // Dining Room: Beveled Table, Tableware & 6 High-Back Chairs
    this.mansionGroup.add(buildHighPolyDiningRoom(this.materials));

    // Kitchen: Counters & Stove
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(1.8, 0.95, 7.6), this.materials.stone, 15.6, 0.48, -2);
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(1.85, 0.12, 7.7), this.materials.tile, 15.6, 0.98, -2);
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(1.4, 0.95, 1.4), this.materials.metal, 15.6, 0.5, 0);

    // Library: Shelving Frames
    [-6.2, -2.0, 2.2].forEach((z) => {
      this._addPart(this.mansionGroup, new THREE.BoxGeometry(0.9, 3.0, 2.2), this.materials.furniture, -16.8, 1.5, z);
    });

    // Master Bedroom: High-Poly Four-Poster Bed
    this.mansionGroup.add(buildHighPolyBedroom(this.materials, UPPER_Y));

    // Bathroom: Clawfoot Tub, Pedestal Sink & Ornate Mirror
    this.mansionGroup.add(buildHighPolyBathroom(this.materials, UPPER_Y));

    // Basement Barrels, Framed Paintings & Library Globe
    this.mansionGroup.add(buildHighPolyProps(this.materials, BASEMENT_Y));
  }

  _buildPuzzleStations() {
    // 1. Basement Generator (Engine block + Copper coils + Gauge)
    const gen = PUZZLE_STATIONS.generator;
    const genGrp = new THREE.Group();
    genGrp.position.set(gen.x, gen.y, gen.z);
    this._addPart(genGrp, new THREE.BoxGeometry(1.8, 1.2, 1.1), this.materials.metal, 0, 0.6, 0);
    this._addPart(genGrp, new THREE.CylinderGeometry(0.25, 0.25, 0.8, 12), this.materials.copper, -0.4, 1.4, 0).rotation.z = Math.PI / 2;
    this._addPart(genGrp, new THREE.CylinderGeometry(0.25, 0.25, 0.8, 12), this.materials.copper, 0.4, 1.4, 0).rotation.z = Math.PI / 2;
    this._addPart(genGrp, new THREE.BoxGeometry(0.35, 0.35, 0.15), this.materials.glowGold, 0, 1.3, 0.52);
    this.mansionGroup.add(genGrp);

    // 2. Library Books & Keypad
    PUZZLE_STATIONS.libraryBooks.forEach((b) => {
      this._addPart(this.mansionGroup, new THREE.BoxGeometry(0.35, 0.3, 0.25), this.materials.glowCyan, b.x + 0.3, b.y + 1.2, b.z);
    });
    const kp = PUZZLE_STATIONS.libraryKeypad;
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(0.5, 0.6, 0.2), this.materials.glowGold, kp.x, kp.y + 1.2, kp.z);

    // 3. Symbol Clues & Chapel Altar (with SSS Crystal)
    PUZZLE_STATIONS.symbolClues.forEach((c) => {
      this._addPart(this.mansionGroup, new THREE.BoxGeometry(0.2, 0.8, 0.8), this.materials.glassSSS, c.x, c.y + 1.5, c.z);
    });
    const alt = PUZZLE_STATIONS.symbolAltar;
    this._addPart(this.mansionGroup, new THREE.BoxGeometry(2.0, 1.0, 1.2), this.materials.stone, alt.x, alt.y + 0.5, alt.z);
    this._addPart(this.mansionGroup, new THREE.OctahedronGeometry(0.35), this.materials.glowRed, alt.x, alt.y + 1.45, alt.z);
  }

  _addDustParticles(count) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 12 - 4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0x9ca3af, size: 0.06, transparent: true, opacity: 0.45 });
    this.dustPoints = new THREE.Points(geo, mat);
    this.mansionGroup.add(this.dustPoints);
  }

  setMode(mode) {
    this.menuGroup.visible = mode === 'menu';
    this.mansionGroup.visible = mode === 'game';
  }

  updateDoor(doorId, open, locked = false) {
    const d = this.doorMeshes.get(doorId);
    if (d) {
      d.targetOpen = open;
      if (d.pivot.userData.chainGroup) {
        d.pivot.userData.chainGroup.visible = Boolean(locked);
      }
    }
  }

  update(dt, elapsed, ghostPos, playerPos, powerRestored, elevatorState = null, roomLightsState = null) {
    if (this.menuGroup.visible && this.lightningLight) {
      if (Math.random() < 0.006) this.lightningLight.intensity = 3.5;
      else this.lightningLight.intensity *= 0.85;
      return;
    }

    for (const d of this.doorMeshes.values()) {
      const targetRot = d.baseRotY + (d.targetOpen ? Math.PI * 0.48 : 0);
      const speed = d.targetOpen ? 4.8 : 2.6; // Doors close noticeably slower
      d.pivot.rotation.y += (targetRot - d.pivot.rotation.y) * Math.min(1, dt * speed);
    }

    // Animate Elevator Cab & Sliding Floor Doors
    if (this.elevatorVisuals && elevatorState) {
      this.elevatorVisuals.cab.position.y += (elevatorState.y - this.elevatorVisuals.cab.position.y) * Math.min(1, dt * 14);
      this.elevatorVisuals.floorDoors.forEach((fd, idx) => {
        const open = elevatorState.doorOpen && !elevatorState.moving && elevatorState.currentFloor === idx;
        const targetLeft = open ? -1.55 : -0.54;
        const targetRight = open ? 1.55 : 0.54;
        fd.left.position.x += (targetLeft - fd.left.position.x) * Math.min(1, dt * 8);
        fd.right.position.x += (targetRight - fd.right.position.x) * Math.min(1, dt * 8);
      });
    }

    const ghostDist = ghostPos && playerPos
      ? Math.hypot(ghostPos.x - playerPos.x, ghostPos.y - playerPos.y, ghostPos.z - playerPos.z)
      : 99;

    this.flickerLights.forEach((fl) => {
      const isOn = !roomLightsState || roomLightsState[fl.roomId] !== false;
      const sw = this.switchMeshes.get(fl.roomId);
      if (sw) {
        sw.userData.rocker.rotation.z = isOn ? 0.28 : -0.28;
        sw.userData.ledMat.color.setHex(isOn ? 0x4ade80 : 0xef4444);
        sw.userData.ledMat.emissive.setHex(isOn ? 0x22c55e : 0xdc2626);
      }
      if (!isOn) {
        fl.light.intensity = 0.22; // Dim enough to be spooky, still shows nearby objects
        if (fl.bulbMat) fl.bulbMat.emissiveIntensity = 0.18;
        return;
      }
      if (fl.haunted) {
        // Dying fluorescent tube: occasional rapid flutter bursts + subtle hum
        const burst = Math.sin(elapsed * 0.8 + fl.phase) > 0.72;
        const flutter = burst
          ? (Math.sin(elapsed * 48 + fl.phase * 3) * 0.35 + (Math.random() < 0.25 ? -0.4 : 0.08))
          : Math.sin(elapsed * 5.0 + fl.phase) * 0.06;
        fl.light.intensity = Math.max(0.28, fl.baseIntensity + flutter);
        if (fl.bulbMat) fl.bulbMat.emissiveIntensity = Math.max(0.22, 0.72 + flutter * 0.4);
      } else {
        fl.light.intensity = fl.baseIntensity;
        if (fl.bulbMat) fl.bulbMat.emissiveIntensity = 0.82;
      }
    });

    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.02;
    }
  }
}
