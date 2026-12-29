import { GAME_CONFIG } from '@shared/constants.js';
import { CLOSETS, DOORS, FLOOR2_Y, getRoomNameAt, isInsideElevator, resolveCircleWallCollision } from '@shared/mansionLayout.js';
import { GhostAI } from '@server/ghost/GhostAI.js';
import { MissionManager } from '@server/missions/MissionManager.js';

/**
 * Browser-side local game engine used automatically on static hosts (e.g. GitHub Pages)
 * when no Socket.IO multiplayer server is connected.
 */
export class LocalGameEngine {
  constructor(emitFn) {
    this.emit = emitFn;
    this.missionManager = new MissionManager();
    this.ghost = new GhostAI();
    this.room = null;
    this.tickInterval = null;
  }

  _generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  createRoom({ name, sessionToken, cosmetics }) {
    const playerId = sessionToken || 'local_player';
    const code = this._generateCode();
    this.room = {
      code,
      hostId: playerId,
      status: 'lobby',
      players: [
        {
          id: playerId,
          name: (name || 'Investigator').slice(0, 18),
          ready: true,
          connected: true,
          cosmetics: cosmetics || { flashlight: 'classic', outfit: 'investigator' },
          x: -1.8, y: 0, z: 12, rotY: Math.PI, rotX: 0,
          health: GAME_CONFIG.PLAYER_MAX_HEALTH,
          battery: GAME_CONFIG.FLASHLIGHT_MAX_BATTERY,
          flashlightOn: true,
          sprinting: false,
          crouching: false,
          hiding: false,
          incapacitated: false,
          escaped: false,
          inventory: []
        }
      ],
      doors: {},
      roomLights: {},
      elevator: { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false },
      teamInventory: { keys: 0 },
      elapsedSeconds: 0,
      hintLevel: 1,
      lastTickTime: Date.now()
    };
    return { ok: true, code, playerId, room: this._serializeLobby() };
  }

  toggleReady() {
    if (!this.room) return;
    this.room.players[0].ready = !this.room.players[0].ready;
    this.emit('lobby_updated', this._serializeLobby());
  }

  startMatch() {
    if (!this.room) return { ok: false, error: 'No room' };
    const cfg = this.missionManager.reset(1);
    this.room.doors = cfg.doorStates;
    this.room.roomLights = {};
    this.room.elevator = { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false };
    this.room.teamInventory = { keys: 0 };
    this.room.elapsedSeconds = 0;
    this.room.hintLevel = 1;
    this.room.status = 'playing';

    const p = this.room.players[0];
    Object.assign(p, {
      x: -1.8, y: 0, z: 12, rotY: Math.PI, rotX: 0,
      health: GAME_CONFIG.PLAYER_MAX_HEALTH,
      battery: GAME_CONFIG.FLASHLIGHT_MAX_BATTERY,
      flashlightOn: true, hiding: false, incapacitated: false, escaped: false, inventory: []
    });

    this.ghost.reset(cfg.ghostPatrolRoute);
    this.room.lastTickTime = Date.now();
    if (this.tickInterval) clearInterval(this.tickInterval);
    this.tickInterval = setInterval(() => this._tick(), GAME_CONFIG.TICK_RATE_MS);

    this.emit('match_started', this._serializeState());
    this.emit('system_message', {
      text: 'Solo Mode (GitHub Pages): Find all 3 Cursed Keys and unlock the chained Main Gate!'
    });
    return { ok: true };
  }

