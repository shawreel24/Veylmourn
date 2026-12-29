import { ITEM_TYPES, PUZZLE_IDS, SYMBOLS } from '../../shared/constants.js';
import { ITEM_SPAWN_POINTS, PUZZLE_STATIONS } from '../../shared/mansionLayout.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class PuzzleManager {
  constructor() {
    this.reset();
  }

  reset() {
    // Randomize Library 3-digit code
    const d1 = Math.floor(Math.random() * 9) + 1;
    const d2 = Math.floor(Math.random() * 9) + 1;
    const d3 = Math.floor(Math.random() * 9) + 1;
    this.libraryCode = `${d1}${d2}${d3}`;

    // Randomize 3 symbols in order
    this.symbolSequence = shuffle(SYMBOLS).slice(0, 3);

    this.puzzles = {
      [PUZZLE_IDS.GENERATOR]: {
        solved: false,
        fusesInserted: 0,
        fusesRequired: 3
      },
      [PUZZLE_IDS.LIBRARY_CODE]: {
        solved: false,
        discoveredDigits: [false, false, false]
      },
      [PUZZLE_IDS.SYMBOL_MATCHING]: {
        solved: false,
        discoveredClues: [false, false, false]
      },
      [PUZZLE_IDS.BASEMENT_VALVES]: {
        solved: false,
        valveATime: 0,
        valveBTime: 0,
        valveAPlayer: null,
        valveBPlayer: null
      },
      [PUZZLE_IDS.FINAL_ESCAPE]: {
        solved: false,
        keysUsed: 0,
        keysRequired: 3
      }
    };

    // Spawn world items (3 fuses, 3 batteries, 2 medkits)
    const spots = shuffle(ITEM_SPAWN_POINTS);
    this.items = new Map();
    const spawnList = [
      ITEM_TYPES.FUSE,
      ITEM_TYPES.FUSE,
      ITEM_TYPES.FUSE,
      ITEM_TYPES.BATTERY,
      ITEM_TYPES.BATTERY,
      ITEM_TYPES.BATTERY,
      ITEM_TYPES.MEDKIT,
      ITEM_TYPES.MEDKIT
    ];

    spawnList.forEach((type, idx) => {
      const sp = spots[idx % spots.length];
      const id = `item_${idx}_${type}`;
      this.items.set(id, {
        id,
        type,
        x: sp.x + (Math.random() - 0.5) * 0.8,
        y: sp.y + 0.35,
        z: sp.z + (Math.random() - 0.5) * 0.8,
        room: sp.room,
        collected: false
      });
    });
  }

  getPublicState() {
    return {
      puzzles: {
        generator: { ...this.puzzles[PUZZLE_IDS.GENERATOR] },
        library_code: { ...this.puzzles[PUZZLE_IDS.LIBRARY_CODE] },
        symbol_matching: { ...this.puzzles[PUZZLE_IDS.SYMBOL_MATCHING] },
        basement_valves: {
          solved: this.puzzles[PUZZLE_IDS.BASEMENT_VALVES].solved,
          valveAActive: Date.now() - this.puzzles[PUZZLE_IDS.BASEMENT_VALVES].valveATime < 3500,
          valveBActive: Date.now() - this.puzzles[PUZZLE_IDS.BASEMENT_VALVES].valveBTime < 3500
        },
        final_escape: { ...this.puzzles[PUZZLE_IDS.FINAL_ESCAPE] }
      },
      items: Array.from(this.items.values()).filter((i) => !i.collected)
    };
  }

  collectItem(itemId, player) {
    const item = this.items.get(itemId);
    if (!item || item.collected) return { ok: false, reason: 'Item unavailable' };

    const dist = Math.hypot(player.x - item.x, player.y - item.y, player.z - item.z);
    if (dist > 3.6) return { ok: false, reason: 'Too far away' };

    item.collected = true;
    return { ok: true, item };
  }

  dropItem(type, x, y, z) {
    const id = `item_drop_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const item = { id, type, x, y: y + 0.35, z, room: 'Dropped', collected: false };
    this.items.set(id, item);
    return item;
  }

  interactGenerator(player, teamInventory) {
    const gen = this.puzzles[PUZZLE_IDS.GENERATOR];
    if (gen.solved) return { ok: false, message: 'Generator is already running.' };

    const st = PUZZLE_STATIONS.generator;
    if (Math.hypot(player.x - st.x, player.y - st.y, player.z - st.z) > 3.8) {
      return { ok: false, message: 'Move closer to the generator.' };
    }

    const fuseIdx = player.inventory.indexOf(ITEM_TYPES.FUSE);
    if (fuseIdx === -1) {
      return { ok: false, message: `Need a Fuse (${gen.fusesInserted}/${gen.fusesRequired} installed).` };
    }

    player.inventory.splice(fuseIdx, 1);
    gen.fusesInserted += 1;
    if (gen.fusesInserted >= gen.fusesRequired) {
      gen.solved = true;
      teamInventory.keys += 1;
      return {
        ok: true,
        solved: true,
        message: 'Boiler Generator powered! Acquired Escape Key #1.'
      };
    }
    return {
      ok: true,
      solved: false,
      message: `Fuse installed (${gen.fusesInserted}/${gen.fusesRequired}).`
    };
  }

  inspectBook(bookId, player) {
    const idx = PUZZLE_STATIONS.libraryBooks.findIndex((b) => b.id === bookId);
    if (idx === -1) return { ok: false, message: 'Unknown book.' };
    const book = PUZZLE_STATIONS.libraryBooks[idx];
    if (Math.hypot(player.x - book.x, player.y - book.y, player.z - book.z) > 3.8) {
      return { ok: false, message: 'Move closer to the bookshelf.' };
    }

    this.puzzles[PUZZLE_IDS.LIBRARY_CODE].discoveredDigits[idx] = true;
    const digit = this.libraryCode[idx];
    return {
      ok: true,
      digitIndex: idx + 1,
      digit,
      message: `${book.label} — Marked Page shows Digit #${idx + 1}: "${digit}"`
    };
  }

  submitLibraryCode(code, player, teamInventory) {
    const lib = this.puzzles[PUZZLE_IDS.LIBRARY_CODE];
    if (lib.solved) return { ok: false, message: 'Compartment already unlocked.' };
    const st = PUZZLE_STATIONS.libraryKeypad;
    if (Math.hypot(player.x - st.x, player.y - st.y, player.z - st.z) > 3.8) {
      return { ok: false, message: 'Move closer to the Library Keypad.' };
    }

    const clean = String(code || '').trim();
    if (clean === this.libraryCode) {
      lib.solved = true;
      teamInventory.keys += 1;
      return {
        ok: true,
        solved: true,
        message: "Doctor's Office Safe unlocked! Acquired Escape Key #2."
      };
    }
    return { ok: false, solved: false, message: 'Incorrect code. Check Surgery, Patient Ward, and X-Ray charts.' };
  }

  inspectSymbolClue(clueId, player) {
    const idx = PUZZLE_STATIONS.symbolClues.findIndex((c) => c.id === clueId);
    if (idx === -1) return { ok: false, message: 'Unknown symbol carving.' };
    const clue = PUZZLE_STATIONS.symbolClues[idx];
    if (Math.hypot(player.x - clue.x, player.y - clue.y, player.z - clue.z) > 3.8) {
      return { ok: false, message: 'Move closer to the wall carving.' };
    }

    this.puzzles[PUZZLE_IDS.SYMBOL_MATCHING].discoveredClues[idx] = true;
    const symbol = this.symbolSequence[idx];
    return {
      ok: true,
      order: idx + 1,
      symbol,
      message: `Carving in ${clue.room}: Symbol #${idx + 1} is [${symbol}]`
    };
  }

  submitSymbolSequence(sequence, player, teamInventory) {
    const sym = this.puzzles[PUZZLE_IDS.SYMBOL_MATCHING];
    if (sym.solved) return { ok: false, message: 'Attic Altar already unlocked.' };
    const st = PUZZLE_STATIONS.symbolAltar;
    if (Math.hypot(player.x - st.x, player.y - st.y, player.z - st.z) > 3.8) {
      return { ok: false, message: 'Move closer to the Attic Ritual Altar.' };
    }

    if (!Array.isArray(sequence) || sequence.length !== 3) {
      return { ok: false, message: 'Select 3 symbols in order.' };
    }

    const matches = sequence.every((s, i) => s === this.symbolSequence[i]);
    if (matches) {
      sym.solved = true;
      teamInventory.keys += 1;
      return {
        ok: true,
        solved: true,
        message: 'The Chapel Altar opens! Acquired Escape Key #3.'
      };
    }
    return {
      ok: false,
      solved: false,
      message: 'Wrong symbol order! Find carvings in Floor 3 Morgue, Isolation, and Archive.'
    };
  }

  activateValve(which, player, teamInventory) {
    const bv = this.puzzles[PUZZLE_IDS.BASEMENT_VALVES];
    if (bv.solved) return { ok: false, message: 'Basement pressure vault is already open.' };

    const st = which === 'A' ? PUZZLE_STATIONS.valveA : PUZZLE_STATIONS.valveB;
    if (Math.hypot(player.x - st.x, player.y - st.y, player.z - st.z) > 3.8) {
      return { ok: false, message: `Move closer to Valve ${which}.` };
    }

    const now = Date.now();
    if (which === 'A') {
      bv.valveATime = now;
      bv.valveAPlayer = player.id;
    } else {
      bv.valveBTime = now;
      bv.valveBPlayer = player.id;
    }

    const bothActive =
      now - bv.valveATime < 3500 &&
      now - bv.valveBTime < 3500 &&
      bv.valveAPlayer &&
      bv.valveBPlayer &&
      bv.valveAPlayer !== bv.valveBPlayer;

    if (bothActive) {
      bv.solved = true;
      teamInventory.keys += 1;
      return {
        ok: true,
        solved: true,
        message: 'Both valves turned together! Vault opened — Acquired Escape Key #3.'
      };
    }

    return {
      ok: true,
      solved: false,
      message: `Valve ${which} turned! Another player must turn Valve ${which === 'A' ? 'B (Storage Room)' : 'A (Basement)'} within 3.5 seconds!`
    };
  }

  getHint() {
    if (!this.puzzles[PUZZLE_IDS.GENERATOR].solved) {
      return 'Hint (Key #1): Find 3 Fuses around the hospital and install them in the F1 Boiler Generator.';
    }
    if (!this.puzzles[PUZZLE_IDS.LIBRARY_CODE].solved) {
      return "Hint (Key #2): Inspect medical charts in F2 Surgery, Ward, and X-Ray, then unlock F2 Doctor's Office Safe.";
    }
    if (!this.puzzles[PUZZLE_IDS.SYMBOL_MATCHING].solved) {
      return 'Hint (Key #3): Find 3 symbol carvings in F3 Morgue, Isolation, and Archive, then invoke them at F3 Chapel Altar.';
    }
    return 'Hint: All 3 Keys found! Unlock the chained Hospital Main Gate on Floor 1!';
  }
}
