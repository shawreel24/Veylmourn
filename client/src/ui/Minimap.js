import { DOORS, FLOOR1_Y, FLOOR2_Y, FLOOR3_Y, ROOMS, WALLS } from '@shared/mansionLayout.js';

export class Minimap {
  constructor(canvasId = 'minimap-canvas', floorLabelId = 'minimap-floor') {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.floorLabel = document.getElementById(floorLabelId);
  }

  _getFloorIndex(y) {
    if (y >= FLOOR3_Y - 1.5) return 2;
    if (y >= FLOOR2_Y - 1.5) return 1;
    return 0;
  }

  _worldToMap(x, z, w, h) {
    // 3-Floor Hospital bounds: x: -19..19, z: -11..16
    const nx = (x + 19) / 38;
    const nz = (z + 11) / 27;
    return {
      mx: nx * w,
      my: nz * h
    };
  }

  render(playerPos, playerYaw, state, localPlayerId) {
    if (!this.ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    const floorIdx = this._getFloorIndex(playerPos.y);
    const floorY = floorIdx === 2 ? FLOOR3_Y : floorIdx === 1 ? FLOOR2_Y : FLOOR1_Y;
    if (this.floorLabel) {
      this.floorLabel.textContent = `FLOOR ${floorIdx + 1}`;
    }

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8, 10, 14, 0.9)';
    ctx.fillRect(0, 0, w, h);

    // Draw Rooms on current floor with Room Names
    ROOMS.filter((r) => r.floor === floorIdx).forEach((r) => {
      const tl = this._worldToMap(r.minX, r.minZ, w, h);
      const br = this._worldToMap(r.maxX, r.maxZ, w, h);
      const rw = br.mx - tl.mx;
      const rh = br.my - tl.my;
      ctx.fillStyle = 'rgba(30, 35, 48, 0.65)';
      ctx.fillRect(tl.mx, tl.my, rw, rh);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tl.mx, tl.my, rw, rh);

      // Room Name Label
      const shortName = r.name.replace(/^F\d+\s+/, '').replace('Central Corridor', 'Hall');
      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortName, tl.mx + rw / 2, tl.my + rh / 2, rw - 4);
    });

    // Draw Walls on current floor
    ctx.fillStyle = '#9ca3af';
    WALLS.forEach((wall) => {
      if (Math.abs(wall.minY - floorY) > 1.0) return;
      const tl = this._worldToMap(wall.minX, wall.minZ, w, h);
      const br = this._worldToMap(wall.maxX, wall.maxZ, w, h);
      ctx.fillRect(tl.mx, tl.my, Math.max(1.5, br.mx - tl.mx), Math.max(1.5, br.my - tl.my));
    });

    // Draw Doors on current floor
    DOORS.forEach((d) => {
      if (Math.abs(d.y - floorY) > 1.0) return;
      const p = this._worldToMap(d.x, d.z, w, h);
      const st = state?.doors?.[d.id];
      ctx.fillStyle = st?.open ? '#4ade80' : '#fbbf24';
      ctx.fillRect(p.mx - 3, p.my - 3, 6, 6);
    });

    // Draw Teammates
    if (state?.players) {
      state.players.forEach((pl) => {
        if (pl.id === localPlayerId || !pl.connected || pl.escaped) return;
        if (Math.abs(pl.y - floorY) > 2.2) return;
        const p = this._worldToMap(pl.x, pl.z, w, h);
        ctx.fillStyle = pl.incapacitated ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(p.mx, p.my, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Draw Local Player Arrow
    const me = this._worldToMap(playerPos.x, playerPos.z, w, h);
    ctx.save();
    ctx.translate(me.mx, me.my);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
