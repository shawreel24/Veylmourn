import { GAME_CONFIG } from '@shared/constants.js';
import { CLOSETS, DOORS, FLOOR2_Y, getRoomNameAt, isInsideElevator, resolveCircleWallCollision } from '@shared/mansionLayout.js';
import { GhostAI } from '@server/ghost/GhostAI.js';
import { MissionManager } from '@server/missions/MissionManager.js';

/**
 * Browser-authoritative 1-4 player game engine used for Single Player
 * and PeerJS WebRTC Co-op Hosting on static hosts (GitHub Pages).
 */
export class LocalGameEngine {
  constructor(broadcastFn, sendToPlayerFn = null) {
    this.broadcast = broadcastFn;
    this.sendToPlayer = sendToPlayerFn || ((_pid, ev, data) => broadcastFn(ev, data));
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

  _makePlayer(id, name, cosmetics, idx = 0) {
    const offsets = [
      { x: -1.8, z: 12 },
      { x: 1.8, z: 12 },
      { x: -1.8, z: 13.5 },
      { x: 1.8, z: 13.5 }
    ];
    const sp = offsets[idx % offsets.length];
    return {
      id,
      name: (name || 'Investigator').slice(0, 18),
      ready: false,
      connected: true,
      cosmetics: cosmetics || { flashlight: 'classic', outfit: 'investigator' },
      x: sp.x, y: 0, z: sp.z, rotY: Math.PI, rotX: 0,
      health: GAME_CONFIG.PLAYER_MAX_HEALTH,
      battery: GAME_CONFIG.FLASHLIGHT_MAX_BATTERY,
      flashlightOn: true,
      sprinting: false,
      crouching: false,
      hiding: false,
      incapacitated: false,
      escaped: false,
      inventory: []
    };
  }

  createRoom({ name, sessionToken, cosmetics, solo = false }) {
    const playerId = sessionToken || 'host_' + Math.random().toString(36).slice(2, 8);
    const code = this._generateCode();
    const hostPlayer = this._makePlayer(playerId, name, cosmetics, 0);
    if (solo) hostPlayer.ready = true;

    this.room = {
      code,
      hostId: playerId,
      solo,
      status: 'lobby',
      players: new Map([[playerId, hostPlayer]]),
      doors: {},
      roomLights: {},
      elevator: { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false },
      teamInventory: { keys: 0 },
      reviveProgress: new Map(),
      teamRevivals: 0,
      elapsedSeconds: 0,
      hintLevel: 1,
      lastTickTime: Date.now()
    };
    return { ok: true, code, playerId, room: this._serializeLobby() };
  }

  joinPlayer({ playerId, name, cosmetics }) {
    if (!this.room) return { ok: false, error: 'Room not found.' };
    if (this.room.players.has(playerId)) {
      const existing = this.room.players.get(playerId);
      existing.connected = true;
      existing.name = (name || existing.name).slice(0, 18);
      this.broadcast('lobby_updated', this._serializeLobby());
      return {
        ok: true,
        reconnected: true,
        code: this.room.code,
        playerId,
        room: this._serializeLobby(),
        gameState: this.room.status === 'playing' ? this._serializeState() : null
      };
    }
    if (this.room.status !== 'lobby') return { ok: false, error: 'Match already in progress.' };
    if (this.room.players.size >= GAME_CONFIG.MAX_PLAYERS) return { ok: false, error: 'Room is full (max 4).' };

    const pl = this._makePlayer(playerId, name, cosmetics, this.room.players.size);
    this.room.players.set(playerId, pl);
    this.broadcast('lobby_updated', this._serializeLobby());
    return { ok: true, code: this.room.code, playerId, room: this._serializeLobby() };
  }

  removePlayer(playerId) {
    if (!this.room) return;
    const pl = this.room.players.get(playerId);
    if (!pl) return;
    if (this.room.status === 'lobby') {
      this.room.players.delete(playerId);
    } else {
      pl.connected = false;
    }
    this.broadcast('lobby_updated', this._serializeLobby());
  }

  toggleReady(playerId) {
    if (!this.room || this.room.status !== 'lobby') return;
    const p = this.room.players.get(playerId);
    if (!p) return;
    p.ready = !p.ready;
    this.broadcast('lobby_updated', this._serializeLobby());
  }

  startMatch(requesterId) {
    if (!this.room) return { ok: false, error: 'No room.' };
    if (requesterId && requesterId !== this.room.hostId) return { ok: false, error: 'Only host can start.' };

    const cfg = this.missionManager.reset(this.room.players.size);
    this.room.doors = cfg.doorStates;
    this.room.roomLights = {};
    this.room.elevator = { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false };
    this.room.teamInventory = { keys: 0 };
    this.room.reviveProgress.clear();
    this.room.teamRevivals = 0;
    this.room.elapsedSeconds = 0;
    this.room.hintLevel = 1;
    this.room.status = 'playing';

    let idx = 0;
    for (const [pid, oldP] of this.room.players.entries()) {
      const fresh = this._makePlayer(pid, oldP.name, oldP.cosmetics, idx++);
      fresh.ready = true;
      this.room.players.set(pid, fresh);
    }

    this.ghost.reset(cfg.ghostPatrolRoute);
    this.room.lastTickTime = Date.now();
    if (this.tickInterval) clearInterval(this.tickInterval);
    this.tickInterval = setInterval(() => this._tick(), GAME_CONFIG.TICK_RATE_MS);

    this.broadcast('match_started', this._serializeState());
    this.broadcast('system_message', {
      text: 'The Hospital Main Gate is chained shut! Find all 3 Cursed Keys to unlock it!'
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
    for (const p of this.room.players.values()) {
      p.ready = false;
      p.escaped = false;
      p.incapacitated = false;
      p.hiding = false;
      p.health = GAME_CONFIG.PLAYER_MAX_HEALTH;
    }
    this.broadcast('returned_to_lobby', this._serializeLobby());
  }

  updateInput(playerId, data) {
    if (!this.room || this.room.status !== 'playing') return;
    const p = this.room.players.get(playerId);
    if (!p || p.incapacitated || p.escaped) return;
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
    this.broadcast('puzzle_feedback', { ok: true, message: `Elevator moving to Floor ${f + 1}...` });
  }

  toggleRoomLight(roomId) {
    if (!this.room || !roomId) return;
    this.room.roomLights[roomId] = this.room.roomLights[roomId] === false;
    this.broadcast('room_lights_updated', { ...this.room.roomLights });
  }

  toggleDoor(playerId, doorId) {
    if (!this.room) return;
    const doorDef = DOORS.find((d) => d.id === doorId);
    const doorState = this.room.doors[doorId];
    if (!doorDef || !doorState) return;

    if (doorDef.isExit && doorState.locked) {
      const res = this.missionManager.unlockNextGateLock();
      if (!res.ok) {
        this.sendToPlayer(playerId, 'puzzle_feedback', res);
        return;
      }
      if (res.allOpened) {
        doorState.locked = false;
        doorState.open = true;
        this.broadcast('door_updated', { doorId, ...doorState });
      }
      this.broadcast('puzzle_feedback', res);
      return;
    }

    doorState.open = !doorState.open;
    this.ghost.alertNoise(doorDef.x, doorDef.y, doorDef.z, 0.9);
    this.broadcast('door_updated', { doorId, ...doorState });
  }

  toggleHide(playerId, closetId) {
    if (!this.room) return null;
    const p = this.room.players.get(playerId);
    if (!p) return null;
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

  openContainer(playerId, itemId) {
    if (!this.room) return;
    const p = this.room.players.get(playerId);
    if (!p) return;
    const res = this.missionManager.openContainer(itemId, p);
    if (res.ok) {
      this.broadcast('items_updated', this.missionManager.getPublicState().items);
    }
  }

  collectItem(playerId, itemId) {
    if (!this.room) return;
    const p = this.room.players.get(playerId);
    if (!p) return;
    const res = this.missionManager.collectItem(itemId, p);
    if (res.ok) {
      if (res.item.type === 'battery' || res.item.type === 'medkit') {
        p.inventory.push(res.item.type);
      }
      this.sendToPlayer(playerId, 'puzzle_feedback', {
        ok: true,
        message: res.clueMessage ? `Found ${res.item.type.replace('_', ' ').toUpperCase()} — ${res.clueMessage}` : `Picked up ${res.item.type.toUpperCase()}.`
      });
      this.broadcast('items_updated', this.missionManager.getPublicState().items);
    }
  }

  useItem(playerId, slotIndex) {
    if (!this.room) return;
    const p = this.room.players.get(playerId);
    if (!p || slotIndex < 0 || slotIndex >= p.inventory.length) return;
    const itemType = p.inventory[slotIndex];
    if (itemType === 'battery') {
      p.battery = 100;
      p.inventory.splice(slotIndex, 1);
      this.sendToPlayer(playerId, 'puzzle_feedback', { ok: true, message: 'Flashlight battery recharged to 100%.' });
      this.sendToPlayer(playerId, 'player_item_effect', { type: 'battery', battery: 100 });
    } else if (itemType === 'medkit') {
      p.health = Math.min(GAME_CONFIG.PLAYER_MAX_HEALTH, p.health + 50);
      p.inventory.splice(slotIndex, 1);
      this.sendToPlayer(playerId, 'puzzle_feedback', { ok: true, message: 'Medkit used (+50 Health).' });
    }
  }

  attemptRevive(reviverId, targetId, holding) {
    if (!this.room) return;
    if (!holding) {
      this.room.reviveProgress.delete(targetId);
      return;
    }
    if (!this.room.reviveProgress.has(targetId)) {
      this.room.reviveProgress.set(targetId, { reviverId, progressMs: 0 });
    }
  }

  missionInteract(playerId, payload) {
    if (!this.room) return { ok: false };
    const p = this.room.players.get(playerId);
    if (!p) return { ok: false };
    const activeCount = Array.from(this.room.players.values()).filter((pl) => pl.connected && !pl.incapacitated && !pl.escaped).length;
    const res = this.missionManager.interactStation(payload?.missionId, payload, p, activeCount);
    if (res.solved) {
      this.room.teamInventory.keys = this.missionManager.getKeysCollectedCount();
      this.broadcast('puzzle_feedback', res);
    } else {
      this.sendToPlayer(playerId, 'puzzle_feedback', res);
    }
    return res;
  }

  requestHint(playerId) {
    if (!this.room) return { ok: false };
    const msg = this.missionManager.getProgressiveHint(this.room.hintLevel);
    this.room.hintLevel = Math.min(3, this.room.hintLevel + 1);
    const res = { ok: true, message: msg };
    this.sendToPlayer(playerId, 'puzzle_feedback', res);
    return res;
  }

  sendChat(playerId, text) {
    if (!this.room) return;
    const p = this.room.players.get(playerId);
    if (!p) return;
    const clean = String(text || '').trim().slice(0, 200);
    if (!clean) return;
    this.broadcast('chat_message', {
      senderId: p.id,
      senderName: p.name,
      text: clean,
      timestamp: Date.now()
    });
  }

  _tick() {
    if (!this.room || this.room.status !== 'playing') return;
    const now = Date.now();
    const dt = Math.min(0.15, (now - this.room.lastTickTime) / 1000);
    this.room.lastTickTime = now;
    this.room.elapsedSeconds += dt;

    const playersArr = Array.from(this.room.players.values());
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
      for (const p of playersArr) {
        if (isInsideElevator(p.x, p.z)) p.y = elev.y;
      }
    }

    const exitDoor = this.room.doors['door_main_exit'];
    if (exitDoor && !exitDoor.locked && exitDoor.open) {
      for (const p of playersArr) {
        if (!p.escaped && !p.incapacitated && p.z > 15.2 && Math.abs(p.x) < 2.2) {
          p.escaped = true;
          this.broadcast('system_message', { text: `${p.name} escaped the hospital!` });
        }
      }
    }

    for (const [targetId, rev] of this.room.reviveProgress.entries()) {
      const target = this.room.players.get(targetId);
      const reviver = this.room.players.get(rev.reviverId);
      if (!target || !reviver || !target.incapacitated || reviver.incapacitated) {
        this.room.reviveProgress.delete(targetId);
        continue;
      }
      rev.progressMs += dt * 1000;
      if (rev.progressMs >= GAME_CONFIG.REVIVE_DURATION_MS) {
        target.incapacitated = false;
        target.health = 50;
        this.room.teamRevivals += 1;
        this.room.reviveProgress.delete(targetId);
        this.broadcast('system_message', { text: `${reviver.name} revived ${target.name}!` });
      }
    }

    const keysCollected = this.missionManager.getKeysCollectedCount();
    this.room.teamInventory.keys = keysCollected;
    this.ghost.update(dt, playersArr, this.room.doors, this.room.elapsedSeconds, keysCollected, (victim) => {
      victim.health = Math.max(0, victim.health - GAME_CONFIG.GHOST_ATTACK_DAMAGE);
      if (victim.health <= 0) victim.incapacitated = true;
      this.broadcast('player_attacked', { playerId: victim.id, health: victim.health, incapacitated: victim.incapacitated });
    });

    const activeConnected = playersArr.filter((p) => p.connected);
    const escapedCount = playersArr.filter((p) => p.escaped).length;
    const aliveNotEscaped = activeConnected.filter((p) => !p.incapacitated && !p.escaped).length;

    let matchResult = null;
    if (escapedCount > 0 && aliveNotEscaped === 0) {
      matchResult = escapedCount === playersArr.length ? 'PERFECT_WIN' : 'WIN';
    } else if (activeConnected.length > 0 && aliveNotEscaped === 0 && escapedCount === 0) {
      matchResult = 'LOSE';
    }

    if (matchResult) {
      this._endMatch(matchResult);
      return;
    }

    this.broadcast('game_state', this._serializeState());
  }

  _endMatch(result) {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.room.status = 'ended';
    const playersSummary = Array.from(this.room.players.values()).map((p) => ({
      id: p.id, name: p.name, escaped: p.escaped, incapacitated: p.incapacitated, health: p.health
    }));
    const escapedCount = playersSummary.filter((p) => p.escaped).length;
    this.broadcast('match_ended', {
      result,
      timeUsed: Math.round(this.room.elapsedSeconds),
      timeRemaining: 0,
      keysCollected: this.missionManager.getKeysCollectedCount(),
      puzzlesCompleted: this.missionManager.puzzlesCompleted,
      teamRevivals: this.room.teamRevivals,
      playersEscaped: escapedCount,
      playersEliminated: playersSummary.length - escapedCount,
      missionSeed: this.missionManager.config.seed,
      players: playersSummary
    });
  }

  _serializeLobby() {
    return {
      code: this.room.code,
      hostId: this.room.hostId,
      status: this.room.status,
      mapId: 'mansion',
      players: Array.from(this.room.players.values()).map((p) => ({
        id: p.id, name: p.name, ready: p.ready, connected: p.connected, cosmetics: p.cosmetics
      }))
    };
  }

  _serializeState() {
    const revivals = {};
    for (const [tid, rev] of this.room.reviveProgress.entries()) {
      revivals[tid] = Math.min(1, rev.progressMs / GAME_CONFIG.REVIVE_DURATION_MS);
    }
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
      revivals,
      players: Array.from(this.room.players.values()).map((p) => ({
        ...p,
        room: getRoomNameAt(p.x, p.y, p.z)
      }))
    };
  }
}
