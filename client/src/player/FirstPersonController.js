import * as THREE from 'three';
import { COSMETICS, GAME_CONFIG } from '@shared/constants.js';
import { getFloorYAt, isInsideElevator, resolveCircleWallCollision } from '@shared/mansionLayout.js';

export class FirstPersonController {
  constructor(camera, scene, domElement, audio) {
    this.camera = camera;
    this.scene = scene;
    this.domElement = domElement;
    this.audio = audio;

    this.position = new THREE.Vector3(0, 0, 12);
    this.velocityY = 0;
    this.yaw = Math.PI;
    this.pitch = 0;
    this.sensitivity = 1.0;

    this.stamina = GAME_CONFIG.PLAYER_MAX_STAMINA;
    this.battery = GAME_CONFIG.FLASHLIGHT_MAX_BATTERY;
    this.flashlightOn = true;
    this.crouching = false;
    this.sprinting = false;
    this.hiding = false;
    this.hidingCloset = null;
    this.hidingBaseYaw = 0;
    this.incapacitated = false;
    this.escaped = false;
    this.grounded = true;
    this.bobTimer = 0;

    this.keys = new Set();
    this.locked = false;
    this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.touchForward = 0;
    this.touchRight = 0;
    this.touchSprint = false;
    this.touchCrouch = false;

    // Flashlight Spotlight with Soft Shadows
    this.flashlight = new THREE.SpotLight(0xffe8b3, 9.5, 52, Math.PI / 4.4, 0.55, 0.85);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.bias = -0.0004;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // 3D Handheld Torch attached to camera view
    this.torchGroup = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.024, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 })
    );
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.028, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 })
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.12;
    this.torchLensMat = new THREE.MeshStandardMaterial({
      color: 0xffe8b3,
      emissive: 0xffe8b3,
      emissiveIntensity: 0.9
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 14), this.torchLensMat);
    lens.position.z = -0.152;
    lens.rotation.y = Math.PI;
    this.torchGroup.add(body, head, lens);
    this.torchGroup.position.set(0.24, -0.22, -0.4);
    this.camera.add(this.torchGroup);
    this.scene.add(this.camera);

    this._bindInput();
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.domElement;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const sens = 0.0022 * this.sensitivity;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      if (this.hiding) {
        const diff = this.yaw - this.hidingBaseYaw;
        const clamped = Math.max(-0.55, Math.min(0.55, diff));
        this.yaw = this.hidingBaseYaw + clamped;
        this.pitch = Math.max(-0.35, Math.min(0.35, this.pitch));
      } else {
        this.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this.pitch));
      }
    });
  }

  requestPointerLock() {
    if (this.isTouchDevice) return;
    if (this.domElement.requestPointerLock) {
      this.domElement.requestPointerLock();
    }
  }

  applyLookDelta(dx, dy) {
    const sens = 0.0032 * this.sensitivity;
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    if (this.hiding) {
      const diff = this.yaw - this.hidingBaseYaw;
      const clamped = Math.max(-0.55, Math.min(0.55, diff));
      this.yaw = this.hidingBaseYaw + clamped;
      this.pitch = Math.max(-0.35, Math.min(0.35, this.pitch));
    } else {
      this.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, this.pitch));
    }
  }

  triggerJump() {
    if (this.grounded && !this.incapacitated && !this.hiding) {
      this.velocityY = GAME_CONFIG.JUMP_VELOCITY;
      this.grounded = false;
    }
  }

  setCosmeticFlashlight(id) {
    const item = COSMETICS.flashlights.find((f) => f.id === id) || COSMETICS.flashlights[0];
    this.flashlight.color.set(item.color);
  }

  spawn(x, y, z) {
    this.position.set(x, y, z);
    this.velocityY = 0;
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.hiding = false;
    this.hidingCloset = null;
    this.incapacitated = false;
    this.escaped = false;
  }

  setHiding(hiding, closet = null) {
    this.hiding = hiding;
    this.hidingCloset = hiding ? closet : null;
    if (hiding && closet) {
      this.flashlightOn = false;
      this.hidingBaseYaw = (closet.rotY || 0) + Math.PI;
      this.yaw = this.hidingBaseYaw;
      this.pitch = 0;
    }
  }

  toggleFlashlight() {
    if (this.battery <= 0) {
      this.flashlightOn = false;
      return;
    }
    this.flashlightOn = !this.flashlightOn;
  }

  update(dt, doorsState, ghostDist = 99, elevatorState = null) {
    if (this.incapacitated || this.escaped || this.hiding) {
      this.sprinting = false;
      this._updateCameraAndFlashlight(0, ghostDist);
      return;
    }

    this.crouching = this.touchCrouch || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const wantsSprint = (this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.crouching;

    // Movement vector
    let forward = this.touchForward;
    let right = this.touchRight;
    if (this.keys.has('KeyW')) forward += 1;
    if (this.keys.has('KeyS')) forward -= 1;
    if (this.keys.has('KeyD')) right += 1;
    if (this.keys.has('KeyA')) right -= 1;

    const moving = forward !== 0 || right !== 0;

    if (wantsSprint && moving && this.stamina > 2) {
      this.sprinting = true;
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.sprinting = false;
      this.stamina = Math.min(100, this.stamina + 14 * dt);
    }

    const speed = this.crouching
      ? GAME_CONFIG.CROUCH_SPEED
      : this.sprinting
      ? GAME_CONFIG.SPRINT_SPEED
      : GAME_CONFIG.WALK_SPEED;

    if (moving) {
      const len = Math.hypot(forward, right);
      forward /= len;
      right /= len;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);

      const moveX = (-sinY * forward + cosY * right) * speed * dt;
      const moveZ = (-cosY * forward - sinY * right) * speed * dt;

      const resolved = resolveCircleWallCollision(
        this.position.x + moveX,
        this.position.y,
        this.position.z + moveZ,
        GAME_CONFIG.PLAYER_RADIUS,
        doorsState,
        elevatorState
      );
      this.position.x = resolved.x;
      this.position.z = resolved.z;

      if (this.grounded) {
        this.bobTimer += dt * (this.sprinting ? 13 : 8);
        this.audio.playFootstep(this.sprinting);
      }
    }

    // Elevator ride & Jump/Gravity
    if (elevatorState && isInsideElevator(this.position.x, this.position.z) && (elevatorState.moving || Math.abs(this.position.y - elevatorState.y) < 1.5)) {
      this.position.y = elevatorState.y;
      this.velocityY = 0;
      this.grounded = true;
    } else {
      const floorY = getFloorYAt(this.position.x, this.position.z, this.position.y, elevatorState);
      if (this.keys.has('Space') && this.grounded) {
        this.velocityY = GAME_CONFIG.JUMP_VELOCITY;
        this.grounded = false;
      }

      this.velocityY -= GAME_CONFIG.GRAVITY * dt;
      this.position.y += this.velocityY * dt;

      if (this.position.y <= floorY) {
        this.position.y = floorY;
        this.velocityY = 0;
        this.grounded = true;
      }
    }

    // Battery drain when ON, slow recharge when OFF
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - 0.55 * dt);
      if (this.battery <= 0) this.flashlightOn = false;
    } else {
      this.battery = Math.min(GAME_CONFIG.FLASHLIGHT_MAX_BATTERY, this.battery + 1.8 * dt);
    }

    this._updateCameraAndFlashlight(moving ? 1 : 0, ghostDist);
  }

  _updateCameraAndFlashlight(isMoving, ghostDist) {
    if (this.hiding && this.hidingCloset) {
      const c = this.hidingCloset;
      this.camera.position.set(c.x, c.y + 1.66, c.z);
      const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
    } else {
      const eyeHeight = this.incapacitated
        ? 0.45
        : this.crouching
        ? GAME_CONFIG.PLAYER_CROUCH_HEIGHT
        : GAME_CONFIG.PLAYER_HEIGHT;
      const bobOffset = isMoving && this.grounded ? Math.sin(this.bobTimer) * 0.045 : 0;

      this.camera.position.set(this.position.x, this.position.y + eyeHeight + bobOffset, this.position.z);
      const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
    }

    // Flashlight positioning & ghost interference
    if (this.torchGroup) {
      this.torchGroup.visible = !this.hiding && !this.incapacitated;
      this.torchLensMat.emissiveIntensity = this.flashlightOn && this.battery > 0 ? 0.9 : 0.05;
    }
    if (this.flashlightOn && !this.hiding && this.battery > 0) {
      const flicker = ghostDist < 9 && Math.random() < 0.25 ? 0.8 : 9.5;
      this.flashlight.intensity = flicker;
      this.flashlight.position.copy(this.camera.position);
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.flashlightTarget.position.copy(this.camera.position).add(dir.multiplyScalar(5));
    } else {
      this.flashlight.intensity = 0;
    }
  }
}
