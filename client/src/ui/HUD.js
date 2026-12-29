import { SYMBOLS } from '@shared/constants.js';
import { Minimap } from './Minimap.js';
import { getItemImageUrl } from './ItemIconRenderer.js';

export class HUD {
  constructor({ network, onResume, onLeaveMatch }) {
    this.network = network;
    this.onResume = onResume;
    this.onLeaveMatch = onLeaveMatch;
    this.notifyTimeout = null;
    this.selectedSymbols = [];
    this.chatOpen = false;
    this.minimap = new Minimap();

    this._bindElements();
  }

  _bindElements() {
    this.root = document.getElementById('hud');
    this.timerEl = document.getElementById('hud-timer');
    this.objectiveEl = document.getElementById('hud-objective');
    this.roomEl = document.getElementById('hud-room');
    this.teammatesEl = document.getElementById('hud-teammates');
    this.promptEl = document.getElementById('hud-prompt');
    this.notifyEl = document.getElementById('hud-notification');
    this.reviveBar = document.getElementById('hud-revive-bar');
    this.reviveFill = document.getElementById('hud-revive-fill');
    this.healthBar = document.getElementById('bar-health');
    this.staminaBar = document.getElementById('bar-stamina');
    this.batteryBar = document.getElementById('bar-battery');
    this.inventoryEl = document.getElementById('hud-inventory');
    this.chatLogEl = document.getElementById('hud-chat-log');
    this.chatWrap = document.getElementById('hud-chat-input-wrap');
    this.chatInput = document.getElementById('hud-chat-input');
    this.voiceStatusEl = document.getElementById('voice-status');

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const txt = this.chatInput.value.trim();
        if (txt) this.network.sendChat(txt);
        this.chatInput.value = '';
        this.toggleChat(false);
      } else if (e.key === 'Escape') {
        this.toggleChat(false);
      }
    });

    // Keypad Modal
    document.getElementById('btn-keypad-submit').addEventListener('click', async () => {
      const code = document.getElementById('keypad-input').value.trim();
      const res = await this.network.puzzleInteract({ type: 'submit_library_code', code });
      if (res?.solved) {
        document.getElementById('keypad-modal').classList.remove('active');
      }
    });

    // Symbol Altar Modal
    const symBtns = document.getElementById('symbol-buttons');
    SYMBOLS.forEach((sym) => {
      const b = document.createElement('button');
      b.className = 'small-btn';
      b.textContent = sym;
      b.addEventListener('click', () => {
        if (this.selectedSymbols.length < 3) {
          this.selectedSymbols.push(sym);
          this._updateSymbolText();
        }
      });
      symBtns.appendChild(b);
    });

    document.getElementById('btn-symbol-clear').addEventListener('click', () => {
      this.selectedSymbols = [];
      this._updateSymbolText();
    });

    document.getElementById('btn-symbol-submit').addEventListener('click', async () => {
      const res = await this.network.puzzleInteract({ type: 'submit_symbols', sequence: this.selectedSymbols });
      if (res?.solved) {
        document.getElementById('symbol-modal').classList.remove('active');
      }
    });

    // Elevator Floor Selector Modal
    document.querySelectorAll('[data-elev-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const floor = Number(btn.dataset.elevFloor);
        this.network.selectElevatorFloor(floor);
        document.getElementById('elevator-modal').classList.remove('active');
        if (this.onResume) this.onResume();
      });
    });

    // Pause Menu
    document.getElementById('btn-resume').addEventListener('click', () => {
      document.getElementById('pause-modal').classList.remove('active');
      if (this.onResume) this.onResume();
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      document.getElementById('settings-modal').classList.add('active');
    });
    document.getElementById('btn-pause-hint').addEventListener('click', () => {
      this.network.puzzleInteract({ type: 'request_hint' });
      document.getElementById('pause-modal').classList.remove('active');
      if (this.onResume) this.onResume();
    });
    document.getElementById('btn-pause-leave').addEventListener('click', () => {
      document.getElementById('pause-modal').classList.remove('active');
      if (this.onLeaveMatch) this.onLeaveMatch();
    });
  }

  _updateSymbolText() {
    document.getElementById('symbol-selected').textContent =
      this.selectedSymbols.length ? `Selected: ${this.selectedSymbols.join(' → ')}` : 'Selected: None';
  }

  show() {
    this.root.classList.remove('hidden');
    this.chatLogEl.innerHTML = '';
    this.batteryBar?.closest('.stat-bar')?.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
    this.toggleChat(false);
    document.getElementById('keypad-modal').classList.remove('active');
    document.getElementById('symbol-modal').classList.remove('active');
    document.getElementById('container-modal').classList.remove('active');
    document.getElementById('inventory-modal').classList.remove('active');
    document.getElementById('mission-modal').classList.remove('active');
    document.getElementById('journal-modal').classList.remove('active');
    document.getElementById('elevator-modal').classList.remove('active');
    document.getElementById('pause-modal').classList.remove('active');
  }

  toggleChat(force) {
    this.chatOpen = typeof force === 'boolean' ? force : !this.chatOpen;
    this.chatWrap.classList.toggle('hidden', !this.chatOpen);
    if (this.chatOpen) {
      document.exitPointerLock?.();
      this.chatInput.focus();
    }
  }

  openKeypadModal() {
    document.exitPointerLock?.();
    document.getElementById('keypad-input').value = '';
    document.getElementById('keypad-modal').classList.add('active');
  }

  openSymbolModal() {
    document.exitPointerLock?.();
    this.selectedSymbols = [];
    this._updateSymbolText();
    document.getElementById('symbol-modal').classList.add('active');
  }

  openContainerModal(item) {
    document.exitPointerLock?.();
    const modal = document.getElementById('container-modal');
    const isBox = item.containerType === 'box';
    document.getElementById('container-modal-title').textContent = isBox ? 'INSIDE SUPPLY BOX' : 'INSIDE DRAWER';
    document.getElementById('container-modal-desc').textContent = `Room: ${item.room || 'Hospital'} — Select an item to collect:`;

    const list = document.getElementById('container-modal-items');
    list.innerHTML = '';

    const niceName = item.type.replace(/_/g, ' ').toUpperCase();
    const imgUrl = getItemImageUrl(item.type);

    const card = document.createElement('div');
    card.className = 'inv-page-card';
    card.style.margin = '0 auto';
    card.style.minWidth = '220px';
    card.innerHTML = `
      ${imgUrl ? `<img class="inv-page-img" style="width:96px; height:96px;" src="${imgUrl}" alt="${niceName}" />` : ''}
      <div class="inv-page-title">${niceName}</div>
      <div class="inv-page-sub">${item.clueText ? item.clueText : 'Found inside container'}</div>
    `;

    const btn = document.createElement('button');
    btn.className = 'menu-btn primary';
    btn.style.width = '100%';
    btn.textContent = `TAKE ${niceName}`;
    btn.addEventListener('click', () => {
      this.network.collectItem(item.id);
      modal.classList.remove('active');
      if (this.onResume) this.onResume();
    });
    card.appendChild(btn);
    list.appendChild(card);

    modal.classList.add('active');
  }

  toggleInventory(state, localPlayerId) {
    const modal = document.getElementById('inventory-modal');
    if (modal.classList.contains('active')) {
      modal.classList.remove('active');
      if (this.onResume) this.onResume();
      return;
    }
    document.exitPointerLock?.();
    const grid = document.getElementById('inventory-page-grid');
    grid.innerHTML = '';

    const entries = [];
    const me = state?.players?.find((p) => p.id === localPlayerId);

    // 1. Carried Utility Supplies
    (me?.inventory || []).forEach((itemType, slotIdx) => {
      entries.push({
        type: itemType,
        title: itemType.replace(/_/g, ' ').toUpperCase(),
        sub: itemType === 'battery' ? 'Recharges Flashlight to 100%' : itemType === 'medkit' ? 'Restores +50 Health' : 'Carried Item',
        actionLabel: itemType === 'battery' || itemType === 'medkit' ? 'USE' : 'DROP',
        onAction: () => {
          this.network.useItem(slotIdx);
          modal.classList.remove('active');
          if (this.onResume) this.onResume();
        }
      });
    });

    // 2. Collected Cursed Keys
    const ms = state?.missionState;
    [
      { k: 'key_whispers', name: 'Key of Whispers', tint: '#38bdf8' },
      { k: 'key_shadows', name: 'Key of Shadows', tint: '#a855f7' },
      { k: 'key_souls', name: 'Key of Souls', tint: '#f59e0b' }
    ].forEach(({ k, name, tint }) => {
      if (ms?.keys?.[k] === 'Collected') {
        entries.push({
          type: 'escape_key',
          tint,
          isKey: true,
          title: name,
          sub: 'Unlocks 1 Main Gate Seal'
        });
      }
    });

    // 3. Collected Mission Items & Relics
    (ms?.missions || []).forEach((m) => {
      if (m.itemsCollected > 0 && m.requiredItemType) {
        entries.push({
          type: m.requiredItemType,
          title: `${m.requiredItemType.replace(/_/g, ' ').toUpperCase()} (x${m.itemsCollected}/${m.requiredItemCount})`,
          sub: `For: ${m.name}`
        });
      }
    });

    if (entries.length === 0) {
      grid.innerHTML = '<p class="subtitle" style="grid-column: 1 / -1; text-align:center;">Your inventory is empty. Search Drawers & Supply Boxes [E] to collect items.</p>';
    } else {
      entries.forEach((ent) => {
        const card = document.createElement('div');
        card.className = `inv-page-card ${ent.isKey ? 'key-card' : ''}`;
        const imgUrl = getItemImageUrl(ent.type, ent.tint || null);
        card.innerHTML = `
          ${imgUrl ? `<img class="inv-page-img" src="${imgUrl}" alt="${ent.title}" />` : ''}
          <div class="inv-page-title">${ent.title}</div>
          <div class="inv-page-sub">${ent.sub}</div>
        `;
        if (ent.actionLabel && ent.onAction) {
          const btn = document.createElement('button');
          btn.className = 'small-btn';
          btn.textContent = ent.actionLabel;
          btn.addEventListener('click', ent.onAction);
          card.appendChild(btn);
        }
        grid.appendChild(card);
      });
    }

    modal.classList.add('active');
  }

  openElevatorModal() {
    document.exitPointerLock?.();
    document.getElementById('elevator-modal').classList.add('active');
  }

  toggleJournal(missionState) {
    const modal = document.getElementById('journal-modal');
    if (modal.classList.contains('active')) {
      modal.classList.remove('active');
      if (this.onResume) this.onResume();
      return;
    }
    document.exitPointerLock?.();
    if (missionState) {
      document.getElementById('journal-seed').textContent = `SEED: ${missionState.seed}`;
      const keysEl = document.getElementById('journal-keys');
      keysEl.innerHTML = [
        { k: 'key_whispers', label: 'Key of Whispers', tint: '#38bdf8' },
        { k: 'key_shadows', label: 'Key of Shadows', tint: '#a855f7' },
        { k: 'key_souls', label: 'Key of Souls', tint: '#f59e0b' }
      ].map(({ k, label, tint }) => {
        const st = missionState.keys?.[k] || 'Locked';
        const kImg = getItemImageUrl('escape_key', tint);
        return `<span class="journal-key-badge ${st === 'Collected' ? 'collected' : ''}" style="display:inline-flex;align-items:center;gap:6px;">
          ${kImg ? `<img src="${kImg}" style="width:22px;height:22px;object-fit:contain;" alt="${label}" />` : ''}
          ${label}: ${st}
        </span>`;
      }).join('');

      const listEl = document.getElementById('journal-missions');
      listEl.innerHTML = (missionState.missions || []).map((m) => {
        const reqImg = m.requiredItemType ? getItemImageUrl(m.requiredItemType) : '';
        return `
        <div class="journal-card">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            ${reqImg ? `<img src="${reqImg}" style="width:34px;height:34px;object-fit:contain;background:rgba(0,0,0,0.4);border-radius:4px;padding:2px;" alt="" />` : ''}
            <h4 style="margin:0;">${m.name} (${m.keyName})</h4>
          </div>
          <p>${m.description}</p>
          <ul>
            ${m.objectives.map((o) => `<li>${o.completed ? '[✓]' : '[ ]'} ${o.title}</li>`).join('')}
          </ul>
          ${m.discoveredClues.map((c) => `<div class="journal-clue">${c}</div>`).join('')}
        </div>`;
      }).join('');
    }
    modal.classList.add('active');
  }

  openMissionModal(mission, which = 'A') {
    document.exitPointerLock?.();
    const modal = document.getElementById('mission-modal');
    const stationName = which === 'B' && mission.stationBLabel ? mission.stationBLabel : mission.stationLabel;
    document.getElementById('mission-modal-title').textContent = `${mission.name} — ${stationName}`;
    document.getElementById('mission-modal-desc').textContent = `Reward inside: ${mission.keyName}`;
    const body = document.getElementById('mission-modal-body');
    const submitBtn = document.getElementById('btn-mission-submit');
    body.innerHTML = '';

    const hasAllItems = (mission.requiredItemCount || 0) === 0 || (mission.itemsCollected || 0) >= mission.requiredItemCount;
    const itemName = mission.requiredItemType ? mission.requiredItemType.replace(/_/g, ' ').toUpperCase() : 'ITEMS';
    const keyTint = mission.category === 'whispers' ? '#38bdf8' : mission.category === 'shadows' ? '#a855f7' : '#f59e0b';
    const keyImg = getItemImageUrl('escape_key', keyTint);
    const reqImg = mission.requiredItemType ? getItemImageUrl(mission.requiredItemType) : '';

    // Checklist & Discovered Clues (Always visible with Object Images)
    const checklist = document.createElement('div');
    checklist.className = 'au-checklist';
    checklist.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        ${keyImg ? `<img src="${keyImg}" style="width:42px;height:42px;object-fit:contain;background:rgba(0,0,0,0.45);border-radius:6px;padding:3px;" alt="${mission.keyName}" />` : ''}
        <div>
          <div><strong>Reliquary Status:</strong> ${hasAllItems ? '<span class="au-req-ok">READY TO UNLOCK</span>' : '<span class="au-req-missing">LOCKED — FIND ALL ITEMS FIRST</span>'}</div>
          ${mission.requiredItemCount > 0 ? `<div style="display:flex;align-items:center;gap:6px;margin-top:2px;">${reqImg ? `<img src="${reqImg}" style="width:20px;height:20px;object-fit:contain;" alt="" />` : ''}Required ${itemName}: <span class="${hasAllItems ? 'au-req-ok' : 'au-req-missing'}">${mission.itemsCollected || 0} / ${mission.requiredItemCount}</span></div>` : ''}
        </div>
      </div>
      ${(mission.discoveredClues || []).map((c) => `<div class="journal-clue">• ${c}</div>`).join('')}
    `;
    body.appendChild(checklist);

    if (!hasAllItems) {
      const lockMsg = document.createElement('div');
      lockMsg.className = 'au-panel';
      lockMsg.innerHTML = `<p style="text-align:center; color:#f87171; margin:8px 0;">Search Drawers & Supply Boxes around the hospital for the remaining ${mission.requiredItemCount - (mission.itemsCollected || 0)} ${itemName} to unlock this mechanism.</p>`;
      body.appendChild(lockMsg);
      submitBtn.style.display = 'none';
      modal.classList.add('active');
      return;
    }

    const panel = document.createElement('div');
    panel.className = 'au-panel';
    body.appendChild(panel);
    submitBtn.style.display = 'inline-block';
    submitBtn.textContent = 'UNLOCK & TAKE KEY';
    submitBtn.disabled = false;

    let getAnswer = () => '';

    if (mission.puzzleType === 'code') {
      let codeVal = '';
      const led = document.createElement('div');
      led.className = 'au-led';
      led.textContent = '___';
      const grid = document.createElement('div');
      grid.className = 'au-keypad-grid';
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'].forEach((k) => {
        const b = document.createElement('button');
        b.className = 'au-key-btn';
        b.textContent = k;
        b.addEventListener('click', () => {
          if (k === 'CLR') codeVal = '';
          else if (k === 'DEL') codeVal = codeVal.slice(0, -1);
          else if (codeVal.length < 3) codeVal += k;
          led.textContent = codeVal.padEnd(3, '_');
        });
        grid.appendChild(b);
      });
      panel.append(led, grid);
      getAnswer = () => codeVal;
    } else if (mission.puzzleType === 'sequence') {
      const selected = [];
      const led = document.createElement('div');
      led.className = 'au-led';
      led.style.fontSize = '0.95rem';
      led.style.letterSpacing = '0.08em';
      led.textContent = 'PRESS IN ORDER';
      const btnGrid = document.createElement('div');
      btnGrid.className = 'symbol-buttons';
      (mission.sequencePool || []).forEach((item) => {
        const b = document.createElement('button');
        b.className = 'au-key-btn';
        b.style.fontSize = '0.85rem';
        b.textContent = item;
        b.addEventListener('click', () => {
          if (selected.length < (mission.sequenceLength || 3)) {
            selected.push(item);
            led.textContent = selected.join(' → ');
          }
        });
        btnGrid.appendChild(b);
      });
      const clr = document.createElement('button');
      clr.className = 'small-btn';
      clr.textContent = 'RESET SEQUENCE';
      clr.style.marginTop = '8px';
      clr.addEventListener('click', () => {
        selected.length = 0;
        led.textContent = 'PRESS IN ORDER';
      });
      panel.append(led, btnGrid, clr);
      getAnswer = () => [...selected];
    } else if (mission.puzzleType === 'culprit') {
      let chosen = '';
      const led = document.createElement('div');
      led.className = 'au-led';
      led.style.fontSize = '0.95rem';
      led.style.letterSpacing = '0.06em';
      led.textContent = 'SELECT CULPRIT';
      const btnGrid = document.createElement('div');
      btnGrid.className = 'symbol-buttons';
      (mission.culpritPool || []).forEach((name) => {
        const b = document.createElement('button');
        b.className = 'au-key-btn';
        b.style.fontSize = '0.85rem';
        b.textContent = name;
        b.addEventListener('click', () => {
          chosen = name;
          led.textContent = `ACCUSED: ${name}`;
        });
        btnGrid.appendChild(b);
      });
      panel.append(led, btnGrid);
      getAnswer = () => chosen;
    } else if (mission.puzzleType === 'install_items') {
      submitBtn.disabled = true;
      const count = mission.requiredItemCount || 3;
      const states = Array(count).fill(false);
      const hint = document.createElement('p');
      hint.style.textAlign = 'center';
      hint.textContent = `Flip all ${count} switches ON to power the reliquary:`;
      const row = document.createElement('div');
      row.className = 'au-switches';
      for (let i = 0; i < count; i++) {
        const sw = document.createElement('button');
        sw.className = 'au-switch';
        sw.innerHTML = `<span>#${i + 1}</span><span>OFF</span>`;
        sw.addEventListener('click', () => {
          states[i] = !states[i];
          sw.classList.toggle('on', states[i]);
          sw.innerHTML = `<span>#${i + 1}</span><span>${states[i] ? 'ON' : 'OFF'}</span>`;
          submitBtn.disabled = !states.every(Boolean);
        });
        row.appendChild(sw);
      }
      panel.append(hint, row);
    } else if (mission.puzzleType === 'stealth_darkness' || mission.puzzleType === 'stealth_crouch') {
      submitBtn.disabled = true;
      const reqText = mission.puzzleType === 'stealth_darkness'
        ? 'Hold button to attune (Flashlight must be OFF [F]):'
        : 'Hold button to attune (Must be Crouching [CTRL]):';
      const p = document.createElement('p');
      p.style.textAlign = 'center';
      p.textContent = reqText;
      const track = document.createElement('div');
      track.className = 'au-scan-track';
      const fill = document.createElement('div');
      fill.className = 'au-scan-fill';
      track.appendChild(fill);
      const holdBtn = document.createElement('button');
      holdBtn.className = 'menu-btn primary';
      holdBtn.style.width = '100%';
      holdBtn.textContent = 'HOLD TO CHANNEL';
      let pct = 0;
      let timer = null;
      const stopHold = () => { clearInterval(timer); timer = null; };
      holdBtn.addEventListener('mousedown', () => {
        if (timer) return;
        timer = setInterval(() => {
          pct = Math.min(100, pct + 5);
          fill.style.width = `${pct}%`;
          if (pct >= 100) {
            stopHold();
            holdBtn.textContent = 'ATTUNED — CLICK UNLOCK!';
            submitBtn.disabled = false;
          }
        }, 75);
      });
      holdBtn.addEventListener('mouseup', stopHold);
      holdBtn.addEventListener('mouseleave', stopHold);
      panel.append(p, track, holdBtn);
    } else {
      // coop_dual / coop_dual_items: Realistic Vertical Draggable Lever
      submitBtn.disabled = true;
      submitBtn.textContent = `ACTIVATE ${stationName.toUpperCase()}`;

      const box = document.createElement('div');
      box.className = 'au-lever-box';
      const p = document.createElement('p');
      p.style.textAlign = 'center';
      p.textContent = 'Grab and drag the lever handle all the way down:';

      const housing = document.createElement('div');
      housing.className = 'au-lever-housing';
      const slot = document.createElement('div');
      slot.className = 'au-lever-slot';
      const handle = document.createElement('div');
      handle.className = 'au-lever-handle';
      handle.textContent = 'PULL ▼';
      housing.append(slot, handle);

      const status = document.createElement('div');
      status.className = 'au-lever-status';
      status.textContent = '0% — LOCKED';

      const minTop = 12;
      const maxTop = 136;
      let dragging = false;

      const updateHandle = (clientY) => {
        const rect = housing.getBoundingClientRect();
        const relY = clientY - rect.top - 18;
        const clamped = Math.max(minTop, Math.min(maxTop, relY));
        const pct = Math.round(((clamped - minTop) / (maxTop - minTop)) * 100);
        handle.style.top = `${clamped}px`;
        if (pct >= 85) {
          handle.style.top = `${maxTop}px`;
          handle.classList.add('pulled');
          handle.textContent = 'PULLED ✓';
          status.textContent = '100% — ENGAGED!';
          status.style.color = '#4ade80';
          submitBtn.disabled = false;
        } else {
          handle.classList.remove('pulled');
          handle.textContent = 'PULL ▼';
          status.textContent = `${pct}% — KEEP PULLING`;
          status.style.color = '#fbbf24';
          submitBtn.disabled = true;
        }
      };

      handle.addEventListener('pointerdown', (e) => {
        dragging = true;
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (dragging) updateHandle(e.clientY);
      });
      const stopDrag = () => { dragging = false; };
      handle.addEventListener('pointerup', stopDrag);
      handle.addEventListener('pointercancel', stopDrag);

      box.append(p, housing, status);
      panel.appendChild(box);
    }

    submitBtn.onclick = async () => {
      const res = await this.network.missionInteract({
        missionId: mission.id,
        which,
        answer: getAnswer()
      });
      if (res?.solved || res?.ok) {
        modal.classList.remove('active');
        if (this.onResume) this.onResume();
      }
    };
    modal.classList.add('active');
  }

  openGateModal(missionState) {
    document.exitPointerLock?.();
    const modal = document.getElementById('mission-modal');
    document.getElementById('mission-modal-title').textContent = 'HOSPITAL MAIN GATE — 3 CURSED SEALS';
    document.getElementById('mission-modal-desc').textContent = 'Insert each Cursed Key to break its chain padlock.';
    const body = document.getElementById('mission-modal-body');
    const submitBtn = document.getElementById('btn-mission-submit');
    submitBtn.style.display = 'none';
    body.innerHTML = '';

    const panel = document.createElement('div');
    panel.className = 'au-panel';
    const row = document.createElement('div');
    row.className = 'au-switches';
    [
      { k: 'key_whispers', label: 'Whispers', tint: '#38bdf8' },
      { k: 'key_shadows', label: 'Shadows', tint: '#a855f7' },
      { k: 'key_souls', label: 'Souls', tint: '#f59e0b' }
    ].forEach(({ k, label, tint }) => {
      const hasKey = missionState?.keys?.[k] === 'Collected';
      const unlocked = Boolean(missionState?.gateLocks?.[k]);
      const kImg = getItemImageUrl('escape_key', tint);
      const btn = document.createElement('button');
      btn.className = `au-switch ${unlocked ? 'on' : ''}`;
      btn.style.width = '115px';
      btn.style.height = '112px';
      btn.innerHTML = `${kImg ? `<img src="${kImg}" style="width:36px;height:36px;object-fit:contain;" alt="${label}" />` : ''}<span>${label}</span><span>${unlocked ? 'OPEN' : hasKey ? 'USE KEY' : 'LOCKED'}</span>`;
      btn.disabled = unlocked || !hasKey;
      btn.addEventListener('click', () => {
        this.network.toggleDoor('door_main_exit');
        modal.classList.remove('active');
        if (this.onResume) this.onResume();
      });
      row.appendChild(btn);
    });
    panel.appendChild(row);
    body.appendChild(panel);
    modal.classList.add('active');
  }

  openPauseModal() {
    document.exitPointerLock?.();
    document.getElementById('pause-modal').classList.add('active');
  }

  hasModalOpen() {
    return (
      document.getElementById('keypad-modal').classList.contains('active') ||
      document.getElementById('symbol-modal').classList.contains('active') ||
      document.getElementById('container-modal').classList.contains('active') ||
      document.getElementById('inventory-modal').classList.contains('active') ||
      document.getElementById('mission-modal').classList.contains('active') ||
      document.getElementById('journal-modal').classList.contains('active') ||
      document.getElementById('elevator-modal').classList.contains('active') ||
      document.getElementById('pause-modal').classList.contains('active') ||
      document.getElementById('settings-modal').classList.contains('active')
    );
  }

  setPrompt(text) {
    if (!text) {
      this.promptEl.classList.add('hidden');
    } else {
      this.promptEl.textContent = text;
      this.promptEl.classList.remove('hidden');
    }
  }

  notify(text) {
    this.notifyEl.textContent = text;
    this.notifyEl.classList.remove('hidden');
    clearTimeout(this.notifyTimeout);
    this.notifyTimeout = setTimeout(() => {
      this.notifyEl.classList.add('hidden');
    }, 4500);
  }

  appendChat(msg) {
    const line = document.createElement('div');
    line.textContent = msg.senderName ? `${msg.senderName}: ${msg.text}` : `[!] ${msg.text}`;
    this.chatLogEl.appendChild(line);
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  setVoiceStatus(text) {
    this.voiceStatusEl.textContent = text;
  }

  update(state, localPlayerId, localStamina, localBattery, localPos, localYaw) {
    if (localPos) {
      this.minimap.render(localPos, localYaw || 0, state, localPlayerId);
    }
    this.timerEl.style.display = 'none';

    const keys = state.teamInventory?.keys ?? 0;
    const ms = state.missionState;
    if (keys >= 3) {
      const locksOpened = Object.values(ms?.gateLocks || {}).filter(Boolean).length;
      this.objectiveEl.textContent = `THE LAST EXIT: Break all 3 Gate Seals (${locksOpened}/3) on Floor 1 & Escape!`;
    } else if (ms?.missions) {
      const activeM = ms.missions.find((m) => !m.solved);
      const nextObj = activeM?.objectives?.find((o) => !o.completed)?.title || 'Complete missions';
      const w = ms.keys?.key_whispers === 'Collected' ? '✓' : '○';
      const s = ms.keys?.key_shadows === 'Collected' ? '✓' : '○';
      const c = ms.keys?.key_souls === 'Collected' ? '✓' : '○';
      this.objectiveEl.textContent = `Keys (${keys}/3): [Whispers ${w} | Shadows ${s} | Souls ${c}] • ${activeM ? `${activeM.name}: ${nextObj}` : ''} [I: Inventory • J: Journal]`;
    } else {
      this.objectiveEl.textContent = `THE THREE CURSED KEYS: ${keys}/3 Collected`;
    }

    const me = state.players.find((p) => p.id === localPlayerId);
    if (me) {
      this.roomEl.textContent = me.hiding ? `${me.room} (Hiding)` : me.room;
      this.healthBar.style.width = `${me.health}%`;
      this.staminaBar.style.width = `${localStamina}%`;
      this.batteryBar.style.width = `${localBattery}%`;

      this.inventoryEl.innerHTML = '';
      for (let i = 0; i < 4; i++) {
        const item = me.inventory[i];
        const slot = document.createElement('div');
        slot.className = 'inv-slot';
        const imgUrl = item ? getItemImageUrl(item) : '';
        slot.innerHTML = `<strong>[${i + 1}]</strong>${imgUrl ? `<img src="${imgUrl}" style="width:24px;height:24px;object-fit:contain;" alt="${item}" />` : `<span>Empty</span>`}`;
        this.inventoryEl.appendChild(slot);
      }
    }

    // Teammates
    this.teammatesEl.innerHTML = '';
    state.players.forEach((p) => {
      if (p.id === localPlayerId) return;
      const row = document.createElement('div');
      row.className = `teammate-row ${p.incapacitated ? 'down' : p.escaped ? 'escaped' : ''}`;
      const status = p.escaped ? 'ESCAPED' : p.incapacitated ? 'DOWN!' : `${p.health} HP`;
      row.textContent = `${p.name} (${p.room}) — ${status}`;
      this.teammatesEl.appendChild(row);
    });

    // Revival bar
    const revProgress = state.revivals && Object.values(state.revivals)[0];
    if (revProgress > 0) {
      this.reviveBar.classList.remove('hidden');
      this.reviveFill.style.width = `${Math.round(revProgress * 100)}%`;
    } else {
      this.reviveBar.classList.add('hidden');
    }
  }

  showMatchEnd(data, isHost) {
    this.hide();
    const title = document.getElementById('end-title');
    const sub = document.getElementById('end-subtitle');
    const sum = document.getElementById('end-summary');

    if (data.result === 'PERFECT_WIN') {
      title.textContent = 'PERFECT ESCAPE';
      sub.textContent = 'EVERY SOUL HAS ESCAPED.';
    } else if (data.result === 'WIN') {
      title.textContent = 'PARTIAL ESCAPE';
      sub.textContent = 'NOT EVERYONE MADE IT OUT.';
    } else {
      title.textContent = 'FAILED ESCAPE';
      sub.textContent = 'THE MANSION CLAIMS ANOTHER NIGHT.';
    }

    const remMins = Math.floor((data.timeRemaining || 0) / 60);
    const remSecs = (data.timeRemaining || 0) % 60;
    sum.innerHTML = `
      <p><strong>Escaped:</strong> ${data.playersEscaped ?? 0} &nbsp;|&nbsp; <strong>Eliminated:</strong> ${data.playersEliminated ?? 0} &nbsp;|&nbsp; <strong>Time Remaining:</strong> ${remMins}m ${remSecs}s</p>
      <p><strong>Keys:</strong> ${data.keysCollected}/3 &nbsp;|&nbsp; <strong>Puzzles:</strong> ${data.puzzlesCompleted ?? 0}/3 &nbsp;|&nbsp; <strong>Revivals:</strong> ${data.teamRevivals ?? 0} &nbsp;|&nbsp; <strong>Seed:</strong> ${data.missionSeed ?? '-'}</p>
      <ul style="margin-top:8px; padding-left:18px;">
        ${data.players.map((p) => `<li>${p.name}: ${p.escaped ? 'Escaped' : p.incapacitated ? 'Incapacitated' : 'Trapped'}</li>`).join('')}
      </ul>
    `;

    document.getElementById('btn-return-lobby').style.display = isHost ? 'inline-block' : 'none';
    document.getElementById('end-modal').classList.add('active');
  }
}
