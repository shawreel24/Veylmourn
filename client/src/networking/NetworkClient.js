import { io } from 'socket.io-client';
import { LocalGameEngine } from './LocalGameEngine.js';

export class NetworkClient {
  constructor() {
    this.socket = null;
    this.playerId = null;
    this.roomCode = null;
    this.sessionToken = this._getOrCreateToken();
    this.handlers = new Map();
    this.isOffline = false;
    this.localEngine = new LocalGameEngine((ev, data) => this._dispatch(ev, data));
  }

  _dispatch(ev, data) {
    const list = this.handlers.get(ev);
    if (list) list.forEach((fn) => fn(data));
  }

  _getOrCreateToken() {
    let tok = sessionStorage.getItem('veylmourn_session_token');
    if (!tok) {
      tok = 'p_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      sessionStorage.setItem('veylmourn_session_token', tok);
    }
    return tok;
  }

  connect() {
    const serverUrl = import.meta.env.VITE_SERVER_URL || '';
    const isStaticHost = window.location.hostname.endsWith('github.io') && !serverUrl;
    if (isStaticHost) {
      this.isOffline = true;
      return;
    }

    if (this.socket) return;
    this.socket = serverUrl ? io(serverUrl) : io({ reconnectionAttempts: 2, timeout: 2500 });
    this.socket.on('connect_error', () => {
      if (!this.socket.connected) {
        this.isOffline = true;
      }
    });

    const events = [
      'lobby_updated',
      'match_started',
      'game_state',
      'door_updated',
      'room_lights_updated',
      'items_updated',
      'puzzle_feedback',
      'player_attacked',
      'player_item_effect',
      'match_ended',
      'returned_to_lobby',
      'chat_message',
      'system_message',
      'supernatural_event',
      'webrtc_signal'
    ];

    events.forEach((ev) => {
      this.socket.on(ev, (data) => this._dispatch(ev, data));
    });
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  createRoom(name, cosmetics) {
    if (this.isOffline || !this.socket?.connected) {
      this.isOffline = true;
      const res = this.localEngine.createRoom({ name, sessionToken: this.sessionToken, cosmetics });
      this.playerId = res.playerId;
      this.roomCode = res.code;
      return Promise.resolve(res);
    }
    return new Promise((resolve) => {
      this.socket.emit('create_room', { name, sessionToken: this.sessionToken, cosmetics }, (res) => {
        if (res?.ok) {
          this.playerId = res.playerId;
          this.roomCode = res.code;
        }
        resolve(res);
      });
    });
  }

  joinRoom(code, name, cosmetics) {
    if (this.isOffline) {
      return Promise.resolve({ ok: false, error: 'Offline GitHub Pages mode: click PLAY GAME for Solo Mode.' });
    }
    return new Promise((resolve) => {
      this.socket.emit('join_room', { code, name, sessionToken: this.sessionToken, cosmetics }, (res) => {
        if (res?.ok) {
          this.playerId = res.playerId;
          this.roomCode = res.code;
        }
        resolve(res);
      });
    });
  }

  leaveRoom() {
    if (this.isOffline) {
      this.localEngine.leaveRoom();
      this.roomCode = null;
      return;
    }
    this.socket?.emit('leave_room');
    this.roomCode = null;
  }

  toggleReady() {
    if (this.isOffline) return this.localEngine.toggleReady();
    this.socket.emit('toggle_ready');
  }

  startMatch() {
    if (this.isOffline) return Promise.resolve(this.localEngine.startMatch());
    return new Promise((resolve) => {
      this.socket.emit('start_match', (res) => resolve(res));
    });
  }

  returnToLobby() {
    if (this.isOffline) return this.localEngine.returnToLobby();
    this.socket.emit('return_to_lobby');
  }

  sendInput(data) {
    if (this.isOffline) return this.localEngine.updateInput(data);
    this.socket.emit('player_input', data);
  }

  selectElevatorFloor(floor) {
    if (this.isOffline) return this.localEngine.selectElevatorFloor(floor);
    this.socket?.emit('elevator_select', { floor });
  }

  toggleRoomLight(roomId) {
    if (this.isOffline) return this.localEngine.toggleRoomLight(roomId);
    this.socket?.emit('toggle_room_light', { roomId });
  }

  toggleDoor(doorId) {
    if (this.isOffline) return this.localEngine.toggleDoor(doorId);
    this.socket.emit('toggle_door', { doorId });
  }

  toggleHide(closetId) {
    if (this.isOffline) return Promise.resolve(this.localEngine.toggleHide(closetId));
    return new Promise((resolve) => {
      this.socket.emit('toggle_hide', { closetId }, (res) => resolve(res));
    });
  }

  collectItem(itemId) {
    if (this.isOffline) return this.localEngine.collectItem(itemId);
    this.socket.emit('collect_item', { itemId });
  }

  openContainer(itemId) {
    if (this.isOffline) return this.localEngine.openContainer(itemId);
    this.socket.emit('open_container', { itemId });
  }

  useItem(slotIndex) {
    if (this.isOffline) return this.localEngine.useItem(slotIndex);
    this.socket.emit('use_item', { slotIndex });
  }

  attemptRevive(targetId, holding) {
    if (this.isOffline) return;
    this.socket.emit('revive_player', { targetId, holding });
  }

  puzzleInteract(payload) {
    if (this.isOffline && payload?.type === 'request_hint') {
      return Promise.resolve(this.localEngine.requestHint());
    }
    return new Promise((resolve) => {
      this.socket.emit('puzzle_interact', payload, (res) => resolve(res));
    });
  }

  missionInteract(payload) {
    if (this.isOffline) return Promise.resolve(this.localEngine.missionInteract(payload));
    return new Promise((resolve) => {
      this.socket.emit('mission_interact', payload, (res) => resolve(res));
    });
  }

  sendChat(text) {
    this.socket.emit('chat_message', { text });
  }

  sendWebRTCSignal(targetId, signal) {
    this.socket.emit('webrtc_signal', { targetId, signal });
  }
}
