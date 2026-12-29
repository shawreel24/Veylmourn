import * as THREE from 'three';
import { GAME_CONFIG } from '@shared/constants.js';
import { CLOSETS, DOORS, ELEVATOR, FLOOR_Y_LEVELS, PUZZLE_STATIONS, isInsideElevator } from '@shared/mansionLayout.js';
import { AudioManager } from './audio/AudioManager.js';
import { GhostEntity } from './entities/GhostEntity.js';
import { RemotePlayer } from './entities/RemotePlayer.js';
import { NetworkClient } from './networking/NetworkClient.js';
import { VoiceChat } from './networking/VoiceChat.js';
import { FirstPersonController } from './player/FirstPersonController.js';
import { HUD } from './ui/HUD.js';
import { MenuUI } from './ui/MenuUI.js';
import { MansionBuilder } from './world/MansionBuilder.js';
import { buildContainerMesh, buildItemMesh, buildMissionStationMesh } from './world/HighPolyModels.js';

class VeylmournGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090c12);
    this.scene.fog = new THREE.FogExp2(0x090c12, 0.036);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    this.scene.add(new THREE.AmbientLight(0x525e70, 0.3));
    this.scene.add(new THREE.HemisphereLight(0x64748b, 0x18202c, 0.22));

    this.audio = new AudioManager();
    this.network = new NetworkClient();
    this.voice = new VoiceChat(this.network);

    this.mansion = new MansionBuilder(this.scene);
    this.controller = new FirstPersonController(this.camera, this.scene, this.canvas, this.audio);
    this.ghost = new GhostEntity(this.scene);

    this.remotePlayers = new Map();
    this.itemMeshes = new Map();
    this.containerMeshes = new Map();
    this.stationMeshes = new Map();
    this.latestState = null;
    this.inMatch = false;
    this.currentInteractable = null;
    this.revivingTargetId = null;
    this.lastSendTime = 0;
    this.wasElevatorMoving = false;

    this.menuUI = new MenuUI({
      network: this.network,
      audio: this.audio,
      onSettingsChange: (s) => this._applySettings(s),
      onReturnToMenu: () => this._exitMatchToMenu()
    });

    this.hud = new HUD({
      network: this.network,
      onResume: () => this.controller.requestPointerLock(),
      onLeaveMatch: () => {
        this.network.leaveRoom();
        this._exitMatchToMenu();
        this.menuUI.showMainMenu();
      }
    });

    this.voice.onStatusChange = (txt) => this.hud.setVoiceStatus(txt);

    this._init();
  }

  _init() {
    this.menuUI.setLoadingProgress(30, 'Building Veylmourn Mansion...');
    this.mansion.buildMenuBackdrop();
    this.mansion.buildMansion(this.menuUI.settings.graphics);
    this.mansion.setMode('menu');
    this._applySettings(this.menuUI.settings);

    this.menuUI.setLoadingProgress(70, 'Connecting to Multiplayer Server...');
    this.network.connect();
    this._bindNetworkEvents();
    this._bindGameplayInput();
    this._bindMobileControls();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.menuUI.setLoadingProgress(100, 'Ready');
    this.clock = new THREE.Clock();
    this._loop();
  }

  _applySettings(settings) {
    this.controller.sensitivity = settings.sensitivity;
    const q = settings.graphics;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.controller.flashlight.castShadow = q === 'high' || q === 'ultra';
    this.mansion.applyGraphicsQuality(q);
    const dpr = q === 'low' ? 0.8 : q === 'medium' ? 1.0 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
  }

  _bindNetworkEvents() {
    this.network.on('lobby_updated', (lobby) => {
      this.menuUI.updateLobby(lobby);
    });

    this.network.on('match_started', (state) => {
      this._enterMatch(state);
    });

    this.network.on('game_state', (state) => {
      this.latestState = state;
      this._syncEntities(state);
    });

    this.network.on('door_updated', ({ doorId, open, locked }) => {
      if (this.latestState?.doors?.[doorId]) {
        this.latestState.doors[doorId].open = open;
        this.latestState.doors[doorId].locked = locked;
      }
      this.mansion.updateDoor(doorId, open, locked);
      this.audio.playDoor(open);
    });

    this.network.on('room_lights_updated', (roomLights) => {
      if (this.latestState) {
        this.latestState.roomLights = roomLights;
      }
      this.audio.playLightSwitch();
    });

    this.network.on('items_updated', (items) => {
      this._syncItems(items);
    });

    this.network.on('puzzle_feedback', (res) => {
      this.hud.notify(res.message);
      this.audio.playPuzzle(res.ok);
    });

    this.network.on('player_attacked', ({ playerId, incapacitated }) => {
      if (playerId === this.network.playerId) {
        this.controller.incapacitated = incapacitated;
        this.audio.playGhostWhisper();
        this.hud.notify(incapacitated ? 'YOU ARE INCAPACITATED! Wait for a teammate to revive you.' : 'The entity struck you!');
      }
    });

    this.network.on('player_item_effect', ({ type, battery }) => {
      if (type === 'battery') this.controller.battery = battery;
    });

    this.network.on('match_ended', (data) => {
      this.inMatch = false;
      document.exitPointerLock?.();
      this.voice.cleanup();
      this.audio.playMatchEnd(data.result !== 'LOSE');
      const isHost = this.menuUI.currentLobby?.hostId === this.network.playerId;
      this.hud.showMatchEnd(data, isHost);
    });

    this.network.on('returned_to_lobby', (lobby) => {
      this._exitMatchToMenu();
      this.menuUI.showLobby(lobby);
    });

    this.network.on('chat_message', (msg) => {
      if (this.inMatch) this.hud.appendChat(msg);
      else this.menuUI.appendLobbyChat(msg);
    });

    this.network.on('system_message', (msg) => {
      if (this.inMatch) {
        this.hud.appendChat({ text: msg.text });
        this.hud.notify(msg.text);
      } else {
        this.menuUI.appendLobbyChat({ text: msg.text });
      }
    });

    this.network.on('supernatural_event', ({ type }) => {
      if (type === 'whisper') {
        this.audio.playGhostWhisper();
      }
      this.hud.notify('A cold chill runs down your spine...');
    });

    this.network.on('webrtc_signal', ({ fromId, signal }) => {
      this.voice.handleSignal(fromId, signal);
    });
  }

  _enterMatch(state) {
    this.audio.init();
    this.latestState = state;
    this.inMatch = true;
    this.menuUI.hideAllMenus();
    this.mansion.setMode('game');
    this.ghost.setVisible(true);
    this.hud.show();

    const me = state.players.find((p) => p.id === this.network.playerId);
    if (me) {
      this.controller.spawn(me.x, me.y, me.z);
    }
    this.controller.setCosmeticFlashlight(this.menuUI.profile.equipped.flashlight);
    this._syncItems(state.puzzleState.items);
    this._syncMissionStations(state.missionState);
    Object.entries(state.doors).forEach(([id, st]) => this.mansion.updateDoor(id, st.open, st.locked));

    this.canvas.addEventListener('click', () => {
      if (this.inMatch && !this.hud.hasModalOpen() && !this.hud.chatOpen) {
        this.controller.requestPointerLock();
      }
    });
    this.controller.requestPointerLock();
  }

  _exitMatchToMenu() {
    this.inMatch = false;
    this.ghost.setVisible(false);
    this.hud.hide();
    this.mansion.setMode('menu');
    this.voice.cleanup();
    for (const rp of this.remotePlayers.values()) rp.dispose();
    this.remotePlayers.clear();
    for (const m of this.itemMeshes.values()) this.scene.remove(m);
    this.itemMeshes.clear();
    for (const c of this.containerMeshes.values()) this.scene.remove(c);
    this.containerMeshes.clear();
    for (const s of this.stationMeshes.values()) this.scene.remove(s);
    this.stationMeshes.clear();
  }

  _bindMobileControls() {
    const mobileRoot = document.getElementById('mobile-controls');
    if (!mobileRoot || !this.controller.isTouchDevice) return;
    mobileRoot.classList.remove('hidden');

    // Left Virtual Joystick
    const joy = document.getElementById('mobile-joystick');
    const stick = document.getElementById('mobile-stick');
    let joyTouchId = null;
    const maxDist = 42;

    const updateStick = (clientX, clientY) => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      stick.style.transform = `translate(${dx}px, ${dy}px)`;
      this.controller.touchRight = dx / maxDist;
      this.controller.touchForward = -dy / maxDist;
      this.controller.touchSprint = dist > maxDist * 0.85;
    };

    joy.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      updateStick(t.clientX, t.clientY);
    }, { passive: false });

    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) updateStick(t.clientX, t.clientY);
      }
    }, { passive: false });

    const resetJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          stick.style.transform = 'translate(0px, 0px)';
          this.controller.touchRight = 0;
          this.controller.touchForward = 0;
          this.controller.touchSprint = false;
        }
      }
    };
    joy.addEventListener('touchend', resetJoy);
    joy.addEventListener('touchcancel', resetJoy);

    // Right-Half Touch Look
    const lookZone = document.getElementById('mobile-look-zone');
    let lookTouchId = null;
    let lastX = 0;
    let lastY = 0;

    lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lookTouchId = t.identifier;
      lastX = t.clientX;
      lastY = t.clientY;
    }, { passive: true });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) {
          this.controller.applyLookDelta(t.clientX - lastX, t.clientY - lastY);
          lastX = t.clientX;
          lastY = t.clientY;
        }
      }
    }, { passive: false });

    const resetLook = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) lookTouchId = null;
      }
    };
    lookZone.addEventListener('touchend', resetLook);
    lookZone.addEventListener('touchcancel', resetLook);

    // Mobile Action Buttons
    document.getElementById('m-btn-interact')?.addEventListener('click', () => this._handleInteract(true));
    document.getElementById('m-btn-torch')?.addEventListener('click', () => this.controller.toggleFlashlight());
    document.getElementById('m-btn-jump')?.addEventListener('click', () => this.controller.triggerJump());
    document.getElementById('m-btn-crouch')?.addEventListener('click', (e) => {
      this.controller.touchCrouch = !this.controller.touchCrouch;
      e.currentTarget.classList.toggle('active', this.controller.touchCrouch);
    });
    document.getElementById('m-btn-inv')?.addEventListener('click', () => this.hud.toggleInventory(this.latestState, this.network.playerId));
    document.getElementById('m-btn-journal')?.addEventListener('click', () => this.hud.toggleJournal(this.latestState?.missionState));
    document.getElementById('m-btn-pause')?.addEventListener('click', () => this.hud.openPauseModal());
  }

  _bindGameplayInput() {
    window.addEventListener('keydown', (e) => {
      if (!this.inMatch) return;
      if (this.hud.chatOpen) return;

      if (e.code === 'KeyF') {
        this.controller.toggleFlashlight();
      } else if (e.code === 'KeyE') {
        this._handleInteract(true);
      } else if (e.code === 'KeyH') {
        this.network.puzzleInteract({ type: 'request_hint' });
      } else if (e.code === 'KeyJ') {
        this.hud.toggleJournal(this.latestState?.missionState);
      } else if (e.code === 'KeyI') {
        this.hud.toggleInventory(this.latestState, this.network.playerId);
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.hud.toggleChat(true);
      } else if (e.code === 'KeyV') {
        const ids = this.latestState ? this.latestState.players.map((p) => p.id) : [];
        this.voice.toggleMic(ids);
      } else if (e.code === 'Escape') {
        const openModal = document.querySelector('.modal.active');
        if (openModal) {
          openModal.classList.remove('active');
          this.controller.requestPointerLock();
        } else {
          this.hud.openPauseModal();
        }
      } else if (e.code === 'Digit1' || e.code === 'Tab') {
        if (e.code === 'Tab') e.preventDefault();
        this.network.useItem(0);
      } else if (e.code === 'Digit2') {
        this.network.useItem(1);
      } else if (e.code === 'Digit3') {
        this.network.useItem(2);
      } else if (e.code === 'Digit4') {
        this.network.useItem(3);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (!this.inMatch) return;
      if (e.code === 'KeyE' && this.revivingTargetId) {
        this.network.attemptRevive(this.revivingTargetId, false);
        this.revivingTargetId = null;
      }
    });
  }

  async _handleInteract(pressed) {
    if (!pressed || !this.currentInteractable) return;
    const act = this.currentInteractable;

    if (act.kind === 'door') {
      const st = this.latestState?.doors?.[act.id];
      if (act.id === 'door_main_exit' && st?.locked) {
        this.hud.openGateModal(this.latestState?.missionState);
      } else {
        this.network.toggleDoor(act.id);
      }
    } else if (act.kind === 'closet') {
      const res = await this.network.toggleHide(act.id);
      if (res) {
        const closet = CLOSETS.find((c) => c.id === (res.closetId || act.id)) || null;
        this.controller.setHiding(res.hiding, closet);
        this.hud.notify(res.hiding ? 'Hiding inside locker. Look through the slats or press E to exit.' : 'Exited locker.');
      }
    } else if (act.kind === 'open_container') {
      this.network.openContainer(act.id);
      this.audio.playDoor();
      this.hud.openContainerModal(act.item);
    } else if (act.kind === 'item') {
      this.network.collectItem(act.id);
    } else if (act.kind === 'revive') {
      this.revivingTargetId = act.id;
      this.network.attemptRevive(act.id, true);
    } else if (act.kind === 'generator') {
      this.network.puzzleInteract({ type: 'generator' });
    } else if (act.kind === 'book') {
      this.network.puzzleInteract({ type: 'inspect_book', bookId: act.id });
    } else if (act.kind === 'keypad') {
      this.hud.openKeypadModal();
    } else if (act.kind === 'symbol_clue') {
      this.network.puzzleInteract({ type: 'inspect_symbol', clueId: act.id });
    } else if (act.kind === 'symbol_altar') {
      this.hud.openSymbolModal();
    } else if (act.kind === 'valve') {
      this.network.puzzleInteract({ type: 'activate_valve', which: act.which });
    } else if (act.kind === 'elevator_call') {
      this.network.selectElevatorFloor(act.floor);
    } else if (act.kind === 'elevator_panel') {
      this.hud.openElevatorModal();
    } else if (act.kind === 'mission_station') {
      this.hud.openMissionModal(act.mission, act.which || 'A');
    } else if (act.kind === 'light_switch') {
      this.network.toggleRoomLight(act.roomId);
    }
  }

  _findNearestInteractable() {
    if (!this.latestState) return null;
    if (this.controller.hiding) {
      return { kind: 'closet', id: 'exit', prompt: '[E] Exit Closet' };
    }

    const p = this.controller.position;
    let best = null;
    let bestDist = GAME_CONFIG.INTERACT_DISTANCE;

    const check = (x, y, z, data) => {
      const d = Math.hypot(p.x - x, p.y - y, p.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = data;
      }
    };

    // Incapacitated teammates
    for (const pl of this.latestState.players) {
      if (pl.id !== this.network.playerId && pl.incapacitated) {
        check(pl.x, pl.y, pl.z, { kind: 'revive', id: pl.id, prompt: `Hold [E] to Revive ${pl.name}` });
      }
    }

    // Items & Containers (Drawers / Supply Boxes)
    for (const item of this.latestState.puzzleState.items) {
      if (item.inContainer) {
        const label = item.containerType === 'box' ? 'Supply Box' : 'Drawer';
        check(item.x, item.y, item.z, {
          kind: 'open_container',
          id: item.id,
          item,
          prompt: `[E] View Inside ${label}`
        });
      } else {
        check(item.x, item.y, item.z, { kind: 'item', id: item.id, prompt: `[E] Pick up ${item.type.toUpperCase()}` });
      }
    }

    // Doors & Room Light Switches
    for (const d of DOORS) {
      const st = this.latestState.doors[d.id];
      const action = d.isExit && st?.locked
        ? 'Unlock Chained Main Gate (3 Keys)'
        : st?.open
        ? `Close ${d.label}`
        : `Open ${d.label}`;
      check(d.x, d.y + 1.2, d.z, { kind: 'door', id: d.id, prompt: `[E] ${action}` });

      if (!d.isExit) {
        const roomId = d.id.replace('door_', '');
        const swX = d.x + (d.x < 0 ? -0.27 : 0.27);
        const swZ = d.z + 1.45;
        const isOn = this.latestState.roomLights?.[roomId] !== false;
        check(swX, d.y + 1.35, swZ, {
          kind: 'light_switch',
          roomId,
          prompt: `[E] Turn ${isOn ? 'OFF' : 'ON'} Room Light`
        });
      }
    }

    // Lockers / Closets
    for (const c of CLOSETS) {
      check(c.x, c.y + 1.0, c.z, { kind: 'closet', id: c.id, prompt: '[E] Hide in Locker' });
    }

    // Active Randomized Mission Stations (3 Keys)
    if (this.latestState.missionState?.missions) {
      for (const m of this.latestState.missionState.missions) {
        if (m.solved) continue;
        check(m.station.x, m.station.y + 1.0, m.station.z, {
          kind: 'mission_station',
          mission: m,
          which: 'A',
          prompt: `[E] ${m.stationLabel} (${m.name})`
        });
        if (m.stationB) {
          check(m.stationB.x, m.stationB.y + 1.0, m.stationB.z, {
            kind: 'mission_station',
            mission: m,
            which: 'B',
            prompt: `[E] ${m.stationBLabel} (${m.name})`
          });
        }
      }
    }

    // Elevator Call Buttons (one per floor)
    FLOOR_Y_LEVELS.forEach((fy, idx) => {
      check(ELEVATOR.callButtonX, fy + 1.2, ELEVATOR.callButtonZ, {
        kind: 'elevator_call',
        floor: idx,
        prompt: `[E] Call Elevator (Floor ${idx + 1})`
      });
    });

    // Elevator Interior Floor Panel
    if (isInsideElevator(p.x, p.z) && this.latestState.elevator) {
      check(ELEVATOR.panelX, this.latestState.elevator.y + 1.2, ELEVATOR.panelZ, {
        kind: 'elevator_panel',
        prompt: '[E] Select Elevator Floor (1 / 2 / 3)'
      });
    }

    return best;
  }

  _syncItems(items) {
    const activeIds = new Set(items.map((i) => i.id));
    for (const [id, mesh] of this.itemMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.itemMeshes.delete(id);
      }
    }
    // Keep drawers & supply boxes permanently in the room even after their item is taken
    items.forEach((item) => {
      if (item.inContainer) {
        let cMesh = this.containerMeshes.get(item.id);
        if (!cMesh) {
          cMesh = buildContainerMesh(item.containerType);
          cMesh.position.set(item.x, item.y - 0.35, item.z);
          this.scene.add(cMesh);
          this.containerMeshes.set(item.id, cMesh);
        }
        if (cMesh.userData.lidPivot) {
          cMesh.userData.lidPivot.rotation.x = item.containerOpened ? -Math.PI * 0.55 : 0;
        }
        if (cMesh.userData.topDrawer) {
          cMesh.userData.topDrawer.position.z = item.containerOpened ? 0.56 : 0.28;
        }
      }

      const showItem = !item.inContainer || item.containerOpened;
      if (showItem && !this.itemMeshes.has(item.id)) {
        const mesh = buildItemMesh(item.type);
        const yOffset = item.inContainer ? (item.containerType === 'box' ? 0.18 : 0.38) : 0;
        const zOffset = item.inContainer && item.containerType !== 'box' ? 0.36 : 0;
        mesh.position.set(item.x, item.y + yOffset, item.z + zOffset);
        this.scene.add(mesh);
        this.itemMeshes.set(item.id, mesh);
      }
    });
  }

  _syncMissionStations(missionState) {
    if (!missionState?.missions) return;
    missionState.missions.forEach((m) => {
      const addPedestal = (key, pos) => {
        if (!pos) return;
        let grp = this.stationMeshes.get(key);
        if (!grp) {
          grp = buildMissionStationMesh(m.category);
          grp.position.set(pos.x, pos.y, pos.z);
          this.scene.add(grp);
          this.stationMeshes.set(key, grp);
        }
        if (grp.userData.keyGroup) {
          grp.userData.keyGroup.visible = !m.solved;
        }
        if (grp.userData.glassCase) {
          grp.userData.glassCase.visible = !m.solved;
        }
      };
      addPedestal(`${m.id}_A`, m.station);
      if (m.stationB) addPedestal(`${m.id}_B`, m.stationB);
    });
  }

  _syncEntities(state) {
    if (state.ghost) {
      this.ghost.setVisible(true);
      this.ghost.sync(state.ghost);
    } else {
      this.ghost.setVisible(false);
    }
    this._syncMissionStations(state.missionState);

    const activeIds = new Set();
    state.players.forEach((p) => {
      if (p.id === this.network.playerId) {
        this.controller.incapacitated = p.incapacitated;
        this.controller.escaped = p.escaped;
        return;
      }
      activeIds.add(p.id);
      let rp = this.remotePlayers.get(p.id);
      if (!rp) {
        rp = new RemotePlayer(this.scene, p);
        this.remotePlayers.set(p.id, rp);
      }
      rp.sync(p);
    });

    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!activeIds.has(id)) {
        rp.dispose();
        this.remotePlayers.delete(id);
      }
    }

    this.voice.updateProximity(this.controller.position, state.players.filter((p) => p.id !== this.network.playerId));
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    if (!this.inMatch) {
      // Menu camera orbit
      this.camera.position.set(Math.sin(elapsed * 0.15) * 4, 3.2, 6);
      this.camera.lookAt(0, 5, -14);
      this.mansion.update(dt, elapsed);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const ghostPos = this.latestState?.ghost;
    const ghostDist = ghostPos
      ? Math.hypot(
          ghostPos.x - this.controller.position.x,
          ghostPos.y - this.controller.position.y,
          ghostPos.z - this.controller.position.z
        )
      : 99;

    const elev = this.latestState?.elevator || null;
    if (this.wasElevatorMoving && elev && !elev.moving) {
      this.audio.playElevatorDing();
    }
    this.wasElevatorMoving = Boolean(elev?.moving);

    this.controller.update(dt, this.latestState?.doors || {}, ghostDist, elev);
    this.audio.updateGhostProximity(ghostDist, ghostPos?.state === 'CHASE');

    this.mansion.update(dt, elapsed, ghostPos, this.controller.position, true, elev, this.latestState?.roomLights || null);
    this.ghost.update(dt, elapsed);
    for (const rp of this.remotePlayers.values()) rp.update(dt);

    // Rotate pickup items gently
    for (const m of this.itemMeshes.values()) m.rotation.y += dt * 1.6;

    // Interaction prompt
    this.currentInteractable = this._findNearestInteractable();
    this.hud.setPrompt(this.currentInteractable?.prompt || '');
    const mInteract = document.getElementById('m-btn-interact');
    if (mInteract) mInteract.classList.toggle('ready', Boolean(this.currentInteractable));

    // Update HUD & Minimap
    if (this.latestState) {
      this.hud.update(
        this.latestState,
        this.network.playerId,
        this.controller.stamina,
        this.controller.battery,
        this.controller.position,
        this.controller.yaw
      );
    }

    // Send player input at 20 Hz
    const now = performance.now();
    if (now - this.lastSendTime >= GAME_CONFIG.TICK_RATE_MS) {
      this.lastSendTime = now;
      this.network.sendInput({
        x: this.controller.position.x,
        y: this.controller.position.y,
        z: this.controller.position.z,
        rotY: this.controller.yaw,
        rotX: this.controller.pitch,
        flashlightOn: this.controller.flashlightOn,
        sprinting: this.controller.sprinting,
        crouching: this.controller.crouching,
        battery: this.controller.battery
      });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new VeylmournGame();
});
