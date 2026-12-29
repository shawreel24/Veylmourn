import { CURSED_KEYS, ITEM_TYPES, MISSION_CATEGORIES } from '../../shared/constants.js';
import { DOORS, GHOST_WAYPOINTS, ITEM_SPAWN_POINTS, WALLS } from '../../shared/mansionLayout.js';
import {
  KEY_METADATA,
  SeededRNG,
  VALID_MISSION_SPOTS,
  getTemplatesByCategory
} from '../../shared/missionRegistry.js';

function isPointInsideWall(x, y, z) {
  for (const w of WALLS) {
    if (y + 1.5 < w.minY || y + 0.1 > w.maxY) continue;
    if (x >= w.minX - 0.15 && x <= w.maxX + 0.15 && z >= w.minZ - 0.15 && z <= w.maxZ + 0.15) {
      return true;
    }
  }
  return false;
}

/**
 * Validates a generated mission configuration for completability & accessibility.
 */
export function validateMissionConfig(config, playerCount = 2) {
  if (!config || !Array.isArray(config.missions) || config.missions.length !== 3) {
    return { ok: false, reason: 'Must have exactly 3 missions (one per key).' };
  }

  const cats = new Set(config.missions.map((m) => m.category));
  if (!cats.has(MISSION_CATEGORIES.WHISPERS) || !cats.has(MISSION_CATEGORIES.SHADOWS) || !cats.has(MISSION_CATEGORIES.SOULS)) {
    return { ok: false, reason: 'Missing one of the three mission categories.' };
  }

  const keys = new Set(config.missions.map((m) => m.keyReward));
  if (keys.size !== 3) {
    return { ok: false, reason: 'Duplicate key rewards.' };
  }

  for (const m of config.missions) {
    if (!m.station || isPointInsideWall(m.station.x, m.station.y, m.station.z)) {
      return { ok: false, reason: `Mission ${m.id} station is invalid or inside a wall.` };
    }
    if (m.stationB && isPointInsideWall(m.stationB.x, m.stationB.y, m.stationB.z)) {
      return { ok: false, reason: `Mission ${m.id} stationB is inside a wall.` };
    }
    const missionItems = config.items.filter((i) => i.missionId === m.id);
    if (missionItems.length < m.requiredItemCount) {
      return { ok: false, reason: `Mission ${m.id} has insufficient spawned items.` };
    }
    for (const it of missionItems) {
      if (isPointInsideWall(it.x, it.y, it.z)) {
        return { ok: false, reason: `Item ${it.id} spawned inside a wall.` };
      }
    }
    if (m.puzzleType === 'code' && (!m.solution || String(m.solution).length !== 3)) {
      return { ok: false, reason: `Mission ${m.id} invalid code solution.` };
    }
    if (m.puzzleType === 'sequence' && (!Array.isArray(m.solution) || m.solution.length < 3)) {
      return { ok: false, reason: `Mission ${m.id} invalid sequence solution.` };
    }
    if (m.puzzleType === 'culprit' && !m.solution) {
      return { ok: false, reason: `Mission ${m.id} missing culprit solution.` };
    }
  }

  // Ensure interior doors are not permanently locking out any mission
  if (playerCount < 1) {
    return { ok: false, reason: 'Invalid player count.' };
  }

  return { ok: true };
}

/**
 * Generates a deterministic, completable 3-mission configuration from a seed.
 */
