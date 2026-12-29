import { GAME_CONFIG, GHOST_STATES } from '../../shared/constants.js';
import { DOORS, GHOST_WAYPOINTS, WALLS, getFloorYAt, resolveCircleWallCollision } from '../../shared/mansionLayout.js';

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// 2D segment-AABB intersection on same floor
function segmentIntersectsBox2D(x1, z1, x2, z2, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;

  const p = [-dx, dx, -dz, dz];
  const q = [x1 - box.minX, box.maxX - x1, z1 - box.minZ, box.maxZ - z1];

  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-6) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function hasLineOfSight(a, b, doorsState) {
  if (Math.abs(a.y - b.y) > 2.5) return false;
  const midY = (a.y + b.y) / 2 + 1.1;

  for (const w of WALLS) {
    if (midY < w.minY || midY > w.maxY) continue;
    if (segmentIntersectsBox2D(a.x, a.z, b.x, b.z, w)) return false;
  }

  for (const d of DOORS) {
    const st = doorsState[d.id];
    if (st && st.open) continue;
    if (midY < d.y || midY > d.y + 2.7) continue;
    const halfW = d.width / 2;
    const t = 0.2;
    const box = d.rotY === 0
      ? { minX: d.x - halfW, maxX: d.x + halfW, minZ: d.z - t, maxZ: d.z + t }
      : { minX: d.x - t, maxX: d.x + t, minZ: d.z - halfW, maxZ: d.z + halfW };
    if (segmentIntersectsBox2D(a.x, a.z, b.x, b.z, box)) return false;
  }

  return true;
}

export class GhostAI {
  constructor() {
    this.reset();
  }

  reset(patrolRoute = null) {
    this.patrolRoute = Array.isArray(patrolRoute) && patrolRoute.length > 0 ? patrolRoute : GHOST_WAYPOINTS;
    const startWp = this.patrolRoute[this.patrolRoute.length - 1] || { x: -11, y: 8.4, z: 10 };
    this.x = startWp.x;
    this.y = startWp.y;
    this.z = startWp.z;
    this.rotY = 0;
    this.active = false;
    this.manifested = true;
    this.phaseTimer = 30;
    this.spawnDelaySeconds = 120; // Appear only after 2 minutes
    this.state = GHOST_STATES.PATROL;
    this.waypointIndex = 0;
    this.targetPos = { ...this.patrolRoute[0] };
    this.targetPlayerId = null;
    this.lastKnownPos = null;
    this.stateTimer = 0;
    this.lastAttackTime = 0;
    this.activityLevel = 0.65;
  }

  alertNoise(x, y, z, intensity = 1) {
    if (this.state === GHOST_STATES.CHASE) return;
    const d = Math.hypot(this.x - x, this.y - y, this.z - z);
    if (d < 16 * intensity) {
      this.state = GHOST_STATES.INVESTIGATE;
      this.targetPos = { x, y, z };
      this.stateTimer = 6.0;
    }
  }

