export const GAME_CONFIG = {
  GAME_TITLE: 'VEYLMOURN',
  SUBTITLE: 'A mansion hiding a dark supernatural secret',
  MIN_PLAYERS: 1,
  MAX_PLAYERS: 4,
  MATCH_DURATION_SECONDS: 20 * 60, // 20 minutes
  ROOM_CODE_LENGTH: 6,
  PLAYER_MAX_HEALTH: 100,
  PLAYER_MAX_STAMINA: 100,
  FLASHLIGHT_MAX_BATTERY: 100,
  REVIVE_DURATION_MS: 4000,
  REVIVE_DISTANCE: 2.6,
  INTERACT_DISTANCE: 3.0,
  GHOST_ATTACK_DAMAGE: 34,
  GHOST_ATTACK_COOLDOWN_MS: 2200,
  GHOST_ATTACK_RANGE: 2.1,
  PLAYER_RADIUS: 0.42,
  PLAYER_HEIGHT: 1.75,
  PLAYER_CROUCH_HEIGHT: 1.05,
  WALK_SPEED: 4.5,
  SPRINT_SPEED: 7.4,
  CROUCH_SPEED: 2.5,
  JUMP_VELOCITY: 5.5,
  GRAVITY: 16.0,
  TICK_RATE_MS: 50 // 20 Hz server tick
};

export const GHOST_STATES = {
  PATROL: 'PATROL',
  INVESTIGATE: 'INVESTIGATE',
  CHASE: 'CHASE',
  SEARCH: 'SEARCH',
  RETURN: 'RETURN'
};

export const PUZZLE_IDS = {
  GENERATOR: 'generator',
  LIBRARY_CODE: 'library_code',
  SYMBOL_MATCHING: 'symbol_matching',
  BASEMENT_VALVES: 'basement_valves',
  FINAL_ESCAPE: 'final_escape'
};

export const CURSED_KEYS = {
  WHISPERS: 'key_whispers',
  SHADOWS: 'key_shadows',
  SOULS: 'key_souls'
};

export const MISSION_CATEGORIES = {
  WHISPERS: 'whispers',
  SHADOWS: 'shadows',
  SOULS: 'souls'
};

export const ITEM_TYPES = {
  FUSE: 'fuse',
  ESCAPE_KEY: 'escape_key',
  BATTERY: 'battery',
  MEDKIT: 'medkit',
  DIARY_PAGE: 'diary_page',
  MUSIC_CLUE: 'music_clue',
  TIME_DOC: 'time_doc',
  ANCIENT_BOOK: 'ancient_book',
  WHISPER_OBJECT: 'whisper_object',
  MIRROR_FRAGMENT: 'mirror_fragment',
  MECH_PART: 'mech_part',
  RITUAL_CANDLE: 'ritual_candle',
  RITUAL_OBJECT: 'ritual_object',
  CRYSTAL: 'crystal',
  BELL_PART: 'bell_part',
  EVIDENCE: 'evidence'
};

export const SYMBOLS = ['CRESCENT', 'EYE', 'SKULL', 'SERPENT', 'CROWN', 'HOURGLASS'];

