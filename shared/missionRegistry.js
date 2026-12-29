import { CURSED_KEYS, ITEM_TYPES, MISSION_CATEGORIES } from './constants.js';
import { FLOOR1_Y, FLOOR2_Y, FLOOR3_Y } from './mansionLayout.js';

/**
 * Deterministic Mulberry32 Seeded PRNG
 */
export class SeededRNG {
  constructor(seed) {
    this.seed = Number(seed) >>> 0;
    this.state = this.seed || 1;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}

/**
 * Predefined valid, accessible station coordinates across all 3 floors (15 rooms).
 * Guaranteed inside walkable room bounds and outside walls/locked areas.
 */
export const VALID_MISSION_SPOTS = [
  { id: 'spot_f1_rec', x: -11.5, y: FLOOR1_Y, z: 11.0, room: 'F1 Reception & Waiting', floor: 0 },
  { id: 'spot_f1_cafe', x: -11.0, y: FLOOR1_Y, z: 0.5, room: 'F1 Cafeteria', floor: 0 },
  { id: 'spot_f1_kit', x: -11.0, y: FLOOR1_Y, z: -4.2, room: 'F1 Kitchen & Pantry', floor: 0 },
  { id: 'spot_f1_sec', x: 11.0, y: FLOOR1_Y, z: 8.5, room: 'F1 Security & Lockers', floor: 0 },
  { id: 'spot_f1_boil', x: 11.5, y: FLOOR1_Y, z: -3.2, room: 'F1 Boiler Room', floor: 0 },
  { id: 'spot_f2_surg', x: -13.5, y: FLOOR2_Y, z: 12.0, room: 'F2 Operating Theater', floor: 1 },
  { id: 'spot_f2_ward', x: -11.0, y: FLOOR2_Y, z: 0.5, room: 'F2 Patient Ward', floor: 1 },
  { id: 'spot_f2_pharm', x: -11.5, y: FLOOR2_Y, z: -4.2, room: 'F2 Pharmacy & Lab', floor: 1 },
  { id: 'spot_f2_xray', x: 11.0, y: FLOOR2_Y, z: 12.0, room: 'F2 X-Ray & Radiology', floor: 1 },
  { id: 'spot_f2_doc', x: 11.0, y: FLOOR2_Y, z: -4.0, room: "F2 Doctor's Office", floor: 1 },
  { id: 'spot_f3_morgue', x: -11.0, y: FLOOR3_Y, z: 10.5, room: 'F3 Morgue & Autopsy', floor: 2 },
  { id: 'spot_f3_iso', x: -14.5, y: FLOOR3_Y, z: 2.0, room: 'F3 Padded Isolation', floor: 2 },
  { id: 'spot_f3_arch', x: -11.5, y: FLOOR3_Y, z: -3.5, room: 'F3 Records Archive', floor: 2 },
  { id: 'spot_f3_chap', x: 11.0, y: FLOOR3_Y, z: 12.5, room: 'F3 Asylum Chapel', floor: 2 },
  { id: 'spot_f3_dir', x: 10.5, y: FLOOR3_Y, z: -3.0, room: "F3 Director's Suite", floor: 2 }
];

export const KEY_METADATA = {
  [CURSED_KEYS.WHISPERS]: {
    id: CURSED_KEYS.WHISPERS,
    name: 'Key of Whispers',
    category: MISSION_CATEGORIES.WHISPERS,
    color: '#38bdf8'
  },
  [CURSED_KEYS.SHADOWS]: {
    id: CURSED_KEYS.SHADOWS,
    name: 'Key of Shadows',
    category: MISSION_CATEGORIES.SHADOWS,
    color: '#a855f7'
  },
  [CURSED_KEYS.SOULS]: {
    id: CURSED_KEYS.SOULS,
    name: 'Key of Souls',
    category: MISSION_CATEGORIES.SOULS,
    color: '#f59e0b'
  }
};

/**
 * 18 Data-Driven Mission Templates (6 Whispers + 6 Shadows + 6 Souls)
 */
export const MISSION_TEMPLATES = [
  // ==================== KEY OF WHISPERS (W1 - W6) ====================
  {
    id: 'W1',
    name: 'The Forgotten Diary',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Three torn diary pages reveal a hidden compartment code.',
    requiredItemType: ITEM_TYPES.DIARY_PAGE,
    requiredItemCount: 3,
    puzzleType: 'code',
    stationLabel: 'Concealed Compartment',
    objectives: [
      'Find 3 torn diary pages',
      'Read the page order clues',
      'Open the concealed compartment',
      'Claim the Key of Whispers'
    ]
  },
  {
    id: 'W2',
    name: 'The Silent Piano',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Find three musical clues and play the haunted melody.',
    requiredItemType: ITEM_TYPES.MUSIC_CLUE,
    requiredItemCount: 3,
    puzzleType: 'sequence',
    sequencePool: ['C', 'D', 'E', 'F', 'G', 'A'],
    stationLabel: 'Abandoned Piano',
    objectives: [
      'Find 3 musical sheet clues',
      'Discover the 3-note melody',
      'Play the melody on the piano',
      'Claim the Key of Whispers'
    ]
  },
  {
    id: 'W3',
    name: 'The Family Portraits',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Inspect family clues and order the four ancestral portraits.',
    requiredItemType: ITEM_TYPES.EVIDENCE,
    requiredItemCount: 3,
    puzzleType: 'sequence',
    sequencePool: ['FOUNDER', 'MATRIARCH', 'HEIR', 'DOCTOR'],
    sequenceLength: 4,
    stationLabel: 'Portrait Mechanism',
    objectives: [
      'Find 3 family lineage clues',
      'Determine the 4-portrait order',
      'Activate the portrait mechanism',
      'Claim the Key of Whispers'
    ]
  },
  {
    id: 'W4',
    name: 'The Broken Clock',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Three time logs reveal the exact hour the grandfather clock stopped.',
    requiredItemType: ITEM_TYPES.TIME_DOC,
    requiredItemCount: 3,
    puzzleType: 'code',
    stationLabel: 'Grandfather Clock',
    objectives: [
      'Find 3 time-clue documents',
      'Calculate the stopped clock time',
      'Set the grandfather clock hands',
      'Claim the Key of Whispers'
    ]
  },
  {
    id: 'W5',
    name: 'The Library Cipher',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Decode symbols from three ancient books to unlock the cipher cabinet.',
    requiredItemType: ITEM_TYPES.ANCIENT_BOOK,
    requiredItemCount: 3,
    puzzleType: 'code',
    stationLabel: 'Locked Cipher Cabinet',
    objectives: [
      'Find 3 marked ancient books',
      'Decode the 3-digit cipher',
      'Unlock the cipher cabinet',
      'Claim the Key of Whispers'
    ]
  },
  {
    id: 'W6',
    name: 'The Voices in the Walls',
    category: MISSION_CATEGORIES.WHISPERS,
    keyReward: CURSED_KEYS.WHISPERS,
    requiredPlayers: 1,
    description: 'Gather three whispering relics to reveal the secret wall.',
    requiredItemType: ITEM_TYPES.WHISPER_OBJECT,
    requiredItemCount: 3,
    puzzleType: 'sequence',
    sequencePool: ['NORTH', 'EAST', 'SOUTH', 'WEST'],
    stationLabel: 'Whispering Wall',
    objectives: [
      'Locate 3 whispering objects',
      'Arrange the message fragments',
      'Reveal the secret wall',
      'Claim the Key of Whispers'
    ]
  },

  // ==================== KEY OF SHADOWS (S1 - S6) ====================
  {
    id: 'S1',
    name: 'The Dark Generator',
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Restore power using three fuses to open the sealed storage vault.',
    requiredItemType: ITEM_TYPES.FUSE,
    requiredItemCount: 3,
    puzzleType: 'install_items',
    stationLabel: 'Backup Generator',
    objectives: [
      'Find 3 electrical fuses',
      'Locate the generator',
      'Install all 3 fuses & activate',
      'Claim the Key of Shadows'
    ]
  },
  {
    id: 'S2',
    name: 'The Mirror Passage',
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Repair the cursed mirror with three shards to reveal the hidden seal.',
    requiredItemType: ITEM_TYPES.MIRROR_FRAGMENT,
    requiredItemCount: 3,
    puzzleType: 'install_items',
    stationLabel: 'Cursed Mirror',
    objectives: [
      'Find 3 mirror fragments',
      'Repair the cursed mirror',
      'Reveal the hidden doorway seal',
      'Claim the Key of Shadows'
    ]
  },
  {
    id: 'S3',
    name: 'The Lightless Hallway',
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Approach the shadow altar with your flashlight OFF to break its curse.',
    requiredItemType: ITEM_TYPES.EVIDENCE,
    requiredItemCount: 2,
    puzzleType: 'stealth_darkness',
    stationLabel: 'Shadow Altar',
    objectives: [
      'Find 2 curse warning notes',
      'Turn OFF your flashlight (F)',
      'Interact with the Shadow Altar in darkness',
      'Claim the Key of Shadows'
    ]
  },
  {
    id: 'S4',
    name: 'The Hidden Basement',
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Repair the secret mechanism using three missing mechanical parts.',
    requiredItemType: ITEM_TYPES.MECH_PART,
    requiredItemCount: 3,
    puzzleType: 'install_items',
    stationLabel: 'Hidden Hatch Mechanism',
    objectives: [
      'Find 3 mechanical parts',
      'Repair the hatch mechanism',
      'Open the hidden chamber',
      'Claim the Key of Shadows'
    ]
  },
  {
    id: 'S5',
    name: 'The Candle Ritual',
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Gather cursed candles and light them in the required color order.',
    requiredItemType: ITEM_TYPES.RITUAL_CANDLE,
    requiredItemCount: 4,
    puzzleType: 'sequence',
    sequencePool: ['CRIMSON', 'BONE', 'ASH', 'OBSIDIAN'],
    stationLabel: 'Candle Ritual Platform',
    objectives: [
      'Locate 4 ritual candles',
      'Place candles on the platform',
      'Light candles in the discovered order',
      'Claim the Key of Shadows'
    ]
  },
  {
    id: 'S6',
    name: "The Watcher's Path",
    category: MISSION_CATEGORIES.SHADOWS,
    keyReward: CURSED_KEYS.SHADOWS,
    requiredPlayers: 1,
    description: 'Activate three protective sigils while crouching silently.',
    requiredItemType: ITEM_TYPES.WHISPER_OBJECT,
    requiredItemCount: 3,
    puzzleType: 'stealth_crouch',
    stationLabel: 'Protected Chamber Seal',
    objectives: [
      'Activate 3 protective symbols',
      'Crouch (CTRL) at the chamber seal',
      'Avoid the entity & unlock chamber',
      'Claim the Key of Shadows'
    ]
  },

  // ==================== KEY OF SOULS (C1 - C6) ====================
  {
    id: 'C1',
    name: 'The Twin Levers',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Two distant levers must be pulled within 4 seconds of each other.',
    requiredItemType: null,
    requiredItemCount: 0,
    puzzleType: 'coop_dual',
    stationLabel: 'Twin Lever A',
    stationBLabel: 'Twin Lever B',
    objectives: [
      'Locate Twin Lever A and Twin Lever B',
      'Coordinate two players at both levers',
      'Pull both levers simultaneously',
      'Claim the Key of Souls'
    ]
  },
  {
    id: 'C2',
    name: 'The Spirit Seance',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Bring three ritual objects and channel both seance points together.',
    requiredItemType: ITEM_TYPES.RITUAL_OBJECT,
    requiredItemCount: 3,
    puzzleType: 'coop_dual_items',
    stationLabel: 'Seance Point A',
    stationBLabel: 'Seance Point B',
    objectives: [
      'Find 3 ritual objects',
      'Have two players channel Seance Points A & B',
      'Complete the seance',
      'Claim the Key of Souls'
    ]
  },
  {
    id: 'C3',
    name: 'The Cursed Statues',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Align the statue orientations and step on twin pressure plates.',
    requiredItemType: ITEM_TYPES.EVIDENCE,
    requiredItemCount: 2,
    puzzleType: 'coop_dual_items',
    stationLabel: 'Pressure Plate A',
    stationBLabel: 'Pressure Plate B',
    objectives: [
      'Find 2 statue orientation clues',
      'Activate Pressure Plates A & B together',
      'Unlock the cursed vault',
      'Claim the Key of Souls'
    ]
  },
  {
    id: 'C4',
    name: 'The Soul Transfer',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Insert three energy crystals and synchronize both control consoles.',
    requiredItemType: ITEM_TYPES.CRYSTAL,
    requiredItemCount: 3,
    puzzleType: 'coop_dual_items',
    stationLabel: 'Transfer Console A',
    stationBLabel: 'Transfer Console B',
    objectives: [
      'Find 3 energy crystals',
      'Synchronize Transfer Consoles A & B',
      'Release the Key of Souls'
    ]
  },
  {
    id: 'C5',
    name: 'The Bell of the Dead',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Repair the ancient bell with three parts and pull both bell ropes.',
    requiredItemType: ITEM_TYPES.BELL_PART,
    requiredItemCount: 3,
    puzzleType: 'coop_dual_items',
    stationLabel: 'Bell Rope A',
    stationBLabel: 'Bell Rope B',
    objectives: [
      'Find 3 bell components',
      'Pull Bell Ropes A & B together',
      'Ring the Bell of the Dead',
      'Claim the Key of Souls'
    ]
  },
  {
    id: 'C6',
    name: 'The Final Confession',
    category: MISSION_CATEGORIES.SOULS,
    keyReward: CURSED_KEYS.SOULS,
    requiredPlayers: 2,
    description: 'Gather three pieces of evidence and name the spirit responsible.',
    requiredItemType: ITEM_TYPES.EVIDENCE,
    requiredItemCount: 3,
    puzzleType: 'culprit',
    culpritPool: ['DR. VEYLMOURN', 'NURSE CLARA', 'DIRECTOR ASH', 'WARDEN KANE'],
    stationLabel: 'Spirit Confession Chamber',
    objectives: [
      'Find 3 pieces of haunting evidence',
      'Identify the spirit responsible',
      'Submit confession at the Spirit Chamber',
      'Claim the Key of Souls'
    ]
  }
];

export function getTemplatesByCategory(category) {
  return MISSION_TEMPLATES.filter((t) => t.category === category);
}

