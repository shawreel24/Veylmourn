export class VoiceChat {
  constructor(network) {
    this.network = network;
    this.localStream = null;
    this.peers = new Map();
    this.audios = new Map();
    this.muted = true;
    this.enabled = false;
    this.onStatusChange = null;
  }

  async toggleMic(playerIds = []) {
    if (!this.enabled) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          this._notify('Mic: Unavailable');
          return false;
        }
        this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.enabled = true;
        this.muted = false;
        this._setTracksEnabled(true);
        this._notify('Mic: Live (Press V to Mute)');
        for (const id of playerIds) {
          if (id !== this.network.playerId && !this.peers.has(id)) {
            this._createPeer(id, true);
          }
        }
        return true;
      } catch {
        this._notify('Mic: Permission Denied');
        return false;
      }
    } else {
      this.muted = !this.muted;
      this._setTracksEnabled(!this.muted);
      this._notify(this.muted ? 'Mic: Muted (Press V)' : 'Mic: Live (Press V to Mute)');
      return !this.muted;
    }
  }

  _setTracksEnabled(val) {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = val;
    });
  }

  async handleSignal(fromId, signal) {
    let pc = this.peers.get(fromId);
    if (!pc) {
      pc = this._createPeer(fromId, false);
    }
    try {
      if (signal.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.network.sendWebRTCSignal(fromId, { sdp: pc.localDescription });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      // Ignore transient signaling errors
    }
  }

  _createPeer(targetId, initiator) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    this.peers.set(targetId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream));
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.network.sendWebRTCSignal(targetId, { candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      let audio = this.audios.get(targetId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        this.audios.set(targetId, audio);
      }
      audio.srcObject = e.streams[0];
    };

    if (initiator) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.network.sendWebRTCSignal(targetId, { sdp: pc.localDescription });
        } catch {
          // Ignore
        }
      };
    }

    return pc;
  }

  updateProximity(localPos, remotePlayers) {
    for (const p of remotePlayers) {
      const audio = this.audios.get(p.id);
      if (!audio) continue;
      const dist = Math.hypot(localPos.x - p.x, localPos.y - p.y, localPos.z - p.z);
      audio.volume = Math.max(0, Math.min(1, 1 - dist / 22));
    }
  }

  cleanup() {
    for (const pc of this.peers.values()) pc.close();
    this.peers.clear();
    for (const a of this.audios.values()) a.srcObject = null;
    this.audios.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.enabled = false;
    this.muted = true;
    this._notify('Mic: Off (Press V)');
  }

  _notify(text) {
    if (this.onStatusChange) this.onStatusChange(text);
  }
}