export const COSMETICS = {
  flashlights: [
    { id: 'classic', name: 'Classic Brass', price: 0, color: '#ffe8b3', unlockedDefault: true },
    { id: 'crimson', name: 'Crimson Lantern', price: 250, color: '#ff7b7b', unlockedDefault: false },
    { id: 'spectral', name: 'Spectral Cyan', price: 400, color: '#7bf0ff', unlockedDefault: false },
    { id: 'obsidian', name: 'Obsidian Gold', price: 600, color: '#ffd166', unlockedDefault: false }
  ],
  outfits: [
    { id: 'investigator', name: 'Investigator Coat', price: 0, color: '#4a5568', unlockedDefault: true },
    { id: 'occultist', name: 'Occultist Cloak', price: 300, color: '#5b2333', unlockedDefault: false },
    { id: 'warden', name: 'Night Warden', price: 450, color: '#1f2937', unlockedDefault: false },
    { id: 'archivist', name: 'Archivist Tweed', price: 350, color: '#5c4d3c', unlockedDefault: false }
  ],
  emotes: [
    { id: 'wave', name: 'Signal Wave', price: 0, unlockedDefault: true },
    { id: 'point', name: 'Point Ahead', price: 150, unlockedDefault: false },
    { id: 'shiver', name: 'Terrified Shiver', price: 200, unlockedDefault: false }
  ],
  decorations: [
    { id: 'candle', name: 'Lobby Candelabra', price: 0, unlockedDefault: true },
    { id: 'gramophone', name: 'Antique Gramophone', price: 350, unlockedDefault: false }
  ]
};

export const MAPS = [
  { id: 'mansion', name: 'Veylmourn Asylum', status: 'free', description: 'A 3-floor abandoned hospital & Victorian wing with working elevator.' },
  { id: 'hospital', name: 'St. Jude Asylum', status: 'dlc', price: '$4.99', description: 'Quarantined psychiatric wing. Coming in DLC Pack 1.' },
  { id: 'school', name: 'Blackwood Academy', status: 'dlc', price: '$4.99', description: 'Burned-out boarding school. Coming in DLC Pack 2.' },
  { id: 'lab', name: 'Sub-Level 9 Lab', status: 'dlc', price: '$4.99', description: 'Flooded underground research facility. Coming in DLC Pack 3.' }
];

export const AVATAR_OPTIONS = {
  skinTones: [
    { id: 'fair', name: 'Fair', color: '#f3cfb6' },
    { id: 'warm', name: 'Warm Tan', color: '#d8a47f' },
    { id: 'olive', name: 'Olive', color: '#b57c56' },
    { id: 'deep', name: 'Deep Brown', color: '#6f432a' }
  ],
  hairStyles: [
    { id: 'short', name: 'Short Crop' },
    { id: 'spiky', name: 'Spiky' },
    { id: 'long', name: 'Long' },
    { id: 'ponytail', name: 'Ponytail' },
    { id: 'bald', name: 'Bald' }
  ],
  hairColors: [
    { id: 'black', name: 'Jet Black', color: '#1b1b1f' },
    { id: 'brown', name: 'Chestnut', color: '#4a2e1b' },
    { id: 'blonde', name: 'Blonde', color: '#d4a853' },
    { id: 'red', name: 'Auburn', color: '#8c2d19' },
    { id: 'silver', name: 'Silver', color: '#cbd5e1' }
  ],
  outfits: [
    { id: 'investigator', name: 'Investigator Coat', color: '#3b4252' },
    { id: 'scrubs', name: 'Hospital Scrubs', color: '#0f766e' },
    { id: 'security', name: 'Security Uniform', color: '#1e3a5f' },
    { id: 'hoodie', name: 'Survivor Hoodie', color: '#7f1d1d' },
    { id: 'doctor', name: 'Doctor Lab Coat', color: '#e2e8f0' }
  ],
  pantsColors: [
    { id: 'charcoal', name: 'Charcoal', color: '#1f2937' },
    { id: 'denim', name: 'Denim Blue', color: '#274060' },
    { id: 'khaki', name: 'Khaki', color: '#786851' },
    { id: 'scrub', name: 'Teal Scrubs', color: '#115e59' }
  ],
  accessories: [
    { id: 'none', name: 'None' },
    { id: 'glasses', name: 'Glasses' },
    { id: 'beanie', name: 'Beanie' },
    { id: 'mask', name: 'Medical Mask' }
  ]
};

export const DEFAULT_AVATAR = {
  skin: 'warm',
  hairStyle: 'short',
  hairColor: 'black',
  outfit: 'investigator',
  pants: 'charcoal',
  accessory: 'none'
};