  update(dt, players, doorsState, elapsedSeconds, keysCollected, onAttack) {
    // Do not appear until spawnDelaySeconds has elapsed
    if (elapsedSeconds < this.spawnDelaySeconds) {
      this.active = false;
      return;
    }

    // Periodic appear / vanish cycle (appears in rooms & hallways, then disappears for a while)
    if (this.state !== GHOST_STATES.CHASE) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.manifested = !this.manifested;
        if (this.manifested) {
          this.phaseTimer = 24 + Math.random() * 12;
          this.waypointIndex = Math.floor(Math.random() * this.patrolRoute.length);
          const wp = this.patrolRoute[this.waypointIndex];
          this.x = wp.x;
          this.y = wp.y;
          this.z = wp.z;
          this.state = GHOST_STATES.PATROL;
          this.targetPos = { ...this.patrolRoute[(this.waypointIndex + 1) % this.patrolRoute.length] };
        } else {
          this.phaseTimer = 12 + Math.random() * 8;
        }
      }
    }

    this.active = this.manifested;
    if (!this.active) {
      return;
    }

    // Slow, eerie movement scaling gently with keys collected
    const keyMultiplier = keysCollected === 0 ? 0.55 : keysCollected === 1 ? 0.65 : keysCollected === 2 ? 0.78 : 0.9;
    this.activityLevel = keyMultiplier;

    const activePlayers = players.filter(
      (p) => p.connected && !p.incapacitated && !p.escaped && !p.hiding
    );

    // Detection check
    let spottedPlayer = null;
    let bestScore = Infinity;

    for (const p of activePlayers) {
      const d = dist3(this, p);
      const sightRange = p.flashlightOn ? 15.5 : 9.5;
      const noiseRange = p.sprinting ? 13.0 : 3.2;

      if (d <= noiseRange && this.state !== GHOST_STATES.CHASE) {
        // Heard player nearby
        this.alertNoise(p.x, p.y, p.z, p.sprinting ? 1.2 : 0.7);
      }

      if (d <= sightRange && hasLineOfSight(this, p, doorsState)) {
        if (d < bestScore) {
          bestScore = d;
          spottedPlayer = p;
        }
      }
    }

    if (spottedPlayer) {
      this.state = GHOST_STATES.CHASE;
      this.targetPlayerId = spottedPlayer.id;
      this.targetPos = { x: spottedPlayer.x, y: spottedPlayer.y, z: spottedPlayer.z };
      this.lastKnownPos = { ...this.targetPos };
      this.stateTimer = 5.0;
    } else if (this.state === GHOST_STATES.CHASE) {
      // Lost sight -> transition to SEARCH
      this.state = GHOST_STATES.SEARCH;
      this.targetPlayerId = null;
      this.targetPos = this.lastKnownPos ? { ...this.lastKnownPos } : { ...GHOST_WAYPOINTS[this.waypointIndex] };
      this.stateTimer = 6.5;
    }

    // Slow movement speeds
    let speed = 1.35 * this.activityLevel;
    if (this.state === GHOST_STATES.CHASE) {
      speed = 2.15 * Math.min(1.15, this.activityLevel + 0.15);
    } else if (this.state === GHOST_STATES.INVESTIGATE || this.state === GHOST_STATES.SEARCH) {
      speed = 1.6 * this.activityLevel;
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = GHOST_STATES.RETURN;
        this.targetPos = { ...this.patrolRoute[this.waypointIndex] };
      }
    }

    // Move toward targetPos respecting walls & closed doors (cannot follow through closed doors)
    const dx = this.targetPos.x - this.x;
    const dy = this.targetPos.y - this.y;
    const dz = this.targetPos.z - this.z;
    const horizDist = Math.hypot(dx, dz);

    if (horizDist > 0.35) {
      const step = Math.min(horizDist, speed * dt);
      const nx = this.x + (dx / horizDist) * step;
      const nz = this.z + (dz / horizDist) * step;
      const resolved = resolveCircleWallCollision(nx, this.y, nz, 0.38, doorsState);
      const movedDist = Math.hypot(resolved.x - this.x, resolved.z - this.z);
      this.x = resolved.x;
      this.z = resolved.z;
      this.rotY = Math.atan2(dx, dz);

      // Blocked by a closed door or wall -> stop chasing
      if (movedDist < step * 0.25 && (this.state === GHOST_STATES.CHASE || this.state === GHOST_STATES.INVESTIGATE)) {
        this.state = GHOST_STATES.RETURN;
        this.targetPlayerId = null;
        this.targetPos = { ...this.patrolRoute[this.waypointIndex] };
      }
    }

    // Smooth vertical transition across floors/stairs
    if (Math.abs(dy) > 0.05) {
      const yStep = Math.min(Math.abs(dy), 3.0 * dt);
      this.y += Math.sign(dy) * yStep;
    } else {
      this.y = getFloorYAt(this.x, this.z, this.y);
    }

    // Waypoint arrival
    if (dist3(this, this.targetPos) < 1.0) {
      if (this.state === GHOST_STATES.PATROL || this.state === GHOST_STATES.RETURN) {
        this.state = GHOST_STATES.PATROL;
        this.waypointIndex = (this.waypointIndex + 1 + Math.floor(Math.random() * 2)) % this.patrolRoute.length;
        this.targetPos = { ...this.patrolRoute[this.waypointIndex] };
      }
    }

    // Attack check
    const now = Date.now();
    if (this.state === GHOST_STATES.CHASE && spottedPlayer) {
      const attackDist = dist3(this, spottedPlayer);
      if (attackDist <= GAME_CONFIG.GHOST_ATTACK_RANGE && now - this.lastAttackTime >= GAME_CONFIG.GHOST_ATTACK_COOLDOWN_MS) {
        this.lastAttackTime = now;
        onAttack(spottedPlayer);
      }
    }
  }

  getState() {
    return {
      active: this.active,
      x: Number(this.x.toFixed(2)),
      y: Number(this.y.toFixed(2)),
      z: Number(this.z.toFixed(2)),
      rotY: Number(this.rotY.toFixed(2)),
      state: this.state,
      activityLevel: Number(this.activityLevel.toFixed(2))
    };
  }
}
