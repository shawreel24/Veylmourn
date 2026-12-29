import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { RoomManager } from './rooms/RoomManager.js';
import { createRateLimiter, sanitizeChatMessage } from './security/validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export function createGameServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: '*' }
  });

  const roomManager = new RoomManager(io);
  const allowEvent = createRateLimiter(150, 1000);

  app.use(express.json());
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', game: 'Veylmourn', activeRooms: roomManager.rooms.size });
  });

  const distDir = path.join(ROOT_DIR, 'dist');
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  io.on('connection', (socket) => {
    const guarded = (fn, weight = 1) => {
      return (...args) => {
        if (!allowEvent(socket.id, weight)) return;
        fn(...args);
      };
    };

    socket.on('create_room', guarded((payload, cb) => {
      const res = roomManager.createRoom(socket, payload || {});
      if (typeof cb === 'function') cb(res);
    }, 5));

    socket.on('join_room', guarded((payload, cb) => {
      const res = roomManager.joinRoom(socket, payload || {});
      if (typeof cb === 'function') cb(res);
    }, 5));

    socket.on('leave_room', guarded(() => {
      roomManager.leaveRoom(socket);
    }, 3));

    socket.on('toggle_ready', guarded(() => {
      roomManager.toggleReady(socket);
    }, 3));

    socket.on('start_match', guarded((cb) => {
      const res = roomManager.startMatch(socket);
      if (typeof cb === 'function') cb(res);
    }, 5));

    socket.on('return_to_lobby', guarded(() => {
      roomManager.returnToLobby(socket);
    }, 5));

    socket.on('player_input', guarded((data) => {
      roomManager.updatePlayerInput(socket, data || {});
    }, 1));

    socket.on('toggle_door', guarded(({ doorId }) => {
      roomManager.toggleDoor(socket, doorId);
    }, 3));

    socket.on('elevator_select', guarded(({ floor }) => {
      roomManager.callElevator(socket, floor);
    }, 3));

    socket.on('toggle_room_light', guarded(({ roomId }) => {
      roomManager.toggleRoomLight(socket, roomId);
    }, 4));

    socket.on('toggle_hide', guarded(({ closetId }, cb) => {
      const res = roomManager.toggleHide(socket, closetId);
      if (typeof cb === 'function') cb(res);
    }, 3));

    socket.on('open_container', guarded(({ itemId }) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx || ctx.room.status !== 'playing') return;
      const { room, player } = ctx;
      if (player.incapacitated || player.escaped) return;
      const res = room.missionManager.openContainer(itemId, player);
      if (res.ok) {
        io.to(room.code).emit('items_updated', room.missionManager.getPublicState().items);
      }
    }, 4));

    socket.on('collect_item', guarded(({ itemId }) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx || ctx.room.status !== 'playing') return;
      const { room, player } = ctx;
      if (player.incapacitated || player.escaped) return;
      if (player.inventory.length >= 4) {
        socket.emit('puzzle_feedback', { ok: false, message: 'Inventory full (max 4 items). Press TAB/1-4 to use or drop.' });
        return;
      }
      const res = room.missionManager.collectItem(itemId, player);
      if (res.ok) {
        if (res.item.type === 'battery' || res.item.type === 'medkit') {
          player.inventory.push(res.item.type);
        }
        const msg = res.clueMessage
          ? `Found ${res.item.type.replace('_', ' ').toUpperCase()} — ${res.clueMessage}`
          : `Picked up ${res.item.type.replace('_', ' ').toUpperCase()}.`;
        socket.emit('puzzle_feedback', { ok: true, message: msg });
        io.to(room.code).emit('items_updated', room.missionManager.getPublicState().items);
      }
    }, 4));

    socket.on('use_item', guarded(({ slotIndex }) => {
      roomManager.useItem(socket, slotIndex);
    }, 3));

    socket.on('revive_player', guarded(({ targetId, holding }) => {
      roomManager.attemptRevive(socket, targetId, holding);
    }, 2));

    // Mission & Hint interactions
    socket.on('mission_interact', guarded((payload, cb) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx || ctx.room.status !== 'playing') return;
      const { room, player } = ctx;
      if (player.incapacitated || player.escaped) return;
      const activeCount = Array.from(room.players.values()).filter((p) => p.connected && !p.incapacitated && !p.escaped).length;
      const res = room.missionManager.interactStation(payload?.missionId, payload, player, activeCount);
      if (res.solved) {
        room.ghost.alertNoise(player.x, player.y, player.z, 1.5);
        room.teamInventory.keys = room.missionManager.getKeysCollectedCount();
        io.to(room.code).emit('puzzle_feedback', res);
      } else {
        socket.emit('puzzle_feedback', res);
      }
      if (typeof cb === 'function') cb(res);
    }, 4));

    socket.on('puzzle_interact', guarded((payload, cb) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx || ctx.room.status !== 'playing') return;
      const { room } = ctx;
      if (payload?.type === 'request_hint') {
        const msg = room.missionManager.getProgressiveHint(room.hintLevel);
        room.hintLevel = Math.min(3, room.hintLevel + 1);
        const res = { ok: true, message: msg };
        socket.emit('puzzle_feedback', res);
        if (typeof cb === 'function') cb(res);
      }
    }, 4));

    socket.on('chat_message', guarded(({ text }) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx) return;
      const clean = sanitizeChatMessage(text);
      if (!clean) return;
      io.to(ctx.room.code).emit('chat_message', {
        senderId: ctx.player.id,
        senderName: ctx.player.name,
        text: clean,
        timestamp: Date.now()
      });
    }, 4));

    // WebRTC Proximity Voice Signaling
    socket.on('webrtc_signal', guarded(({ targetId, signal }) => {
      const ctx = roomManager.getPlayerContext(socket);
      if (!ctx) return;
      const target = ctx.room.players.get(targetId);
      if (target && target.socketId) {
        io.to(target.socketId).emit('webrtc_signal', {
          fromId: ctx.player.id,
          signal
        });
      }
    }, 2));

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket);
    });
  });

  return { app, server, io, roomManager };
}

// Start server if run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const PORT = process.env.PORT || 3000;
  const { server } = createGameServer();
  server.listen(PORT, () => {
    console.log(`Veylmourn server running on http://localhost:${PORT}`);
  });
}
