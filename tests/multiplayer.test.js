import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { io as ioc } from 'socket.io-client';
import { createGameServer } from '../server/index.js';

let serverObj;
let baseUrl;

function connectClient() {
  return new Promise((resolve) => {
    const client = ioc(baseUrl, { transports: ['websocket'] });
    client.on('connect', () => resolve(client));
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    if (payload === undefined) {
      socket.emit(event, (res) => resolve(res));
    } else {
      socket.emit(event, payload, (res) => resolve(res));
    }
  });
}

function waitForEvent(socket, event, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

before(async () => {
  serverObj = createGameServer();
  await new Promise((resolve) => {
    serverObj.server.listen(0, () => {
      const addr = serverObj.server.address();
      baseUrl = `http://localhost:${addr.port}`;
      resolve();
    });
  });
});

after(() => {
  for (const room of serverObj.roomManager.rooms.values()) {
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
  }
  serverObj.io.disconnectSockets(true);
  serverObj.io.close();
  serverObj.server.closeAllConnections?.();
});

describe('Veylmourn Multiplayer & Gameplay Suite', () => {
  it('supports 2-4 players joining, enforces capacity of 4, and rejects invalid room codes', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();
    const c4 = await connectClient();
    const c5 = await connectClient();

    const badJoin = await emitAck(c2, 'join_room', { code: 'BAD!', name: 'P2' });
    assert.equal(badJoin.ok, false);

    const created = await emitAck(c1, 'create_room', { name: 'Host<script>', sessionToken: 't1' });
    assert.equal(created.ok, true);
    assert.match(created.code, /^[A-Z0-9]{6}$/);
    assert.equal(created.room.players[0].name, 'Hostscript');

    const j2 = await emitAck(c2, 'join_room', { code: created.code, name: 'Player2', sessionToken: 't2' });
    const j3 = await emitAck(c3, 'join_room', { code: created.code, name: 'Player3', sessionToken: 't3' });
    const j4 = await emitAck(c4, 'join_room', { code: created.code, name: 'Player4', sessionToken: 't4' });
    assert.equal(j2.ok, true);
    assert.equal(j3.ok, true);
    assert.equal(j4.ok, true);
    assert.equal(j4.room.players.length, 4);

    const j5 = await emitAck(c5, 'join_room', { code: created.code, name: 'Player5', sessionToken: 't5' });
    assert.equal(j5.ok, false);
    assert.match(j5.error, /full/i);

    [c1, c2, c3, c4, c5].forEach((c) => c.disconnect());
  });

  it('handles host migration and room cleanup on disconnect', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();

    const created = await emitAck(c1, 'create_room', { name: 'Host1', sessionToken: 'hm1' });
    await emitAck(c2, 'join_room', { code: created.code, name: 'Player2', sessionToken: 'hm2' });

    const lobbyPromise = waitForEvent(c2, 'lobby_updated');
    c1.disconnect();
    const updatedLobby = await lobbyPromise;
    assert.equal(updatedLobby.hostId, 'hm2');

    c2.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(serverObj.roomManager.rooms.has(created.code), false);
  });

  it('synchronizes movement, doors, puzzles, ghost AI, revival, reconnection, and win condition', async () => {
    const c1 = await connectClient();
    const c2 = await connectClient();
    let c2Reconnected = null;

    try {

    const created = await emitAck(c1, 'create_room', { name: 'Alice', sessionToken: 'g1' });
    const code = created.code;
    await emitAck(c2, 'join_room', { code, name: 'Bob', sessionToken: 'g2' });

    c1.emit('toggle_ready');
    c2.emit('toggle_ready');
    await new Promise((r) => setTimeout(r, 60));

    const matchPromise = waitForEvent(c2, 'match_started');
    const startRes = await emitAck(c1, 'start_match');
    assert.equal(startRes.ok, true);
    const startState = await matchPromise;
    assert.equal(startState.players.length, 2);
    assert.ok(startState.timeRemaining > 1100);

    // Movement sync
    c1.emit('player_input', { x: -1.5, y: 0, z: 11, rotY: 0, rotX: 0, flashlightOn: true });
    const state1 = await waitForEvent(c2, 'game_state');
    const alice = state1.players.find((p) => p.id === 'g1');
    assert.ok(Math.abs(alice.z - 11) < 0.5);

    // Door sync
    const doorPromise = waitForEvent(c2, 'door_updated');
    const room = serverObj.roomManager.rooms.get(code);
    const p1Obj = room.players.get('g1');
    const p2Obj = room.players.get('g2');
    p1Obj.x = -4.0; p1Obj.y = 0; p1Obj.z = 10.5;
    c1.emit('toggle_door', { doorId: 'door_f1_reception' });
    const doorUpdate = await doorPromise;
    assert.equal(doorUpdate.doorId, 'door_f1_reception');

    // Complete all 3 randomized Cursed Key missions
    for (const m of room.missionManager.config.missions) {
      // Collect mission items
      for (const it of room.missionManager.config.items.filter((i) => i.missionId === m.id)) {
        p1Obj.x = it.x; p1Obj.y = it.y; p1Obj.z = it.z;
        c1.emit('collect_item', { itemId: it.id });
        await new Promise((r) => setTimeout(r, 20));
      }

      p1Obj.x = m.station.x; p1Obj.y = m.station.y; p1Obj.z = m.station.z;
      p1Obj.flashlightOn = false;
      p1Obj.crouching = true;

      if (m.puzzleType === 'code' || m.puzzleType === 'sequence' || m.puzzleType === 'culprit') {
        const res = await emitAck(c1, 'mission_interact', { missionId: m.id, answer: m.solution });
        assert.equal(res.solved, true);
      } else if (m.puzzleType === 'coop_dual' || m.puzzleType === 'coop_dual_items') {
        p2Obj.x = m.stationB.x; p2Obj.y = m.stationB.y; p2Obj.z = m.stationB.z;
        await emitAck(c1, 'mission_interact', { missionId: m.id, which: 'A' });
        const res = await emitAck(c2, 'mission_interact', { missionId: m.id, which: 'B' });
        assert.equal(res.solved, true);
      } else {
        const res = await emitAck(c1, 'mission_interact', { missionId: m.id, which: 'A' });
        assert.equal(res.solved, true);
      }
    }
    assert.equal(room.missionManager.getKeysCollectedCount(), 3);

    // Ghost chase & attack + Revival (fast-forward past 2-minute spawn delay)
    room.elapsedSeconds = 130;
    p2Obj.x = -11; p2Obj.y = 0; p2Obj.z = 10;
    p2Obj.health = 20;
    room.ghost.x = -11; room.ghost.y = 0; room.ghost.z = 11.2;
    room.ghost.lastAttackTime = 0;
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(p2Obj.incapacitated, true);

    // Revive Bob
    p1Obj.x = -10.5; p1Obj.y = 0; p1Obj.z = 10;
    c1.emit('revive_player', { targetId: 'g2', holding: true });
    await new Promise((r) => setTimeout(r, 60));
    room.reviveProgress.get('g2').progressMs = 3900;
    await new Promise((r) => setTimeout(r, 160));
    assert.equal(p2Obj.incapacitated, false);
    assert.equal(p2Obj.health, 50);

    // Browser refresh / Reconnection
    c2.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    c2Reconnected = await connectClient();
    const reconRes = await emitAck(c2Reconnected, 'join_room', { code, name: 'Bob', sessionToken: 'g2' });
    assert.equal(reconRes.ok, true);
    assert.equal(reconRes.reconnected, true);
    assert.ok(reconRes.gameState);

    // Unlock all 3 Gate Seals & Perfect Win
    p1Obj.x = 0; p1Obj.y = 0; p1Obj.z = 14.5;
    for (let i = 0; i < 3; i++) {
      c1.emit('toggle_door', { doorId: 'door_main_exit' });
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(room.doors.door_main_exit.open, true);

    const endPromise = waitForEvent(c1, 'match_ended');
    p1Obj.z = 15.6;
    p2Obj.x = 0; p2Obj.y = 0; p2Obj.z = 15.6;
    const endData = await endPromise;
    assert.equal(endData.result, 'PERFECT_WIN');
    } finally {
      c1.disconnect();
      c2.disconnect();
      if (c2Reconnected) c2Reconnected.disconnect();
    }
  });
});
