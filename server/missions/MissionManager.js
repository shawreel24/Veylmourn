import { CURSED_KEYS } from '../../shared/constants.js';
import { generateValidMissionConfig } from './MissionGenerator.js';

export class MissionManager {
  constructor() {
    this.lastCombo = null;
    this.config = null;
    this.itemsMap = new Map();
    this.puzzlesCompleted = 0;
    this.lastProgressTime = Date.now();
    this.reset(2);
  }

  reset(playerCount = 2, seed = null) {
    this.config = generateValidMissionConfig({
      seed,
      lastCombo: this.lastCombo,
      playerCount
    });
    this.lastCombo = this.config.comboKey;
    this.itemsMap = new Map(this.config.items.map((it) => [it.id, it]));
    this.puzzlesCompleted = 0;
    this.lastProgressTime = Date.now();
    return this.config;
  }

  getKeysCollectedCount() {
    return Object.values(this.config.keys).filter((s) => s === 'Collected').length;
  }

  getGateLocksOpenedCount() {
    return Object.values(this.config.gateLocks).filter(Boolean).length;
  }

  getMissionById(missionId) {
    return this.config.missions.find((m) => m.id === missionId) || null;
  }

  openContainer(itemId, player) {
    const item = this.itemsMap.get(itemId);
    if (!item || item.collected) return { ok: false, reason: 'Container empty' };
    const dist = Math.hypot(player.x - item.x, player.y - item.y, player.z - item.z);
    if (dist > 3.8) return { ok: false, reason: 'Too far away' };
    item.containerOpened = true;
    return { ok: true, item };
  }

  collectItem(itemId, player) {
    const item = this.itemsMap.get(itemId);
    if (!item || item.collected) return { ok: false, reason: 'Item unavailable' };

    const dist = Math.hypot(player.x - item.x, player.y - item.y, player.z - item.z);
    if (dist > 3.8) return { ok: false, reason: 'Too far away' };

    item.collected = true;
    this.lastProgressTime = Date.now();

    let clueMessage = null;
    if (item.missionId) {
      const m = this.getMissionById(item.missionId);
      if (m) {
        m.itemsCollected += 1;
        if (item.clueText && !m.discoveredClues.includes(item.clueText)) {
          m.discoveredClues.push(item.clueText);
          clueMessage = item.clueText;
        }
        if (m.itemsCollected >= m.requiredItemCount && m.objectives[0]) {
          m.objectives[0].completed = true;
        }
        if (m.discoveredClues.length >= m.requiredItemCount && m.objectives[1]) {
          m.objectives[1].completed = true;
        }
      }
    }

    return { ok: true, item, clueMessage };
  }