  leaveRoom() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.room = null;
  }

  returnToLobby() {
    if (!this.room) return;
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.room.status = 'lobby';
    this.room.players[0].ready = true;
    this.emit('returned_to_lobby', this._serializeLobby());
  }

  updateInput(data) {
    if (!this.room || this.room.status !== 'playing') return;
    const p = this.room.players[0];
    if (p.incapacitated || p.escaped) return;
    if (!p.hiding && Number.isFinite(data.x) && Number.isFinite(data.y) && Number.isFinite(data.z)) {
      const resolved = resolveCircleWallCollision(data.x, data.y, data.z, GAME_CONFIG.PLAYER_RADIUS, this.room.doors, this.room.elevator);
      p.x = resolved.x;
      p.y = data.y;
      p.z = resolved.z;
    }
    if (Number.isFinite(data.rotY)) p.rotY = data.rotY;
    if (Number.isFinite(data.rotX)) p.rotX = data.rotX;
    p.flashlightOn = Boolean(data.flashlightOn);
    p.sprinting = Boolean(data.sprinting);
    p.crouching = Boolean(data.crouching);
    if (Number.isFinite(data.battery)) p.battery = data.battery;
  }

  selectElevatorFloor(floor) {
    if (!this.room) return;
    const f = Number(floor);
    if (![0, 1, 2].includes(f)) return;
    const elev = this.room.elevator;
    if (elev.currentFloor === f && !elev.moving) {
      elev.doorOpen = true;
      return;
    }
    elev.targetFloor = f;
    elev.doorOpen = false;
    elev.moving = true;
    this.emit('puzzle_feedback', { ok: true, message: `Elevator moving to Floor ${f + 1}...` });
  }

  toggleRoomLight(roomId) {
    if (!this.room || !roomId) return;
    this.room.roomLights[roomId] = this.room.roomLights[roomId] === false;
    this.emit('room_lights_updated', { ...this.room.roomLights });
  }

  toggleDoor(doorId) {
    if (!this.room) return;
    const doorDef = DOORS.find((d) => d.id === doorId);
    const doorState = this.room.doors[doorId];
    if (!doorDef || !doorState) return;

    if (doorDef.isExit && doorState.locked) {
      const res = this.missionManager.unlockNextGateLock();
      if (!res.ok) {
        this.emit('puzzle_feedback', res);
        return;
      }
      if (res.allOpened) {
        doorState.locked = false;
        doorState.open = true;
        this.emit('door_updated', { doorId, ...doorState });
      }
      this.emit('puzzle_feedback', res);
      return;
    }

    doorState.open = !doorState.open;
    this.ghost.alertNoise(doorDef.x, doorDef.y, doorDef.z, 0.9);
    this.emit('door_updated', { doorId, ...doorState });
  }

  toggleHide(closetId) {
    if (!this.room) return null;
    const p = this.room.players[0];
    if (p.hiding) {
      p.hiding = false;
      return { hiding: false };
    }
    const closet = CLOSETS.find((c) => c.id === closetId);
    if (!closet) return null;
    p.hiding = true;
    p.flashlightOn = false;
    return { hiding: true, closetId };
  }

  openContainer(itemId) {
    if (!this.room) return;
    const res = this.missionManager.openContainer(itemId, this.room.players[0]);
    if (res.ok) {
      this.emit('items_updated', this.missionManager.getPublicState().items);
    }
  }

  collectItem(itemId) {
    if (!this.room) return;
    const p = this.room.players[0];
    const res = this.missionManager.collectItem(itemId, p);
    if (res.ok) {
      if (res.item.type === 'battery' || res.item.type === 'medkit') {
        p.inventory.push(res.item.type);
      }
      this.emit('puzzle_feedback', {
        ok: true,
        message: res.clueMessage ? `Found ${res.item.type.replace('_', ' ').toUpperCase()} — ${res.clueMessage}` : `Picked up ${res.item.type.toUpperCase()}.`
      });
      this.emit('items_updated', this.missionManager.getPublicState().items);
    }
  }

  useItem(slotIndex) {
    if (!this.room) return;
    const p = this.room.players[0];
    if (slotIndex < 0 || slotIndex >= p.inventory.length) return;
    const itemType = p.inventory[slotIndex];
    if (itemType === 'battery') {
      p.battery = 100;
      p.inventory.splice(slotIndex, 1);
      this.emit('puzzle_feedback', { ok: true, message: 'Flashlight battery recharged to 100%.' });
      this.emit('player_item_effect', { type: 'battery', battery: 100 });
    } else if (itemType === 'medkit') {
      p.health = Math.min(GAME_CONFIG.PLAYER_MAX_HEALTH, p.health + 50);
      p.inventory.splice(slotIndex, 1);
      this.emit('puzzle_feedback', { ok: true, message: 'Medkit used (+50 Health).' });
    }
  }

  missionInteract(payload) {
    if (!this.room) return { ok: false };
    const p = this.room.players[0];
    const res = this.missionManager.interactStation(payload?.missionId, payload, p, 1);
    if (res.solved) {
      this.room.teamInventory.keys = this.missionManager.getKeysCollectedCount();
    }
    this.emit('puzzle_feedback', res);
    return res;
  }

  requestHint() {
    if (!this.room) return { ok: false };
    const msg = this.missionManager.getProgressiveHint(this.room.hintLevel);
    this.room.hintLevel = Math.min(3, this.room.hintLevel + 1);
    const res = { ok: true, message: msg };
    this.emit('puzzle_feedback', res);
    return res;
  }

  _tick() {
    if (!this.room || this.room.status !== 'playing') return;
    const now = Date.now();
    const dt = Math.min(0.15, (now - this.room.lastTickTime) / 1000);
    this.room.lastTickTime = now;
    this.room.elapsedSeconds += dt;

    const p = this.room.players[0];
    const elev = this.room.elevator;
    if (elev.moving) {
      const targetY = elev.targetFloor * FLOOR2_Y;
      const diff = targetY - elev.y;
      const step = 3.2 * dt;
      if (Math.abs(diff) <= step) {
        elev.y = targetY;
        elev.currentFloor = elev.targetFloor;
        elev.moving = false;
        elev.doorOpen = true;
      } else {
        elev.y += Math.sign(diff) * step;
      }
      if (isInsideElevator(p.x, p.z)) p.y = elev.y;
    }

    const exitDoor = this.room.doors['door_main_exit'];
    if (exitDoor && !exitDoor.locked && exitDoor.open && !p.escaped && p.z > 15.2 && Math.abs(p.x) < 2.2) {
      p.escaped = true;
      this._endMatch('PERFECT_WIN');
      return;
    }

    const keysCollected = this.missionManager.getKeysCollectedCount();
    this.room.teamInventory.keys = keysCollected;
    this.ghost.update(dt, this.room.players, this.room.doors, this.room.elapsedSeconds, keysCollected, (victim) => {
      victim.health = Math.max(0, victim.health - GAME_CONFIG.GHOST_ATTACK_DAMAGE);
      if (victim.health <= 0) victim.incapacitated = true;
      this.emit('player_attacked', { playerId: victim.id, health: victim.health, incapacitated: victim.incapacitated });
    });

    if (p.incapacitated) {
      this._endMatch('LOSE');
      return;
    }

    this.emit('game_state', this._serializeState());
  }

  _endMatch(result) {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.room.status = 'ended';
    const p = this.room.players[0];
    this.emit('match_ended', {
      result,
      timeUsed: Math.round(this.room.elapsedSeconds),
      timeRemaining: 0,
      keysCollected: this.missionManager.getKeysCollectedCount(),
      puzzlesCompleted: this.missionManager.puzzlesCompleted,
      teamRevivals: 0,
      playersEscaped: p.escaped ? 1 : 0,
      playersEliminated: p.escaped ? 0 : 1,
      missionSeed: this.missionManager.config.seed,
      players: [{ id: p.id, name: p.name, escaped: p.escaped, incapacitated: p.incapacitated, health: p.health }]
    });
  }

  _serializeLobby() {
    return {
      code: this.room.code,
      hostId: this.room.hostId,
      status: this.room.status,
      mapId: 'mansion',
      players: this.room.players.map((p) => ({
        id: p.id, name: p.name, ready: p.ready, connected: p.connected, cosmetics: p.cosmetics
      }))
    };
  }

  _serializeState() {
    const p = this.room.players[0];
    const ms = this.missionManager.getPublicState();
    return {
      timeRemaining: 0,
      teamInventory: { ...this.room.teamInventory },
      doors: this.room.doors,
      roomLights: { ...this.room.roomLights },
      elevator: { ...this.room.elevator },
      ghost: this.ghost.getState(),
      missionState: ms,
      puzzleState: { items: ms.items },
      revivals: {},
      players: [{
        ...p,
        room: getRoomNameAt(p.x, p.y, p.z)
      }]
    };
  }
}

