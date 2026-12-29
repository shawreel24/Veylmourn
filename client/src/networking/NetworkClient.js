import { io } from 'socket.io-client';

export class NetworkClient {
  constructor() {
    this.socket = null;
    this.playerId = null;
    this.roomCode = null;
    this.sessionToken = this._getOrCreateToken();
    this.handlers = new Map();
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
    if (this.socket) return;
    this.socket = io();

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
      this.socket.on(ev, (data) => {
        const list = this.handlers.get(ev);
        if (list) list.forEach((fn) => fn(data));
      });
    });
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  createRoom(name, cosmetics) {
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
    this.socket.emit('leave_room');
    this.roomCode = null;
  }

  toggleReady() {
    this.socket.emit('toggle_ready');
  }

  startMatch() {
    return new Promise((resolve) => {
      this.socket.emit('start_match', (res) => resolve(res));
    });
  }

  returnToLobby() {
    this.socket.emit('return_to_lobby');
  }

  sendInput(data) {
    this.socket.emit('player_input', data);
  }

  selectElevatorFloor(floor) {
    this.socket?.emit('elevator_select', { floor });
  }

  toggleRoomLight(roomId) {
    this.socket?.emit('toggle_room_light', { roomId });
  }

  toggleDoor(doorId) {
    this.socket.emit('toggle_door', { doorId });
  }

  toggleHide(closetId) {
    return new Promise((resolve) => {
      this.socket.emit('toggle_hide', { closetId }, (res) => resolve(res));
    });
  }

  collectItem(itemId) {
    this.socket.emit('collect_item', { itemId });
  }

  openContainer(itemId) {
    this.socket.emit('open_container', { itemId });
  }

  useItem(slotIndex) {
    this.socket.emit('use_item', { slotIndex });
  }

  attemptRevive(targetId, holding) {
    this.socket.emit('revive_player', { targetId, holding });
  }

  puzzleInteract(payload) {
    return new Promise((resolve) => {
      this.socket.emit('puzzle_interact', payload, (res) => resolve(res));
    });
  }

  missionInteract(payload) {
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