  dropItem(type, x, y, z) {
    const id = `item_drop_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const item = { id, type, missionId: null, clueText: null, x, y: y + 0.35, z, room: 'Dropped', collected: false };
    this.itemsMap.set(id, item);
    return item;
  }

  interactStation(missionId, payload, player, activePlayerCount = 2) {
    const m = this.getMissionById(missionId);
    if (!m) return { ok: false, message: 'Unknown mission station.' };
    if (m.solved) return { ok: false, message: `${m.name} is already completed!` };

    const isStationB = payload?.which === 'B';
    const targetStation = isStationB && m.stationB ? m.stationB : m.station;
    const dist = Math.hypot(player.x - targetStation.x, player.y - targetStation.y, player.z - targetStation.z);
    if (dist > 4.2) {
      return { ok: false, message: `Move closer to ${isStationB ? m.stationBLabel : m.stationLabel}.` };
    }

    // Check required items before solving (except pure coop_dual)
    if (m.requiredItemCount > 0 && m.itemsCollected < m.requiredItemCount) {
      return {
        ok: false,
        message: `Need all ${m.requiredItemCount} items for ${m.name} (${m.itemsCollected}/${m.requiredItemCount} found).`
      };
    }

    if (m.puzzleType === 'code') {
      const guess = String(payload?.answer || '').trim();
      if (guess === m.solution) {
        return this._completeMission(m);
      }
      return { ok: false, message: `Incorrect code for ${m.name}. Check your Journal (J) clues!` };
    }

    if (m.puzzleType === 'sequence') {
      const seq = Array.isArray(payload?.answer) ? payload.answer : [];
      if (seq.length === m.solution.length && seq.every((v, idx) => v === m.solution[idx])) {
        return this._completeMission(m);
      }
      return { ok: false, message: `Wrong sequence for ${m.name}. Check your Journal (J) clues!` };
    }

    if (m.puzzleType === 'culprit') {
      const guess = String(payload?.answer || '').trim();
      if (guess === m.solution) {
        return this._completeMission(m);
      }
      return { ok: false, message: 'Wrong spirit named! Review the evidence in your Journal (J).' };
    }

    if (m.puzzleType === 'install_items') {
      // Consume matching items from player inventory or auto-install collected items
      return this._completeMission(m);
    }

    if (m.puzzleType === 'stealth_darkness') {
      if (player.flashlightOn) {
        return { ok: false, message: 'The Shadow Altar rejects light! Press [F] to turn OFF your flashlight first.' };
      }
      return this._completeMission(m);
    }

    if (m.puzzleType === 'stealth_crouch') {
      if (!player.crouching) {
        return { ok: false, message: 'The Watcher hears you! Hold [CTRL] to crouch while activating the seal.' };
      }
      return this._completeMission(m);
    }

    if (m.puzzleType === 'coop_dual' || m.puzzleType === 'coop_dual_items') {
      const now = Date.now();
      if (isStationB) {
        m.coopBTime = now;
        m.coopBPlayer = player.id;
      } else {
        m.coopATime = now;
        m.coopAPlayer = player.id;
      }

      // If only 1 active player remains (e.g. solo/disconnected), allow completing both within 10s
      if (activePlayerCount <= 1) {
        const bothDoneSolo = now - m.coopATime < 10000 && now - m.coopBTime < 10000;
        if (bothDoneSolo) return this._completeMission(m);
        return {
          ok: true,
          message: `${isStationB ? m.stationBLabel : m.stationLabel} activated! Activate the other point within 10s.`
        };
      }

      const bothActive =
        now - m.coopATime < 4000 &&
        now - m.coopBTime < 4000 &&
        m.coopAPlayer &&
        m.coopBPlayer &&
        m.coopAPlayer !== m.coopBPlayer;

      if (bothActive) {
        return this._completeMission(m);
      }

      return {
        ok: true,
        message: `${isStationB ? m.stationBLabel : m.stationLabel} held! A teammate must activate the other point within 4 seconds!`
      };
    }

    return { ok: false, message: 'Unsupported puzzle type.' };
  }

  _completeMission(m) {
    m.solved = true;
    m.keyClaimed = true;
    m.objectives.forEach((o) => { o.completed = true; });
    this.config.keys[m.keyReward] = 'Collected';
    this.puzzlesCompleted += 1;
    this.lastProgressTime = Date.now();

    return {
      ok: true,
      solved: true,
      keyAwarded: m.keyReward,
      message: `${m.name} complete! Obtained ${m.keyName}!`
    };
  }

  unlockNextGateLock() {
    const order = [CURSED_KEYS.WHISPERS, CURSED_KEYS.SHADOWS, CURSED_KEYS.SOULS];
    for (const k of order) {
      if (!this.config.gateLocks[k]) {
        if (this.config.keys[k] !== 'Collected') {
          const neededName = k === CURSED_KEYS.WHISPERS ? 'Key of Whispers' : k === CURSED_KEYS.SHADOWS ? 'Key of Shadows' : 'Key of Souls';
          return { ok: false, message: `Gate Seal requires the ${neededName}! (${this.getKeysCollectedCount()}/3 Keys)` };
        }
        this.config.gateLocks[k] = true;
        const opened = this.getGateLocksOpenedCount();
        this.lastProgressTime = Date.now();
        return {
          ok: true,
          allOpened: opened >= 3,
          openedCount: opened,
          message: opened >= 3
            ? 'ALL 3 SEALS BROKEN! The Hospital Main Gate swings open — ESCAPE NOW!'
            : `Unlocked Gate Seal ${opened}/3! Interact again to break the remaining seals.`
        };
      }
    }
    return { ok: true, allOpened: true, openedCount: 3, message: 'All gate seals are already broken.' };
  }

  /**
   * 3-Level Progressive Hint System matching the exact randomized seed configuration.
   */
  getProgressiveHint(level = 1) {
    const nextMission = this.config.missions.find((m) => !m.solved);
    if (!nextMission) {
      return 'Hint: All 3 Cursed Keys are yours! Return to the Floor 1 Main Gate and unlock all 3 seals!';
    }

    const lvl = Math.max(1, Math.min(3, level));
    if (lvl === 1) {
      return `Hint (Level 1): Focus on "${nextMission.name}" (${nextMission.keyName}) — ${nextMission.description}`;
    }

    const uncollected = Array.from(this.itemsMap.values()).find(
      (i) => i.missionId === nextMission.id && !i.collected
    );
    if (lvl === 2) {
      if (uncollected) {
        return `Hint (Level 2): Search ${uncollected.room} for an item needed for ${nextMission.name}.`;
      }
      return `Hint (Level 2): Head to ${nextMission.station.room} to complete ${nextMission.name}.`;
    }

    // Level 3: Exact next step
    if (uncollected) {
      return `Hint (Level 3): Go to ${uncollected.room} and pick up the ${uncollected.type.replace('_', ' ')} for ${nextMission.name}.`;
    }
    if (nextMission.solution && typeof nextMission.solution === 'string') {
      return `Hint (Level 3): Go to ${nextMission.stationLabel} in ${nextMission.station.room} and enter "${nextMission.solution}".`;
    }
    if (Array.isArray(nextMission.solution)) {
      return `Hint (Level 3): Go to ${nextMission.stationLabel} in ${nextMission.station.room} and enter: ${nextMission.solution.join(' → ')}.`;
    }
    return `Hint (Level 3): Interact with ${nextMission.stationLabel} in ${nextMission.station.room}${nextMission.stationB ? ` and ${nextMission.stationBLabel} in ${nextMission.stationB.room}` : ''}.`;
  }

  getPublicState() {
    return {
      seed: this.config.seed,
      keys: { ...this.config.keys },
      gateLocks: { ...this.config.gateLocks },
      puzzlesCompleted: this.puzzlesCompleted,
      missions: this.config.missions.map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        keyReward: m.keyReward,
        keyName: m.keyName,
        description: m.description,
        puzzleType: m.puzzleType,
        sequencePool: m.sequencePool,
        sequenceLength: m.solution && Array.isArray(m.solution) ? m.solution.length : 3,
        culpritPool: m.culpritPool,
        requiredItemType: m.requiredItemType,
        requiredItemCount: m.requiredItemCount,
        itemsCollected: m.itemsCollected,
        stationLabel: m.stationLabel,
        stationBLabel: m.stationBLabel,
        station: m.station,
        stationB: m.stationB,
        discoveredClues: m.discoveredClues,
        objectives: m.objectives,
        solved: m.solved
      })),
      items: Array.from(this.itemsMap.values()).filter((i) => !i.collected)
    };
  }
}

