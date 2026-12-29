import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MISSION_TEMPLATES } from '../shared/missionRegistry.js';
import { generateValidMissionConfig, validateMissionConfig } from '../server/missions/MissionGenerator.js';
import { MissionManager } from '../server/missions/MissionManager.js';

describe('The Three Cursed Keys — Mission System Suite', () => {
  it('contains all 18 mission templates (6 Whispers, 6 Shadows, 6 Souls)', () => {
    assert.equal(MISSION_TEMPLATES.length, 18);
    assert.equal(MISSION_TEMPLATES.filter((m) => m.category === 'whispers').length, 6);
    assert.equal(MISSION_TEMPLATES.filter((m) => m.category === 'shadows').length, 6);
    assert.equal(MISSION_TEMPLATES.filter((m) => m.category === 'souls').length, 6);
  });

  it('generates and validates 1,000+ random mission configurations for 2, 3, and 4 players', () => {
    const seenIds = new Set();
    for (let i = 0; i < 1050; i++) {
      const playerCount = 2 + (i % 3); // 2, 3, or 4 players
      const cfg = generateValidMissionConfig({ seed: 10000 + i, playerCount });
      const check = validateMissionConfig(cfg, playerCount);
      assert.equal(check.ok, true, `Seed ${cfg.seed} failed: ${check.reason}`);
      cfg.missions.forEach((m) => seenIds.add(m.id));
    }
    assert.equal(seenIds.size, 18, 'All 18 mission templates should appear across 1,050 random generations');
  });

  it('prevents immediate repetition of the exact same mission combination', () => {
    const mgr = new MissionManager();
    const firstCombo = mgr.config.comboKey;
    const second = mgr.reset(2, mgr.config.seed);
    assert.notEqual(second.comboKey, firstCombo);
  });

  it('prevents duplicate item collection and validates 3-lock gate requirements', () => {
    const mgr = new MissionManager();
    mgr.reset(2, 424242);
    const firstItem = mgr.config.items[0];
    const p1 = { id: 'p1', x: firstItem.x, y: firstItem.y, z: firstItem.z, flashlightOn: false, crouching: true };

    const c1 = mgr.collectItem(firstItem.id, p1);
    assert.equal(c1.ok, true);
    const c2 = mgr.collectItem(firstItem.id, p1);
    assert.equal(c2.ok, false);

    // Gate cannot be unlocked before collecting all 3 keys
    const prematureGate = mgr.unlockNextGateLock();
    assert.equal(prematureGate.ok, false);
  });

  it('allows solo fallback completion when teammates disconnect', () => {
    const mgr = new MissionManager();
    mgr.reset(2, 98765);
    const soulsMission = mgr.config.missions[2];
    const p1 = { id: 'p1', x: soulsMission.station.x, y: soulsMission.station.y, z: soulsMission.station.z, flashlightOn: false, crouching: true };

    // Collect required items first
    mgr.config.items.filter((i) => i.missionId === soulsMission.id).forEach((it) => {
      p1.x = it.x; p1.y = it.y; p1.z = it.z;
      mgr.collectItem(it.id, p1);
    });

    p1.x = soulsMission.station.x; p1.y = soulsMission.station.y; p1.z = soulsMission.station.z;
    if (soulsMission.puzzleType === 'culprit') {
      const res = mgr.interactStation(soulsMission.id, { answer: soulsMission.solution }, p1, 1);
      assert.equal(res.solved, true);
    } else {
      mgr.interactStation(soulsMission.id, { which: 'A' }, p1, 1);
      p1.x = soulsMission.stationB.x; p1.y = soulsMission.stationB.y; p1.z = soulsMission.stationB.z;
      const res = mgr.interactStation(soulsMission.id, { which: 'B' }, p1, 1);
      assert.equal(res.solved, true);
    }
    assert.equal(mgr.getKeysCollectedCount(), 1);
  });
});

