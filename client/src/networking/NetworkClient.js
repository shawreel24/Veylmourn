import { io } from 'socket.io-client';
import { Peer } from 'peerjs';
import { LocalGameEngine } from './LocalGameEngine.js';

export class NetworkClient {
  constructor() {
    this.socket = null;
    this.playerId = null;
    this.roomCode = null;
    this.sessionToken = this._getOrCreateToken();
    this.handlers = new Map();

    // Mode: 'socket' | 'p2p_host' | 'p2p_client' | 'solo'
    this.mode = 'socket';
    this.peer = null;
    this.hostConn = null;
    this.clientConns = new Map(); // playerId -> DataConnection
    this.pendingAcks = new Map();

    this.localEngine = new LocalGameEngine(
      (ev, data) => this._broadcastLocal(ev, data),
      (pid, ev, data) => this._sendToLocalPlayer(pid, ev, data)
    );
  }

  _getOrCreateToken() {
    let tok = sessionStorage.getItem('veylmourn_session_token');
    if (!tok) {
      tok = 'p_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      sessionStorage.setItem('veylmourn_session_token', tok);
    }
    return tok;
  }

  _dispatch(ev, data) {
    const list = this.handlers.get(ev);
    if (list) list.forEach((fn) => fn(data));
  }

  _broadcastLocal(ev, data) {
    this._dispatch(ev, data);
    if (this.mode === 'p2p_host') {
      for (const conn of this.clientConns.values()) {
        if (conn.open) conn.send({ ev, data });
      }
    }
  }

  _sendToLocalPlayer(pid, ev, data) {
    if (pid === this.playerId) {
      this._dispatch(ev, data);
    } else if (this.mode === 'p2p_host') {
      const conn = this.clientConns.get(pid);
      if (conn?.open) conn.send({ ev, data });
    }
  }

  _hasSocketServer() {
    return Boolean(this.socket?.connected);
  }

