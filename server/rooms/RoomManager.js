import { GAME_CONFIG, ITEM_TYPES } from '../../shared/constants.js';
import { CLOSETS, DOORS, FLOOR2_Y, getRoomNameAt, isInsideElevator, resolveCircleWallCollision } from '../../shared/mansionLayout.js';
import { GhostAI } from '../ghost/GhostAI.js';
import { MissionManager } from '../missions/MissionManager.js';
import { generateRoomCode, isValidRoomCode, sanitizeName } from '../security/validation.js';

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.socketToRoom = new Map();
  }

  createRoom(socket, { name, sessionToken, cosmetics }) {
    const cleanName = sanitizeName(name);
    const existingCodes = new Set(this.rooms.keys());
    const code = generateRoomCode(existingCodes);
    const playerId = sessionToken || socket.id;

    const room = {
      code,
      hostId: playerId,
      status: 'lobby', // lobby | playing | ended
      mapId: 'mansion',
      players: new Map(),
      doors: {},
      roomLights: {},
      teamInventory: { keys: 0 },
      missionManager: new MissionManager(),
      ghost: new GhostAI(),
      elevator: { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false },
      timeRemaining: GAME_CONFIG.MATCH_DURATION_SECONDS,
      elapsedSeconds: 0,
      teamRevivals: 0,
      hintLevel: 1,
      lastDisturbanceTime: 0,
      reviveProgress: new Map(), // targetId -> { reviverId, progressMs }
      tickInterval: null,
      lastTickTime: Date.now(),
      cleanupTimer: null
    };

    this._initDoors(room);
    const player = this._createPlayer(playerId, socket.id, cleanName, cosmetics, 0);
    room.players.set(playerId, player);
    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, { code, playerId });
    socket.join(code);

    return { ok: true, code, playerId, room: this.serializeLobby(room) };
  }

  joinRoom(socket, { code, name, sessionToken, cosmetics }) {
    const upper = String(code || '').trim().toUpperCase();
    if (!isValidRoomCode(upper)) {
      return { ok: false, error: 'Invalid room code format. Use 6 alphanumeric characters.' };
    }
    const room = this.rooms.get(upper);
    if (!room) {
      return { ok: false, error: 'Room not found. Check the code and try again.' };
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const playerId = sessionToken || socket.id;

    // Reconnection check
    if (room.players.has(playerId)) {
      const existing = room.players.get(playerId);
      existing.socketId = socket.id;
      existing.connected = true;
      existing.name = sanitizeName(name || existing.name);
      this.socketToRoom.set(socket.id, { code: upper, playerId });
      socket.join(upper);
      this.broadcastLobby(room);
      return {
        ok: true,
        reconnected: true,
        code: upper,
        playerId,
        room: this.serializeLobby(room),
        gameState: room.status === 'playing' ? this.serializeGameState(room) : null
      };
    }

    if (room.status !== 'lobby') {
      return { ok: false, error: 'Match is already in progress.' };
    }
    if (room.players.size >= GAME_CONFIG.MAX_PLAYERS) {
      return { ok: false, error: 'Room is full (maximum 4 players).' };
    }

    const idx = room.players.size;
    const player = this._createPlayer(playerId, socket.id, sanitizeName(name), cosmetics, idx);
    room.players.set(playerId, player);
    this.socketToRoom.set(socket.id, { code: upper, playerId });
    socket.join(upper);

    this.broadcastLobby(room);
    return { ok: true, code: upper, playerId, room: this.serializeLobby(room) };
  }

  leaveRoom(socket) {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return;
    const { code, playerId } = mapping;
    const room = this.rooms.get(code);
    this.socketToRoom.delete(socket.id);
    socket.leave(code);
    if (!room) return;

    room.players.delete(playerId);
    if (room.players.size === 0) {
      this._destroyRoom(code);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected) || Array.from(room.players.values())[0];
      if (nextHost) {
        room.hostId = nextHost.id;
        this.io.to(code).emit('system_message', { text: `${nextHost.name} is now the host.` });
      }
    }

    this.broadcastLobby(room);
  }

  handleDisconnect(socket) {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return;
    const { code, playerId } = mapping;
    this.socketToRoom.delete(socket.id);
    const room = this.rooms.get(code);
    if (!room) return;

    const player = room.players.get(playerId);
    if (!player) return;

    if (room.status === 'lobby') {
      // Remove from lobby immediately
      room.players.delete(playerId);
      if (room.players.size === 0) {
        this._destroyRoom(code);
        return;
      }
      if (room.hostId === playerId) {
        const nextHost = Array.from(room.players.values())[0];
        room.hostId = nextHost.id;
      }
      this.broadcastLobby(room);
    } else {
      // In-game: mark disconnected so player can reconnect on refresh
      player.connected = false;
      this.io.to(code).emit('system_message', { text: `${player.name} disconnected. Waiting for reconnection...` });

      if (room.hostId === playerId) {
        const nextHost = Array.from(room.players.values()).find((p) => p.connected);
        if (nextHost) room.hostId = nextHost.id;
      }

      const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
      if (!anyConnected) {
        room.cleanupTimer = setTimeout(() => {
          this._destroyRoom(code);
        }, 60000);
      }
      this.broadcastLobby(room);
    }
  }

  toggleReady(socket) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'lobby') return;
    ctx.player.ready = !ctx.player.ready;
    this.broadcastLobby(ctx.room);
  }

  startMatch(socket) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the host can start the match.' };
    if (room.status !== 'lobby') return { ok: false, error: 'Match already started.' };

    const playersList = Array.from(room.players.values());
    if (playersList.length < GAME_CONFIG.MIN_PLAYERS) {
      return { ok: false, error: `Need at least ${GAME_CONFIG.MIN_PLAYERS} players to start.` };
    }
    const readyCount = playersList.filter((p) => p.ready).length;
    if (readyCount < GAME_CONFIG.MIN_PLAYERS) {
      return { ok: false, error: `At least ${GAME_CONFIG.MIN_PLAYERS} players must be ready.` };
    }

    this._resetMatchState(room);
    room.status = 'playing';
    room.lastTickTime = Date.now();
    room.tickInterval = setInterval(() => this._tickRoom(room), GAME_CONFIG.TICK_RATE_MS);

    this.io.to(room.code).emit('match_started', this.serializeGameState(room));
    this.io.to(room.code).emit('system_message', {
      text: 'The Hospital Main Gate is chained shut! Find 3 Escape Keys across the 3 floors to unlock it!'
    });
    return { ok: true };
  }

  returnToLobby(socket) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.hostId !== player.id) return;

    if (room.tickInterval) {
      clearInterval(room.tickInterval);
      room.tickInterval = null;
    }
    room.status = 'lobby';
    for (const p of room.players.values()) {
      p.ready = false;
      p.escaped = false;
      p.incapacitated = false;
      p.health = GAME_CONFIG.PLAYER_MAX_HEALTH;
      p.hiding = false;
    }
    this.io.to(room.code).emit('returned_to_lobby', this.serializeLobby(room));
  }

  updatePlayerInput(socket, data) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped) return;

    // Basic anti-cheat: clamp step distance from previous position
    const nx = Number(data.x);
    const ny = Number(data.y);
    const nz = Number(data.z);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return;

    if (!player.hiding) {
      const dist = Math.hypot(nx - player.x, nz - player.z);
      if (dist < 3.5) {
        const resolved = resolveCircleWallCollision(nx, ny, nz, GAME_CONFIG.PLAYER_RADIUS, room.doors, room.elevator);
        player.x = resolved.x;
        player.y = Math.max(-5, Math.min(12, ny));
        player.z = resolved.z;
      }
    }

    if (Number.isFinite(data.rotY)) player.rotY = data.rotY;
    if (Number.isFinite(data.rotX)) player.rotX = data.rotX;
    player.flashlightOn = Boolean(data.flashlightOn);
    player.sprinting = Boolean(data.sprinting);
    player.crouching = Boolean(data.crouching);
    if (Number.isFinite(data.battery)) {
      player.battery = Math.max(0, Math.min(100, data.battery));
    }
  }

  toggleRoomLight(socket, roomId) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped || !roomId) return;
    const current = room.roomLights[roomId] !== false;
    room.roomLights[roomId] = !current;
    this.io.to(room.code).emit('room_lights_updated', { ...room.roomLights });
  }

  callElevator(socket, targetFloor) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped) return;

    const floor = Number(targetFloor);
    if (![0, 1, 2].includes(floor)) return;

    const elev = room.elevator;
    if (elev.currentFloor === floor && !elev.moving) {
      elev.doorOpen = true;
      return;
    }
    elev.targetFloor = floor;
    elev.doorOpen = false;
    elev.moving = true;
    this.io.to(room.code).emit('puzzle_feedback', {
      ok: true,
      message: `Elevator moving to Floor ${floor + 1}...`
    });
  }

  toggleDoor(socket, doorId) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped) return;

    const doorDef = DOORS.find((d) => d.id === doorId);
    const doorState = room.doors[doorId];
    if (!doorDef || !doorState) return;

    const dist = Math.hypot(player.x - doorDef.x, player.y - doorDef.y, player.z - doorDef.z);
    if (dist > GAME_CONFIG.INTERACT_DISTANCE + 0.8) return;

    if (doorDef.isExit && doorState.locked) {
      const unlockRes = room.missionManager.unlockNextGateLock();
      if (!unlockRes.ok) {
        socket.emit('puzzle_feedback', unlockRes);
        return;
      }
      if (unlockRes.allOpened) {
        doorState.locked = false;
        doorState.open = true;
        this.io.to(room.code).emit('door_updated', { doorId, ...doorState });
      }
      this.io.to(room.code).emit('puzzle_feedback', unlockRes);
      return;
    }

    doorState.open = !doorState.open;
    room.ghost.alertNoise(doorDef.x, doorDef.y, doorDef.z, 0.9);
    this.io.to(room.code).emit('door_updated', { doorId, ...doorState });
  }

  toggleHide(socket, closetId) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { player } = ctx;
    if (player.incapacitated || player.escaped) return;

    if (player.hiding) {
      player.hiding = false;
      player.hidingClosetId = null;
      return { hiding: false };
    }

    const closet = CLOSETS.find((c) => c.id === closetId);
    if (!closet) return;
    const dist = Math.hypot(player.x - closet.x, player.y - closet.y, player.z - closet.z);
    if (dist > 3.2) return;

    player.hiding = true;
    player.hidingClosetId = closetId;
    player.flashlightOn = false;
    return { hiding: true, closetId };
  }

  useItem(socket, slotIndex) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped) return;
    if (slotIndex < 0 || slotIndex >= player.inventory.length) return;

    const itemType = player.inventory[slotIndex];
    if (itemType === ITEM_TYPES.BATTERY) {
      player.battery = 100;
      player.inventory.splice(slotIndex, 1);
      socket.emit('puzzle_feedback', { ok: true, message: 'Flashlight battery recharged to 100%.' });
      socket.emit('player_item_effect', { type: 'battery', battery: 100 });
    } else if (itemType === ITEM_TYPES.MEDKIT) {
      player.health = Math.min(GAME_CONFIG.PLAYER_MAX_HEALTH, player.health + 50);
      player.inventory.splice(slotIndex, 1);
      socket.emit('puzzle_feedback', { ok: true, message: 'Medkit used (+50 Health).' });
    } else {
      // Drop item for teammates to share
      player.inventory.splice(slotIndex, 1);
      const dropped = room.missionManager.dropItem(itemType, player.x, player.y, player.z);
      this.io.to(room.code).emit('puzzle_feedback', {
        ok: true,
        message: `${player.name} dropped a ${itemType.toUpperCase()} in ${getRoomNameAt(player.x, player.y, player.z)}.`
      });
      this.io.to(room.code).emit('items_updated', room.missionManager.getPublicState().items);
      return dropped;
    }
  }

  attemptRevive(socket, targetPlayerId, holding) {
    const ctx = this.getPlayerContext(socket);
    if (!ctx || ctx.room.status !== 'playing') return;
    const { room, player } = ctx;
    if (player.incapacitated || player.escaped) return;

    if (!holding) {
      room.reviveProgress.delete(targetPlayerId);
      return;
    }

    const target = room.players.get(targetPlayerId);
    if (!target || !target.incapacitated) return;
    const dist = Math.hypot(player.x - target.x, player.y - target.y, player.z - target.z);
    if (dist > GAME_CONFIG.REVIVE_DISTANCE + 0.5) return;

    if (!room.reviveProgress.has(targetPlayerId)) {
      room.reviveProgress.set(targetPlayerId, { reviverId: player.id, progressMs: 0 });
    }
  }

  getPlayerContext(socket) {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.code);
    if (!room) return null;
    const player = room.players.get(mapping.playerId);
    if (!player) return null;
    return { room, player };
  }

  _createPlayer(id, socketId, name, cosmetics, index) {
    const spawnOffsets = [
      { x: -1.8, z: 12 },
      { x: 1.8, z: 12 },
      { x: -1.8, z: 14 },
      { x: 1.8, z: 14 }
    ];
    const sp = spawnOffsets[index % spawnOffsets.length];
    return {
      id,
      socketId,
      name,
      ready: false,
      connected: true,
      cosmetics: cosmetics || { flashlight: 'classic', outfit: 'investigator', emote: 'wave' },
      x: sp.x,
      y: 0,
      z: sp.z,
      rotY: Math.PI,
      rotX: 0,
      health: GAME_CONFIG.PLAYER_MAX_HEALTH,
      battery: GAME_CONFIG.FLASHLIGHT_MAX_BATTERY,
      flashlightOn: true,
      sprinting: false,
      crouching: false,
      hiding: false,
      hidingClosetId: null,
      incapacitated: false,
      escaped: false,
      inventory: []
    };
  }

  _initDoors(room) {
    room.doors = {};
    for (const d of DOORS) {
      room.doors[d.id] = { open: false, locked: Boolean(d.locked) };
    }
  }

  _resetMatchState(room) {
    room.roomLights = {};
    room.teamInventory = { keys: 0 };
    const cfg = room.missionManager.reset(room.players.size);
    room.doors = cfg.doorStates;
    room.ghost.reset(cfg.ghostPatrolRoute);
    room.elevator = { currentFloor: 0, targetFloor: 0, y: 0, doorOpen: true, moving: false };
    room.timeRemaining = GAME_CONFIG.MATCH_DURATION_SECONDS;
    room.elapsedSeconds = 0;
    room.teamRevivals = 0;
    room.hintLevel = 1;
    room.lastDisturbanceTime = 0;
    room.reviveProgress.clear();

    let idx = 0;
    for (const p of room.players.values()) {
      const fresh = this._createPlayer(p.id, p.socketId, p.name, p.cosmetics, idx++);
      fresh.ready = true;
      room.players.set(p.id, fresh);
    }
  }

  _tickRoom(room) {
    const now = Date.now();
    const dt = Math.min(0.15, (now - room.lastTickTime) / 1000);
    room.lastTickTime = now;

    room.elapsedSeconds += dt;

    const playersArr = Array.from(room.players.values());

    // Check Escape Zone (outside chained Main Gate z > 15.2 when unlocked & open)
    const exitDoor = room.doors['door_main_exit'];
    if (exitDoor && !exitDoor.locked && exitDoor.open) {
      for (const p of playersArr) {
        if (!p.escaped && !p.incapacitated && p.z > 15.2 && Math.abs(p.x) < 2.2) {
          p.escaped = true;
          this.io.to(room.code).emit('system_message', { text: `${p.name} escaped the hospital!` });
        }
      }
    }

    // Update Elevator
    const elev = room.elevator;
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
        if (isInsideElevator(p.x, p.z)) {
          p.y = elev.y;
        }
      }
    }

    // Update revivals
    for (const [targetId, rev] of room.reviveProgress.entries()) {
      const target = room.players.get(targetId);
      const reviver = room.players.get(rev.reviverId);
      if (!target || !reviver || !target.incapacitated || reviver.incapacitated) {
        room.reviveProgress.delete(targetId);
        continue;
      }
      const d = Math.hypot(reviver.x - target.x, reviver.y - target.y, reviver.z - target.z);
      if (d > GAME_CONFIG.REVIVE_DISTANCE + 0.6) {
        room.reviveProgress.delete(targetId);
        continue;
      }
      rev.progressMs += dt * 1000;
      if (rev.progressMs >= GAME_CONFIG.REVIVE_DURATION_MS) {
        target.incapacitated = false;
        target.health = 50;
        room.teamRevivals += 1;
        room.reviveProgress.delete(targetId);
        this.io.to(room.code).emit('system_message', { text: `${reviver.name} revived ${target.name}!` });
      }
    }

    // Update Ghost AI (Dynamic Difficulty based on keys collected)
    const keysCollected = room.missionManager.getKeysCollectedCount();
    room.teamInventory.keys = keysCollected;
    room.ghost.update(dt, playersArr, room.doors, room.elapsedSeconds, keysCollected, (victim) => {
      victim.health = Math.max(0, victim.health - GAME_CONFIG.GHOST_ATTACK_DAMAGE);
      if (victim.health <= 0) {
        victim.incapacitated = true;
        this.io.to(room.code).emit('system_message', {
          text: `${victim.name} was incapacitated by the entity! Revive them!`
        });
      }
      this.io.to(room.code).emit('player_attacked', {
        playerId: victim.id,
        health: victim.health,
        incapacitated: victim.incapacitated
      });
    });

    // Periodic Supernatural Disturbances & Auto-Hint
    if (room.elapsedSeconds - room.lastDisturbanceTime > Math.max(18, 42 - keysCollected * 8)) {
      room.lastDisturbanceTime = room.elapsedSeconds;
      this.io.to(room.code).emit('supernatural_event', {
        type: keysCollected >= 2 ? 'whisper' : 'flicker'
      });
    }
    if (Date.now() - room.missionManager.lastProgressTime > 150000) {
      room.missionManager.lastProgressTime = Date.now();
      const autoHint = room.missionManager.getProgressiveHint(room.hintLevel);
      room.hintLevel = Math.min(3, room.hintLevel + 1);
      this.io.to(room.code).emit('puzzle_feedback', { ok: true, message: autoHint });
    }

      // Check Win / Lose conditions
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
      this._endMatch(room, matchResult);
      return;
    }

    this.io.to(room.code).emit('game_state', this.serializeGameState(room));
  }

  _endMatch(room, result) {
    if (room.tickInterval) {
      clearInterval(room.tickInterval);
      room.tickInterval = null;
    }
    room.status = 'ended';
    const playersSummary = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      escaped: p.escaped,
      incapacitated: p.incapacitated,
      health: p.health
    }));
    const escapedCount = playersSummary.filter((p) => p.escaped).length;
    const eliminatedCount = playersSummary.filter((p) => !p.escaped).length;
    this.io.to(room.code).emit('match_ended', {
      result,
      timeUsed: Math.round(room.elapsedSeconds),
      timeRemaining: Math.ceil(room.timeRemaining),
      keysCollected: room.missionManager.getKeysCollectedCount(),
      puzzlesCompleted: room.missionManager.puzzlesCompleted,
      teamRevivals: room.teamRevivals,
      playersEscaped: escapedCount,
      playersEliminated: eliminatedCount,
      missionSeed: room.missionManager.config.seed,
      players: playersSummary
    });
  }

  _destroyRoom(code) {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    this.rooms.delete(code);
  }

  serializeLobby(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      status: room.status,
      mapId: room.mapId,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        ready: p.ready,
        connected: p.connected,
        cosmetics: p.cosmetics
      }))
    };
  }

  serializeGameState(room) {
    const revivals = {};
    for (const [tid, rev] of room.reviveProgress.entries()) {
      revivals[tid] = Math.min(1, rev.progressMs / GAME_CONFIG.REVIVE_DURATION_MS);
    }
    return {
      timeRemaining: Math.ceil(room.timeRemaining),
      teamInventory: { ...room.teamInventory },
      doors: room.doors,
      roomLights: { ...room.roomLights },
      elevator: { ...room.elevator },
      ghost: room.ghost.getState(),
      missionState: room.missionManager.getPublicState(),
      puzzleState: { items: room.missionManager.getPublicState().items },
      revivals,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        cosmetics: p.cosmetics,
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        rotY: Number(p.rotY.toFixed(2)),
        rotX: Number(p.rotX.toFixed(2)),
        health: p.health,
        battery: Math.round(p.battery),
        flashlightOn: p.flashlightOn,
        sprinting: p.sprinting,
        crouching: p.crouching,
        hiding: p.hiding,
        incapacitated: p.incapacitated,
        escaped: p.escaped,
        inventory: p.inventory,
        room: getRoomNameAt(p.x, p.y, p.z)
      }))
    };
  }

  broadcastLobby(room) {
    this.io.to(room.code).emit('lobby_updated', this.serializeLobby(room));
  }
}
