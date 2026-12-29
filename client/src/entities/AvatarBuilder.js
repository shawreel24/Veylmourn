import * as THREE from 'three';
import { AVATAR_OPTIONS, DEFAULT_AVATAR } from '@shared/constants.js';

function findColor(list, id, fallback) {
  return list.find((item) => item.id === id)?.color || fallback;
}

/**
 * Builds an articulated 3D human avatar from customization options.
 * Returns { group, parts: { head, leftArm, rightArm, leftLeg, rightLeg } }.
 */
export function buildAvatarMesh(avatarCfg = {}) {
  const cfg = { ...DEFAULT_AVATAR, ...avatarCfg };
  const skinColor = findColor(AVATAR_OPTIONS.skinTones, cfg.skin, '#d8a47f');
  const hairColor = findColor(AVATAR_OPTIONS.hairColors, cfg.hairColor, '#1b1b1f');
  const outfitColor = findColor(AVATAR_OPTIONS.outfits, cfg.outfit, '#3b4252');
  const pantsColor = findColor(AVATAR_OPTIONS.pantsColors, cfg.pants, '#1f2937');

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });
  const outfitMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

  const group = new THREE.Group();

  // Legs (articulated at hip y = 0.78)
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.78, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.56, 6, 12), pantsMat);
    leg.position.y = -0.34;
    leg.castShadow = true;
    pivot.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.24), shoeMat);
    shoe.position.set(0, -0.73, -0.04);
    shoe.castShadow = true;
    pivot.add(shoe);
    return pivot;
  };
  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);
  group.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.62, 16), outfitMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  group.add(torso);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 12), skinMat);
  neck.position.y = 1.44;
  group.add(neck);

  // Arms (articulated at shoulder y = 1.36)
  const makeArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.36, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.44, 6, 10), outfitMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), skinMat);
    hand.position.y = -0.52;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = makeArm(-0.29);
  const rightArm = makeArm(0.29);
  group.add(leftArm, rightArm);

  // Head Group
  const head = new THREE.Group();
  head.position.y = 1.62;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), skinMat);
  cranium.castShadow = true;
  head.add(cranium);

  // Eyes (facing -Z forward)
  [-0.062, 0.062].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), eyeMat);
    eye.position.set(ex, 0.02, -0.16);
    head.add(eye);
  });

  // Hair Styles
  if (cfg.hairStyle === 'short') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.188, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    cap.rotation.x = 0.15;
    head.add(cap);
  } else if (cfg.hairStyle === 'spiky') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.186, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    head.add(cap);
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), hairMat);
      spike.position.set((i % 2 === 0 ? -0.06 : 0.06), 0.18, -0.06 + Math.floor(i / 2) * 0.07);
      spike.rotation.x = -0.2;
      head.add(spike);
    }
  } else if (cfg.hairStyle === 'long') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    head.add(cap);
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.14), hairMat);
    backHair.position.set(0, -0.12, 0.11);
    head.add(backHair);
  } else if (cfg.hairStyle === 'ponytail') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.188, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    head.add(cap);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.28, 10), hairMat);
    tail.position.set(0, -0.02, 0.21);
    tail.rotation.x = 0.45;
    head.add(tail);
  }

  // Accessories
  if (cfg.accessory === 'glasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.7, roughness: 0.3 });
    [-0.065, 0.065].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 8, 18), frameMat);
      rim.position.set(gx, 0.02, -0.18);
      head.add(rim);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, 0.01), frameMat);
    bridge.position.set(0, 0.02, -0.18);
    head.add(bridge);
  } else if (cfg.accessory === 'beanie') {
    const beanieMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.9 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.198, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), beanieMat);
    dome.position.y = 0.02;
    head.add(dome);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.03, 10, 24), beanieMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.04;
    head.add(cuff);
  } else if (cfg.accessory === 'mask') {
    const maskMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 });
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), maskMat);
    mask.position.set(0, -0.06, -0.15);
    head.add(mask);
  }

  group.add(head);

  return {
    group,
    parts: { head, leftArm, rightArm, leftLeg, rightLeg }
  };
}

