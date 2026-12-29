import * as THREE from 'three';
import { COSMETICS } from '@shared/constants.js';
import { buildAvatarMesh } from './AvatarBuilder.js';

export class RemotePlayer {
  constructor(scene, playerData) {
    this.scene = scene;
    this.id = playerData.id;

    const { group, parts } = buildAvatarMesh(playerData.cosmetics?.avatar);
    this.group = group;
    this.parts = parts;
    this.walkPhase = 0;
    this.isMoving = false;
    this.isCrouching = false;

    const flColor = COSMETICS.flashlights.find((f) => f.id === playerData.cosmetics?.flashlight)?.color || '#ffe8b3';
    this.flashlight = new THREE.SpotLight(flColor, 1.4, 14, Math.PI / 6, 0.5, 1.5);
    this.flashlight.position.set(0.25, 1.35, -0.2);
    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0.25, 1.35, -4);
    this.group.add(this.flashlight);
    this.group.add(this.flashTarget);
    this.flashlight.target = this.flashTarget;

    this.targetPos = new THREE.Vector3(playerData.x, playerData.y, playerData.z);
    this.targetRotY = playerData.rotY || 0;
    this.group.position.copy(this.targetPos);
    scene.add(this.group);
  }

  sync(data) {
    const moved = Math.hypot(data.x - this.targetPos.x, data.z - this.targetPos.z) > 0.02;
    this.isMoving = moved;
    this.isCrouching = Boolean(data.crouching);
    this.targetPos.set(data.x, data.y, data.z);
    this.targetRotY = data.rotY;
    this.group.visible = !data.hiding && !data.escaped && data.connected;
    this.flashlight.intensity = data.flashlightOn && !data.incapacitated ? 1.4 : 0;
    this.group.rotation.z = data.incapacitated ? Math.PI / 2 : 0;
  }

  update(dt) {
    this.group.position.lerp(this.targetPos, Math.min(1, dt * 12));
    this.group.rotation.y += (this.targetRotY - this.group.rotation.y) * Math.min(1, dt * 12);
    this.group.scale.y += ((this.isCrouching ? 0.68 : 1.0) - this.group.scale.y) * Math.min(1, dt * 10);

    if (this.isMoving) {
      this.walkPhase += dt * 10;
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.parts.leftLeg.rotation.x = swing;
      this.parts.rightLeg.rotation.x = -swing;
      this.parts.leftArm.rotation.x = -swing * 0.7;
      this.parts.rightArm.rotation.x = swing * 0.7;
    } else {
      this.parts.leftLeg.rotation.x *= 0.85;
      this.parts.rightLeg.rotation.x *= 0.85;
      this.parts.leftArm.rotation.x *= 0.85;
      this.parts.rightArm.rotation.x *= 0.85;
    }
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
