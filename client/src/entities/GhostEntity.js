import * as THREE from 'three';

export class GhostEntity {
  constructor(scene) {
    this.group = new THREE.Group();

    const gownMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.85,
      emissive: 0x1e293b,
      emissiveIntensity: 0.25
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xb8c4cf,
      roughness: 0.72,
      emissive: 0x111827,
      emissiveIntensity: 0.15
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.95 });
    const socketMat = new THREE.MeshBasicMaterial({ color: 0x050507 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });

    // Tattered Long Gown / Lower Body (LatheGeometry)
    const gownPoints = [
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.36, 0.45),
      new THREE.Vector2(0.24, 0.95),
      new THREE.Vector2(0.21, 1.25),
      new THREE.Vector2(0.25, 1.48),
      new THREE.Vector2(0.11, 1.54)
    ];
    const gown = new THREE.Mesh(new THREE.LatheGeometry(gownPoints, 22), gownMat);
    gown.castShadow = true;
    this.group.add(gown);

    // Sculpted Neck & Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.16, 12), skinMat);
    neck.position.y = 1.58;
    this.group.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 1.78;

    // Cranium & Jawline
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.175, 22, 18), skinMat);
    cranium.scale.set(0.92, 1.12, 0.96);
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.075, 0.14, 14), skinMat);
    jaw.position.set(0, -0.1, 0.02);
    this.headGroup.add(jaw);

    // Sunken Eye Sockets + Glowing Red Pupils (facing +Z)
    [-0.062, 0.062].forEach((ex) => {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), socketMat);
      socket.scale.set(1.1, 0.85, 0.6);
      socket.position.set(ex, 0.02, 0.145);
      this.headGroup.add(socket);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), pupilMat);
      pupil.position.set(ex, 0.02, 0.168);
      this.headGroup.add(pupil);
    });

    // Nose Bridge & Hollow Screaming Mouth
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 8), skinMat);
    nose.rotation.x = Math.PI * 0.4;
    nose.position.set(0, -0.02, 0.165);
    this.headGroup.add(nose);

    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), socketMat);
    mouth.scale.set(0.85, 1.35, 0.5);
    mouth.position.set(0, -0.095, 0.142);
    this.headGroup.add(mouth);

    // Long Disheveled Black Hair
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.188, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairTop.scale.set(0.95, 1.1, 1.0);
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.55, 16, 1, true, Math.PI * 0.35, Math.PI * 1.3), hairMat);
    hairBack.material.side = THREE.DoubleSide;
    hairBack.position.set(0, -0.22, -0.02);
    this.headGroup.add(hairBack);

    // Side hair strands framing the face
    [-0.14, 0.14].forEach((hx) => {
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.12), hairMat);
      strand.position.set(hx, -0.16, 0.05);
      this.headGroup.add(strand);
    });

    this.group.add(this.headGroup);

    // Articulated Arms & Elongated Hands
    const makeArm = (x) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 1.44, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.48, 12), gownMat);
      sleeve.position.y = -0.22;
      pivot.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
      hand.scale.set(0.8, 1.4, 0.7);
      hand.position.y = -0.49;
      pivot.add(hand);
      return pivot;
    };
    this.leftArm = makeArm(-0.27);
    this.rightArm = makeArm(0.27);
    this.leftArm.rotation.x = -0.45;
    this.rightArm.rotation.x = -0.45;
    this.group.add(this.leftArm, this.rightArm);

    this.auraLight = new THREE.PointLight(0xdc2626, 1.1, 7);
    this.auraLight.position.y = 1.6;
    this.group.add(this.auraLight);

    this.targetPos = new THREE.Vector3(-11, 8.4, 10);
    this.targetRotY = 0;
    this.group.visible = false;
    scene.add(this.group);
  }

  setVisible(v) {
    this.group.visible = v;
  }

  sync(ghostState) {
    if (!ghostState || !ghostState.active) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.targetPos.set(ghostState.x, ghostState.y, ghostState.z);
    this.targetRotY = ghostState.rotY;
    this.auraLight.intensity = ghostState.state === 'CHASE' ? 2.2 : 1.0;
  }

  update(dt, elapsed) {
    if (!this.group.visible) return;
    this.group.position.lerp(this.targetPos, Math.min(1, dt * 8));
    this.group.position.y += Math.sin(elapsed * 2.5) * 0.035;
    this.group.rotation.y += (this.targetRotY - this.group.rotation.y) * Math.min(1, dt * 8);
    this.headGroup.rotation.z = Math.sin(elapsed * 1.8) * 0.08;
    this.leftArm.rotation.x = -0.5 + Math.sin(elapsed * 2.2) * 0.12;
    this.rightArm.rotation.x = -0.5 - Math.sin(elapsed * 2.2) * 0.12;
  }
}