  connect() {
    const serverUrl = import.meta.env.VITE_SERVER_URL || '';
    const isStaticHost = window.location.hostname.endsWith('github.io') && !serverUrl;
    if (isStaticHost) {
      this.mode = 'solo';
      return;
    }

    if (this.socket) return;
    this.socket = serverUrl ? io(serverUrl) : io({ reconnectionAttempts: 2, timeout: 2500 });

    const events = [
      'lobby_updated', 'match_started', 'game_state', 'door_updated',
      'room_lights_updated', 'items_updated', 'puzzle_feedback',
      'player_attacked', 'player_item_effect', 'match_ended',
      'returned_to_lobby', 'chat_message', 'system_message',
      'supernatural_event', 'webrtc_signal'
    ];
    events.forEach((ev) => {
      this.socket.on(ev, (data) => this._dispatch(ev, data));
    });
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  _cleanupPeer() {
    for (const c of this.clientConns.values()) c.close?.();
    this.clientConns.clear();
    if (this.hostConn) {
      this.hostConn.close?.();
      this.hostConn = null;
    }
    if (this.peer) {
      this.peer.destroy?.();
      this.peer = null;
    }
  }

  startSolo(name, cosmetics) {
    this._cleanupPeer();
    this.mode = 'solo';
    const res = this.localEngine.createRoom({ name, sessionToken: this.sessionToken, cosmetics, solo: true });
    this.playerId = res.playerId;
    this.roomCode = res.code;
    const startRes = this.localEngine.startMatch(this.playerId);
    return Promise.resolve({ ...res, started: startRes.ok });
  }

  createRoom(name, cosmetics) {
    if (this._hasSocketServer()) {
      this.mode = 'socket';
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

    // Serverless WebRTC P2P Host via PeerJS
    this._cleanupPeer();
    this.mode = 'p2p_host';
    const res = this.localEngine.createRoom({ name, sessionToken: this.sessionToken, cosmetics, solo: false });
    this.playerId = res.playerId;
    this.roomCode = res.code;

    return new Promise((resolve) => {
      const peer = new Peer(`veylmourn-${res.code}`);
      this.peer = peer;

      const timer = setTimeout(() => resolve(res), 3500);

      peer.on('open', () => {
        clearTimeout(timer);
        resolve(res);
      });

      peer.on('error', () => {
        clearTimeout(timer);
        resolve(res);
      });

      peer.on('connection', (conn) => {
        let remotePid = null;
        conn.on('data', (msg) => {
          if (!msg || !msg.action) return;
          if (msg.action === 'join_room') {
            remotePid = msg.payload?.playerId || ('p_' + Math.random().toString(36).slice(2, 9));
            this.clientConns.set(remotePid, conn);
            const joinRes = this.localEngine.joinPlayer({
              playerId: remotePid,
              name: msg.payload?.name,
              cosmetics: msg.payload?.cosmetics
            });
            conn.send({ ackId: msg.ackId, data: joinRes });
          } else if (remotePid) {
            const reply = this._handleRemoteAction(remotePid, msg.action, msg.payload);
            if (msg.ackId) conn.send({ ackId: msg.ackId, data: reply });
          }
        });
        conn.on('close', () => {
          if (remotePid) {
            this.clientConns.delete(remotePid);
            this.localEngine.removePlayer(remotePid);
          }
        });
      });
    });
  }

  _handleRemoteAction(pid, action, payload) {
    switch (action) {
      case 'toggle_ready': return this.localEngine.toggleReady(pid);
      case 'player_input': return this.localEngine.updateInput(pid, payload || {});
      case 'elevator_select': return this.localEngine.selectElevatorFloor(payload?.floor);
      case 'toggle_room_light': return this.localEngine.toggleRoomLight(payload?.roomId);
      case 'toggle_door': return this.localEngine.toggleDoor(pid, payload?.doorId);
      case 'toggle_hide': return this.localEngine.toggleHide(pid, payload?.closetId);
      case 'open_container': return this.localEngine.openContainer(pid, payload?.itemId);
      case 'collect_item': return this.localEngine.collectItem(pid, payload?.itemId);
      case 'use_item': return this.localEngine.useItem(pid, payload?.slotIndex);
      case 'revive_player': return this.localEngine.attemptRevive(pid, payload?.targetId, payload?.holding);
      case 'mission_interact': return this.localEngine.missionInteract(pid, payload);
      case 'request_hint': return this.localEngine.requestHint(pid);
      case 'chat_message': return this.localEngine.sendChat(pid, payload?.text);
      default: return null;
    }
  }

  joinRoom(code, name, cosmetics) {
    const upper = String(code || '').trim().toUpperCase();
    if (this._hasSocketServer()) {
      this.mode = 'socket';
      return new Promise((resolve) => {
        this.socket.emit('join_room', { code: upper, name, sessionToken: this.sessionToken, cosmetics }, (res) => {
          if (res?.ok) {
            this.playerId = res.playerId;
            this.roomCode = res.code;
          }
          resolve(res);
        });
      });
    }

    if (!/^[A-Z0-9]{6}$/.test(upper)) {
      return Promise.resolve({ ok: false, error: 'Enter a valid 6-character room code.' });
    }

    // Serverless WebRTC P2P Client via PeerJS
    this._cleanupPeer();
    this.mode = 'p2p_client';
    this.playerId = this.sessionToken;

    return new Promise((resolve) => {
      const peer = new Peer();
      this.peer = peer;
      let settled = false;
      const fail = (errMsg) => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: errMsg });
      };

      const timeout = setTimeout(() => fail('Room not found or host offline. Check the 6-character code.'), 8000);

      peer.on('error', () => {
        clearTimeout(timeout);
        fail('Could not reach host. Check the room code and try again.');
      });

      peer.on('open', () => {
        const conn = peer.connect(`veylmourn-${upper}`, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          const ackId = 'join_' + Date.now();
          this.pendingAcks.set(ackId, (res) => {
            clearTimeout(timeout);
            settled = true;
            if (res?.ok) {
              this.roomCode = res.code;
            }
            resolve(res);
          });
          conn.send({
            action: 'join_room',
            ackId,
            payload: { playerId: this.playerId, name, cosmetics }
          });
        });

        conn.on('data', (msg) => {
          if (msg?.ackId && this.pendingAcks.has(msg.ackId)) {
            const cb = this.pendingAcks.get(msg.ackId);
            this.pendingAcks.delete(msg.ackId);
            cb(msg.data);
          } else if (msg?.ev) {
            this._dispatch(msg.ev, msg.data);
          }
        });

        conn.on('close', () => {
          this._dispatch('system_message', { text: 'Host disconnected from the room.' });
        });
      });
    });
  }

  _sendToHost(action, payload = {}, expectAck = false) {
    if (this.mode === 'p2p_client' && this.hostConn?.open) {
      if (!expectAck) {
        this.hostConn.send({ action, payload });
        return null;
      }
      return new Promise((resolve) => {
        const ackId = action + '_' + Math.random().toString(36).slice(2, 8);
        this.pendingAcks.set(ackId, resolve);
        this.hostConn.send({ action, ackId, payload });
      });
    }
    return null;
  }

  leaveRoom() {
    if (this.mode === 'socket') {
      this.socket?.emit('leave_room');
    } else if (this.mode === 'p2p_host' || this.mode === 'solo') {
      this.localEngine.leaveRoom();
      this._cleanupPeer();
    } else if (this.mode === 'p2p_client') {
      this._cleanupPeer();
    }
    this.roomCode = null;
  }

  toggleReady() {
    if (this.mode === 'socket') return this.socket.emit('toggle_ready');
    if (this.mode === 'p2p_client') return this._sendToHost('toggle_ready');
    this.localEngine.toggleReady(this.playerId);
  }

  startMatch() {
    if (this.mode === 'socket') {
      return new Promise((resolve) => this.socket.emit('start_match', (res) => resolve(res)));
    }
    if (this.mode === 'p2p_host' || this.mode === 'solo') {
      return Promise.resolve(this.localEngine.startMatch(this.playerId));
    }
    return Promise.resolve({ ok: false, error: 'Only host can start.' });
  }

  returnToLobby() {
    if (this.mode === 'socket') return this.socket.emit('return_to_lobby');
    if (this.mode === 'p2p_host' || this.mode === 'solo') return this.localEngine.returnToLobby();
  }

  sendInput(data) {
    if (this.mode === 'socket') return this.socket.emit('player_input', data);
    if (this.mode === 'p2p_client') return this._sendToHost('player_input', data);
    this.localEngine.updateInput(this.playerId, data);
  }

  selectElevatorFloor(floor) {
    if (this.mode === 'socket') return this.socket?.emit('elevator_select', { floor });
    if (this.mode === 'p2p_client') return this._sendToHost('elevator_select', { floor });
    this.localEngine.selectElevatorFloor(floor);
  }

  toggleRoomLight(roomId) {
    if (this.mode === 'socket') return this.socket?.emit('toggle_room_light', { roomId });
    if (this.mode === 'p2p_client') return this._sendToHost('toggle_room_light', { roomId });
    this.localEngine.toggleRoomLight(roomId);
  }

  toggleDoor(doorId) {
    if (this.mode === 'socket') return this.socket.emit('toggle_door', { doorId });
    if (this.mode === 'p2p_client') return this._sendToHost('toggle_door', { doorId });
    this.localEngine.toggleDoor(this.playerId, doorId);
  }

  toggleHide(closetId) {
    if (this.mode === 'socket') {
      return new Promise((resolve) => this.socket.emit('toggle_hide', { closetId }, (res) => resolve(res)));
    }
    if (this.mode === 'p2p_client') return this._sendToHost('toggle_hide', { closetId }, true);
    return Promise.resolve(this.localEngine.toggleHide(this.playerId, closetId));
  }

  collectItem(itemId) {
    if (this.mode === 'socket') return this.socket.emit('collect_item', { itemId });
    if (this.mode === 'p2p_client') return this._sendToHost('collect_item', { itemId });
    this.localEngine.collectItem(this.playerId, itemId);
  }

  openContainer(itemId) {
    if (this.mode === 'socket') return this.socket.emit('open_container', { itemId });
    if (this.mode === 'p2p_client') return this._sendToHost('open_container', { itemId });
    this.localEngine.openContainer(this.playerId, itemId);
  }

  useItem(slotIndex) {
    if (this.mode === 'socket') return this.socket.emit('use_item', { slotIndex });
    if (this.mode === 'p2p_client') return this._sendToHost('use_item', { slotIndex });
    this.localEngine.useItem(this.playerId, slotIndex);
  }

  attemptRevive(targetId, holding) {
    if (this.mode === 'socket') return this.socket.emit('revive_player', { targetId, holding });
    if (this.mode === 'p2p_client') return this._sendToHost('revive_player', { targetId, holding });
    this.localEngine.attemptRevive(this.playerId, targetId, holding);
  }

  puzzleInteract(payload) {
    if (this.mode === 'socket') {
      return new Promise((resolve) => this.socket.emit('puzzle_interact', payload, (res) => resolve(res)));
    }
    if (payload?.type === 'request_hint') {
      if (this.mode === 'p2p_client') return this._sendToHost('request_hint', {}, true);
      return Promise.resolve(this.localEngine.requestHint(this.playerId));
    }
    return Promise.resolve({ ok: false });
  }

  missionInteract(payload) {
    if (this.mode === 'socket') {
      return new Promise((resolve) => this.socket.emit('mission_interact', payload, (res) => resolve(res)));
    }
    if (this.mode === 'p2p_client') return this._sendToHost('mission_interact', payload, true);
    return Promise.resolve(this.localEngine.missionInteract(this.playerId, payload));
  }

  sendChat(text) {
    if (this.mode === 'socket') return this.socket.emit('chat_message', { text });
    if (this.mode === 'p2p_client') return this._sendToHost('chat_message', { text });
    this.localEngine.sendChat(this.playerId, text);
  }

  sendWebRTCSignal(targetId, signal) {
    if (this.mode === 'socket') this.socket.emit('webrtc_signal', { targetId, signal });
  }
}
