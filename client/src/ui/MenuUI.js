import * as THREE from 'three';
import { AVATAR_OPTIONS, COSMETICS, DEFAULT_AVATAR, GAME_CONFIG, MAPS } from '@shared/constants.js';
import { buildAvatarMesh } from '../entities/AvatarBuilder.js';

export class MenuUI {
  constructor({ network, audio, onSettingsChange, onReturnToMenu }) {
    this.network = network;
    this.audio = audio;
    this.onSettingsChange = onSettingsChange;
    this.onReturnToMenu = onReturnToMenu;

    this.settings = this._loadSettings();
    this.profile = this._loadProfile();
    this.currentLobby = null;

    this._bindElements();
    this._applySettingsToInputs();
    this._renderShop();
  }

  _loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('veylmourn_settings') || '{}');
      return {
        masterVol: saved.masterVol ?? 0.7,
        sfxVol: saved.sfxVol ?? 0.8,
        sensitivity: saved.sensitivity ?? 1.0,
        graphics: saved.graphics ?? 'medium'
      };
    } catch {
      return { masterVol: 0.7, sfxVol: 0.8, sensitivity: 1.0, graphics: 'medium' };
    }
  }

  _saveSettings() {
    localStorage.setItem('veylmourn_settings', JSON.stringify(this.settings));
    this.audio.setVolumes(this.settings.masterVol, this.settings.sfxVol);
    if (this.onSettingsChange) this.onSettingsChange(this.settings);
  }

  _loadProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem('veylmourn_profile') || '{}');
      return {
        name: saved.name || 'Investigator',
        shards: saved.shards ?? 500,
        owned: saved.owned || ['classic', 'investigator', 'wave', 'candle'],
        equipped: saved.equipped || { flashlight: 'classic', outfit: 'investigator', emote: 'wave', decoration: 'candle', avatar: { ...DEFAULT_AVATAR } }
      };
    } catch {
      return {
        name: 'Investigator',
        shards: 500,
        owned: ['classic', 'investigator', 'wave', 'candle'],
        equipped: { flashlight: 'classic', outfit: 'investigator', emote: 'wave', decoration: 'candle', avatar: { ...DEFAULT_AVATAR } }
      };
    }
  }

  _saveProfile() {
    localStorage.setItem('veylmourn_profile', JSON.stringify(this.profile));
    const menuBal = document.getElementById('shard-balance-menu');
    if (menuBal) menuBal.textContent = `Soul Shards: ${this.profile.shards}`;
    const shopBal = document.getElementById('shop-balance');
    if (shopBal) shopBal.textContent = `Soul Shards: ${this.profile.shards}`;
  }

  _bindElements() {
    this.loadingScreen = document.getElementById('loading-screen');
    this.mainMenu = document.getElementById('main-menu');
    this.lobbyScreen = document.getElementById('lobby-screen');
    this.nameInput = document.getElementById('player-name-input');
    this.nameInput.value = this.profile.name;
    this.nameInput.addEventListener('input', () => {
      this.profile.name = this.nameInput.value.trim() || 'Investigator';
      this._saveProfile();
    });

    const menuBalInit = document.getElementById('shard-balance-menu');
    if (menuBalInit) menuBalInit.textContent = `Soul Shards: ${this.profile.shards}`;

    // Close modal buttons
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.remove('active');
      });
    });

    // Main Menu Buttons
    document.getElementById('btn-play-game').addEventListener('click', () => {
      this.audio.init();
      this.network.startSolo(this.profile.name, this.profile.equipped);
    });
    document.getElementById('btn-multiplayer').addEventListener('click', () => {
      document.getElementById('multiplayer-modal').classList.add('active');
    });
    document.getElementById('btn-avatar').addEventListener('click', () => {
      this._openAvatarModal();
    });
    document.getElementById('btn-avatar-random').addEventListener('click', () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
      this.profile.equipped.avatar = {
        skin: pick(AVATAR_OPTIONS.skinTones),
        hairStyle: pick(AVATAR_OPTIONS.hairStyles),
        hairColor: pick(AVATAR_OPTIONS.hairColors),
        outfit: pick(AVATAR_OPTIONS.outfits),
        pants: pick(AVATAR_OPTIONS.pantsColors),
        accessory: pick(AVATAR_OPTIONS.accessories)
      };
      this._saveProfile();
      this._renderAvatarControls();
      this._refreshAvatarPreview();
    });
    document.getElementById('btn-create-room').addEventListener('click', () => {
      document.getElementById('multiplayer-modal').classList.remove('active');
      this._handleCreateRoom();
    });
    document.getElementById('btn-join-room').addEventListener('click', () => {
      document.getElementById('multiplayer-modal').classList.remove('active');
      document.getElementById('join-error').textContent = '';
      document.getElementById('join-code-input').value = '';
      document.getElementById('join-modal').classList.add('active');
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
      document.getElementById('settings-modal').classList.add('active');
    });
    document.getElementById('btn-how-to-play').addEventListener('click', () => {
      document.getElementById('howto-modal').classList.add('active');
    });

    // Mobile Add to Home Screen Guide Sheet (Auto-shown on mobile Home, not a menu button)
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const isStandalone = window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches || window.navigator.standalone;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const installNowBtn = document.getElementById('btn-a2hs-install');
    const stepsEl = document.getElementById('a2hs-steps');
    const footerTip = document.getElementById('a2hs-footer-tip');
    let deferredPrompt = null;

    if (stepsEl) {
      const steps = isIOS
        ? [
            { title: 'Open in Safari', sub: "Make sure you're using the Safari browser", icon: '🧭' },
            { title: 'Tap the Share button', sub: 'Tap the Share icon (□↑) in the Safari toolbar', icon: '📤' },
            { title: 'Tap "Add to Home Screen"', sub: 'Scroll down in the share menu to find it', icon: '➕' },
            { title: 'Tap "Add" to confirm', sub: 'The VEYLMOURN icon will appear on your home screen', icon: '✅' }
          ]
        : [
            { title: 'Open in Chrome', sub: "Make sure you're using Chrome on Android", icon: '🌐' },
            { title: 'Tap the Menu (⋮) button', sub: 'Tap the 3 dots in the top-right corner', icon: '⋮' },
            { title: 'Tap "Add to Home screen"', sub: 'Or tap "Install app" in the browser menu', icon: '➕' },
            { title: 'Tap "Install" to confirm', sub: 'The VEYLMOURN icon will appear on your home screen', icon: '✅' }
          ];

      stepsEl.innerHTML = steps.map((s, idx) => `
        <div class="a2hs-step-card">
          <div class="a2hs-step-num">${idx + 1}</div>
          <div class="a2hs-step-text"><strong>${s.title}</strong><span>${s.sub}</span></div>
          <div class="a2hs-step-icon">${s.icon}</div>
        </div>
      `).join('');

      if (footerTip) {
        footerTip.textContent = isIOS
          ? '↓ Share button is in the Safari toolbar below'
          : '↑ Menu (⋮) button is in the Chrome toolbar above';
      }
    }

    if (isTouch && !isStandalone && !sessionStorage.getItem('veylmourn_a2hs_seen')) {
      sessionStorage.setItem('veylmourn_a2hs_seen', '1');
      setTimeout(() => {
        document.getElementById('a2hs-modal')?.classList.add('active');
      }, 600);
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (installNowBtn) installNowBtn.classList.remove('hidden');
    });
    if (installNowBtn) {
      installNowBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        document.getElementById('a2hs-modal').classList.remove('active');
      });
    }
    const shopBtn = document.getElementById('btn-shop');
    if (shopBtn) {
      shopBtn.addEventListener('click', () => {
        this._renderShop();
        document.getElementById('shop-modal').classList.add('active');
      });
    }

    // Join Modal
    document.getElementById('btn-confirm-join').addEventListener('click', () => this._handleJoinRoom());

    // Lobby Buttons
    document.getElementById('btn-copy-code').addEventListener('click', () => {
      if (this.currentLobby?.code) {
        navigator.clipboard?.writeText(this.currentLobby.code);
        document.getElementById('lobby-status-msg').textContent = 'Room code copied to clipboard!';
      }
    });
    document.getElementById('btn-ready').addEventListener('click', () => this.network.toggleReady());
    document.getElementById('btn-start-match').addEventListener('click', async () => {
      const res = await this.network.startMatch();
      if (res && !res.ok) {
        document.getElementById('lobby-status-msg').textContent = res.error;
      }
    });
    document.getElementById('btn-leave-lobby').addEventListener('click', () => {
      this.network.leaveRoom();
      this.showMainMenu();
    });

    // Lobby Chat
    const sendLobbyChat = () => {
      const inp = document.getElementById('lobby-chat-input');
      const txt = inp.value.trim();
      if (txt) {
        this.network.sendChat(txt);
        inp.value = '';
      }
    };
    document.getElementById('btn-lobby-send').addEventListener('click', sendLobbyChat);
    document.getElementById('lobby-chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendLobbyChat();
    });

    // Settings Controls
    document.getElementById('set-master-vol').addEventListener('input', (e) => {
      this.settings.masterVol = parseFloat(e.target.value);
      this._saveSettings();
    });
    document.getElementById('set-sfx-vol').addEventListener('input', (e) => {
      this.settings.sfxVol = parseFloat(e.target.value);
      this._saveSettings();
    });
    document.getElementById('set-sensitivity').addEventListener('input', (e) => {
      this.settings.sensitivity = parseFloat(e.target.value);
      this._saveSettings();
    });
    document.getElementById('set-graphics').addEventListener('change', (e) => {
      this.settings.graphics = e.target.value;
      this._saveSettings();
    });
    document.getElementById('set-fullscreen').addEventListener('change', (e) => {
      if (e.target.checked) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    // Rewarded Ad placeholder
    document.getElementById('btn-rewarded-ad').addEventListener('click', () => {
      this.profile.shards += 150;
      this._saveProfile();
      this._renderShop();
    });

    // End Modal Buttons
    document.getElementById('btn-return-lobby').addEventListener('click', () => {
      document.getElementById('end-modal').classList.remove('active');
      this.network.returnToLobby();
    });
    document.getElementById('btn-end-menu').addEventListener('click', () => {
      document.getElementById('end-modal').classList.remove('active');
      this.network.leaveRoom();
      this.showMainMenu();
      if (this.onReturnToMenu) this.onReturnToMenu();
    });
  }

  _applySettingsToInputs() {
    document.getElementById('set-master-vol').value = this.settings.masterVol;
    document.getElementById('set-sfx-vol').value = this.settings.sfxVol;
    document.getElementById('set-sensitivity').value = this.settings.sensitivity;
    document.getElementById('set-graphics').value = this.settings.graphics;
    this.audio.setVolumes(this.settings.masterVol, this.settings.sfxVol);
  }

  async _handleCreateRoom() {
    this.audio.init();
    const res = await this.network.createRoom(this.profile.name, this.profile.equipped);
    if (res?.ok) {
      this.showLobby(res.room);
    }
  }

  async _handleJoinRoom() {
    this.audio.init();
    const code = document.getElementById('join-code-input').value.trim().toUpperCase();
    const res = await this.network.joinRoom(code, this.profile.name, this.profile.equipped);
    if (!res?.ok) {
      document.getElementById('join-error').textContent = res?.error || 'Failed to join room.';
      return;
    }
    document.getElementById('join-modal').classList.remove('active');
    if (res.gameState) {
      // Reconnected directly into active match
      this.hideAllMenus();
    } else {
      this.showLobby(res.room);
    }
  }

  setLoadingProgress(pct, text) {
    document.getElementById('loading-fill').style.width = `${pct}%`;
    document.getElementById('loading-text').textContent = text;
    if (pct >= 100) {
      setTimeout(() => {
        this.loadingScreen.classList.remove('active');
        this.mainMenu.classList.add('active');
      }, 280);
    }
  }

  showMainMenu() {
    this.lobbyScreen.classList.remove('active');
    this.mainMenu.classList.add('active');
  }

  showLobby(lobbyData) {
    this.mainMenu.classList.remove('active');
    this.lobbyScreen.classList.add('active');
    this.updateLobby(lobbyData);
  }

  hideAllMenus() {
    this.loadingScreen.classList.remove('active');
    this.mainMenu.classList.remove('active');
    this.lobbyScreen.classList.remove('active');
  }

  updateLobby(lobby) {
    this.currentLobby = lobby;
    document.getElementById('lobby-room-code').textContent = lobby.code;
    const list = document.getElementById('lobby-player-list');
    list.innerHTML = '';

    let readyCount = 0;
    lobby.players.forEach((p) => {
      if (p.ready) readyCount++;
      const div = document.createElement('div');
      div.className = 'lobby-player-item';
      const isHost = p.id === lobby.hostId;
      div.innerHTML = `
        <span>${p.name} ${isHost ? '<span class="badge host">HOST</span>' : ''}</span>
        <span class="badge ${p.ready ? 'ready' : 'waiting'}">${p.ready ? 'READY' : 'NOT READY'}</span>
      `;
      list.appendChild(div);
    });

    const isLocalHost = this.network.playerId === lobby.hostId;
    const startBtn = document.getElementById('btn-start-match');
    startBtn.style.display = isLocalHost ? 'inline-block' : 'none';
    startBtn.disabled = !(lobby.players.length >= GAME_CONFIG.MIN_PLAYERS && readyCount >= GAME_CONFIG.MIN_PLAYERS);

    const statusMsg = document.getElementById('lobby-status-msg');
    if (lobby.players.length < GAME_CONFIG.MIN_PLAYERS) {
      statusMsg.textContent = `Waiting for at least ${GAME_CONFIG.MIN_PLAYERS} players to join...`;
    } else if (readyCount < GAME_CONFIG.MIN_PLAYERS) {
      statusMsg.textContent = `Need at least ${GAME_CONFIG.MIN_PLAYERS} players ready (${readyCount}/${lobby.players.length} ready).`;
    } else {
      statusMsg.textContent = isLocalHost ? 'Ready! Click START MATCH to enter Veylmourn.' : 'Waiting for host to start the match...';
    }
  }

  appendLobbyChat(msg) {
    const log = document.getElementById('lobby-chat-log');
    const line = document.createElement('div');
    line.textContent = msg.senderName ? `${msg.senderName}: ${msg.text}` : `[System] ${msg.text}`;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
  }

  _renderShop() {
    document.getElementById('shop-balance').textContent = `Soul Shards: ${this.profile.shards}`;
    const grid = document.getElementById('shop-items-grid');
    grid.innerHTML = '';

    const categories = [
      { key: 'flashlights', slot: 'flashlight', label: 'Flashlight' },
      { key: 'outfits', slot: 'outfit', label: 'Outfit' },
      { key: 'emotes', slot: 'emote', label: 'Emote' },
      { key: 'decorations', slot: 'decoration', label: 'Lobby Decor' }
    ];

    categories.forEach((cat) => {
      COSMETICS[cat.key].forEach((item) => {
        const owned = this.profile.owned.includes(item.id);
        const equipped = this.profile.equipped[cat.slot] === item.id;
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div>
            <h4>${item.name}</h4>
            <p>${cat.label} Cosmetic</p>
          </div>
          <button class="small-btn">${equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `BUY (${item.price})`}</button>
        `;
        card.querySelector('button').addEventListener('click', () => {
          if (owned) {
            this.profile.equipped[cat.slot] = item.id;
            this._saveProfile();
            this._renderShop();
          } else if (this.profile.shards >= item.price) {
            this.profile.shards -= item.price;
            this.profile.owned.push(item.id);
            this.profile.equipped[cat.slot] = item.id;
            this._saveProfile();
            this._renderShop();
          }
        });
        grid.appendChild(card);
      });
    });

    const mapsGrid = document.getElementById('maps-grid');
    mapsGrid.innerHTML = '';
    MAPS.forEach((m) => {
      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <div>
          <h4>${m.name}</h4>
          <p>${m.description}</p>
        </div>
        <button class="small-btn" ${m.status === 'dlc' ? 'disabled' : ''}>
          ${m.status === 'free' ? 'SELECTED (FREE)' : `DLC (${m.price})`}
        </button>
      `;
      mapsGrid.appendChild(card);
    });
  }

  _openAvatarModal() {
    if (!this.profile.equipped.avatar) {
      this.profile.equipped.avatar = { ...DEFAULT_AVATAR };
    }
    this._renderAvatarControls();
    document.getElementById('avatar-modal').classList.add('active');
    this._initAvatarPreview();
    this._refreshAvatarPreview();
  }

  _renderAvatarControls() {
    const container = document.getElementById('avatar-controls');
    if (!container) return;
    container.innerHTML = '';
    const avatar = this.profile.equipped.avatar || { ...DEFAULT_AVATAR };

    const fields = [
      { key: 'skin', label: 'Skin Tone', options: AVATAR_OPTIONS.skinTones },
      { key: 'hairStyle', label: 'Hair Style', options: AVATAR_OPTIONS.hairStyles },
      { key: 'hairColor', label: 'Hair Color', options: AVATAR_OPTIONS.hairColors },
      { key: 'outfit', label: 'Outfit', options: AVATAR_OPTIONS.outfits },
      { key: 'pants', label: 'Pants', options: AVATAR_OPTIONS.pantsColors },
      { key: 'accessory', label: 'Accessory', options: AVATAR_OPTIONS.accessories }
    ];

    fields.forEach((f) => {
      const wrap = document.createElement('div');
      wrap.className = 'avatar-field';
      const lbl = document.createElement('label');
      lbl.textContent = f.label;
      wrap.appendChild(lbl);

      const chips = document.createElement('div');
      chips.className = 'avatar-chips';
      f.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.className = `avatar-chip ${avatar[f.key] === opt.id ? 'active' : ''}`;
        btn.innerHTML = `${opt.color ? `<span class="swatch-dot" style="background:${opt.color}"></span>` : ''}${opt.name}`;
        btn.addEventListener('click', () => {
          this.profile.equipped.avatar[f.key] = opt.id;
          this._saveProfile();
          this._renderAvatarControls();
          this._refreshAvatarPreview();
        });
        chips.appendChild(btn);
      });
      wrap.appendChild(chips);
      container.appendChild(wrap);
    });
  }

  _initAvatarPreview() {
    if (this._avatarRenderer) return;
    const canvas = document.getElementById('avatar-preview-canvas');
    if (!canvas) return;
    this._avatarScene = new THREE.Scene();
    this._avatarScene.background = new THREE.Color(0x0b111e);
    this._avatarCam = new THREE.PerspectiveCamera(40, canvas.width / canvas.height, 0.1, 20);
    this._avatarCam.position.set(0, 1.15, 2.75);
    this._avatarCam.lookAt(0, 0.95, 0);

    this._avatarScene.add(new THREE.AmbientLight(0xdbe4f0, 1.2));
    const dir = new THREE.DirectionalLight(0xffeedd, 1.4);
    dir.position.set(2, 3, 2);
    this._avatarScene.add(dir);

    this._avatarRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this._avatarRenderer.setSize(canvas.width, canvas.height, false);

    const animate = () => {
      requestAnimationFrame(animate);
      if (document.getElementById('avatar-modal').classList.contains('active') && this._avatarMesh) {
        this._avatarMesh.rotation.y += 0.012;
        this._avatarRenderer.render(this._avatarScene, this._avatarCam);
      }
    };
    animate();
  }

  _refreshAvatarPreview() {
    if (!this._avatarScene) return;
    if (this._avatarMesh) {
      this._avatarScene.remove(this._avatarMesh);
    }
    const { group } = buildAvatarMesh(this.profile.equipped.avatar);
    group.rotation.y = Math.PI; // Face camera (-Z -> +Z)
    this._avatarMesh = group;
    this._avatarScene.add(group);
  }
}