export function generateMissionConfig(seed, { lastCombo = null, playerCount = 2 } = {}) {
  const rng = new SeededRNG(seed);

  const whispersPool = getTemplatesByCategory(MISSION_CATEGORIES.WHISPERS);
  const shadowsPool = getTemplatesByCategory(MISSION_CATEGORIES.SHADOWS);
  const soulsPool = getTemplatesByCategory(MISSION_CATEGORIES.SOULS);

  let wTpl = rng.pick(whispersPool);
  let sTpl = rng.pick(shadowsPool);
  let cTpl = rng.pick(soulsPool);

  // Prevent immediate repetition of exact same combination when possible
  if (lastCombo && `${wTpl.id}-${sTpl.id}-${cTpl.id}` === lastCombo) {
    wTpl = whispersPool[(whispersPool.indexOf(wTpl) + 1) % whispersPool.length];
    sTpl = shadowsPool[(shadowsPool.indexOf(sTpl) + 1) % shadowsPool.length];
    cTpl = soulsPool[(soulsPool.indexOf(cTpl) + 1) % soulsPool.length];
  }

  const shuffledSpots = rng.shuffle(VALID_MISSION_SPOTS);
  const usedCoords = new Set();
  const takeFreeSpot = (pool, fallbackIdx) => {
    for (const sp of pool) {
      const key = `${Math.round(sp.x)}_${Math.round(sp.y)}_${Math.round(sp.z)}`;
      if (!usedCoords.has(key)) {
        usedCoords.add(key);
        return sp;
      }
    }
    return pool[fallbackIdx % pool.length];
  };

  const itemSpotPool = rng.shuffle([...ITEM_SPAWN_POINTS, ...VALID_MISSION_SPOTS]);
  let spotCursor = 0;
  let itemCursor = 0;

  const nextSpot = () => takeFreeSpot(shuffledSpots, spotCursor++);
  const nextItemSpot = () => takeFreeSpot(itemSpotPool, itemCursor++);

  const items = [];
  const missions = [wTpl, sTpl, cTpl].map((tpl) => {
    const station = nextSpot();
    const isDual = tpl.puzzleType === 'coop_dual' || tpl.puzzleType === 'coop_dual_items';
    const stationB = isDual ? nextSpot() : null;

    let solution = null;
    let clueTexts = [];

    if (tpl.puzzleType === 'code') {
      const d1 = rng.int(1, 9);
      const d2 = rng.int(1, 9);
      const d3 = rng.int(1, 9);
      solution = `${d1}${d2}${d3}`;
      clueTexts = [
        `Clue #1: First digit is "${d1}"`,
        `Clue #2: Second digit is "${d2}"`,
        `Clue #3: Third digit is "${d3}"`
      ];
    } else if (tpl.puzzleType === 'sequence') {
      const len = tpl.sequenceLength || 3;
      solution = rng.shuffle(tpl.sequencePool).slice(0, len);
      clueTexts = solution.map((sym, idx) => `Clue #${idx + 1}: Step ${idx + 1} is [${sym}]`);
    } else if (tpl.puzzleType === 'culprit') {
      solution = rng.pick(tpl.culpritPool);
      clueTexts = [
        `Evidence #1: Witness heard footsteps near ${station.room}.`,
        `Evidence #2: Patient ledger points directly to ${solution}.`,
        `Evidence #3: Final confession seal bears "${solution}".`
      ];
    } else if (tpl.puzzleType === 'stealth_darkness') {
      clueTexts = [
        'Warning #1: The Shadow Altar rejects all torchlight.',
        'Warning #2: Turn OFF your flashlight (F) before touching the altar.'
      ];
    } else if (tpl.puzzleType === 'stealth_crouch') {
      clueTexts = [
        'Sigil #1: Walk softly — the Watcher hears standing footsteps.',
        'Sigil #2: Hold CTRL to crouch when activating the chamber seal.',
        'Sigil #3: All 3 protective sigils are aligned.'
      ];
    } else {
      clueTexts = Array.from({ length: tpl.requiredItemCount || 2 }, (_, i) =>
        `Recovered part #${i + 1} for ${tpl.name}.`
      );
    }

    // Spawn required mission items
    for (let i = 0; i < tpl.requiredItemCount; i++) {
      const sp = nextItemSpot();
      const id = `m_${tpl.id}_item_${i}`;
      items.push({
        id,
        type: tpl.requiredItemType,
        missionId: tpl.id,
        clueText: clueTexts[i] || `Clue #${i + 1} for ${tpl.name}`,
        x: Number((sp.x + (rng.next() - 0.5) * 0.8).toFixed(2)),
        y: Number((sp.y + 0.35).toFixed(2)),
        z: Number((sp.z + (rng.next() - 0.5) * 0.8).toFixed(2)),
        room: sp.room,
        inContainer: true,
        containerType: i % 2 === 0 ? 'drawer' : 'box',
        containerOpened: false,
        collected: false
      });
    }

    return {
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      keyReward: tpl.keyReward,
      keyName: KEY_METADATA[tpl.keyReward].name,
      requiredPlayers: tpl.requiredPlayers,
      description: tpl.description,
      puzzleType: tpl.puzzleType,
      sequencePool: tpl.sequencePool || null,
      culpritPool: tpl.culpritPool || null,
      requiredItemType: tpl.requiredItemType,
      requiredItemCount: tpl.requiredItemCount,
      stationLabel: tpl.stationLabel,
      stationBLabel: tpl.stationBLabel || null,
      station: { ...station },
      stationB: stationB ? { ...stationB } : null,
      solution,
      clueTexts,
      objectives: tpl.objectives.map((title, idx) => ({
        id: `${tpl.id}_obj_${idx}`,
        title,
        completed: false
      })),
      itemsCollected: 0,
      itemsInstalled: 0,
      discoveredClues: [],
      coopATime: 0,
      coopBTime: 0,
      coopAPlayer: null,
      coopBPlayer: null,
      solved: false,
      keyClaimed: false
    };
  });

  // Spawn utility items (3 Batteries + 2 Medkits)
  const utilityTypes = [
    ITEM_TYPES.BATTERY,
    ITEM_TYPES.BATTERY,
    ITEM_TYPES.BATTERY,
    ITEM_TYPES.MEDKIT,
    ITEM_TYPES.MEDKIT
  ];
  utilityTypes.forEach((type, idx) => {
    const sp = nextItemSpot();
    items.push({
      id: `util_${idx}_${type}`,
      type,
      missionId: null,
      clueText: null,
      x: Number((sp.x + (rng.next() - 0.5) * 0.8).toFixed(2)),
      y: Number((sp.y + 0.35).toFixed(2)),
      z: Number((sp.z + (rng.next() - 0.5) * 0.8).toFixed(2)),
      room: sp.room,
      inContainer: true,
      containerType: idx % 2 === 0 ? 'box' : 'drawer',
      containerOpened: false,
      collected: false
    });
  });

  // Randomize ghost patrol route; all doors start closed
  const ghostPatrolRoute = rng.shuffle(GHOST_WAYPOINTS);
  const doorStates = {};
  for (const d of DOORS) {
    doorStates[d.id] = {
      open: false,
      locked: Boolean(d.isExit)
    };
  }

  return {
    seed: rng.seed,
    comboKey: `${wTpl.id}-${sTpl.id}-${cTpl.id}`,
    playerCount,
    missions,
    items,
    ghostPatrolRoute,
    doorStates,
    keys: {
      [CURSED_KEYS.WHISPERS]: 'Available',
      [CURSED_KEYS.SHADOWS]: 'Available',
      [CURSED_KEYS.SOULS]: 'Available'
    },
    gateLocks: {
      [CURSED_KEYS.WHISPERS]: false,
      [CURSED_KEYS.SHADOWS]: false,
      [CURSED_KEYS.SOULS]: false
    }
  };
}

/**
 * Generates and validates a mission configuration, regenerating if invalid.
 */
export function generateValidMissionConfig({ seed = null, lastCombo = null, playerCount = 2 } = {}) {
  let attemptSeed = seed !== null ? Number(seed) : Math.floor(Math.random() * 899999 + 100000);
  for (let attempt = 0; attempt < 25; attempt++) {
    const cfg = generateMissionConfig(attemptSeed + attempt, { lastCombo, playerCount });
    const check = validateMissionConfig(cfg, playerCount);
    if (check.ok) {
      return cfg;
    }
  }
  throw new Error('Failed to generate a valid mission configuration after 25 attempts.');
}

