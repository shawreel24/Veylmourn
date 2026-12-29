import * as THREE from 'three';

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates a full PBR texture set (albedo map, Sobel normalMap, roughnessMap, aoMap)
 * from a procedural heightfield.
 */
export function createPBRTextureSet({
  size = 256,
  baseHex = '#3b281c',
  accentHex = '#23160e',
  pattern = 'wood',
  repeatX = 2,
  repeatY = 2,
  normalStrength = 2.2
}) {
  const height = new Float32Array(size * size);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d');

  const baseCol = new THREE.Color(baseHex);
  const accCol = new THREE.Color(accentHex);

  const albedoImg = actx.createImageData(size, size);
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  const roughImg = rctx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoctx = aoCanvas.getContext('2d');
  const aoImg = aoctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      let h = 0.5;
      let seam = 0;

      if (pattern === 'wood') {
        const plankH = size / 8;
        const plankIdx = Math.floor(y / plankH);
        const localY = (y % plankH) / plankH;
        const grain = Math.sin(x * 0.14 + Math.sin(y * 0.08 + plankIdx * 3.1) * 2.5) * 0.5 + 0.5;
        const noise = hash2D(x * 0.5, y * 0.5) * 0.15;
        const plankEdge = localY < 0.06 || localY > 0.94 ? 1 : 0;
        const jointX = (x + plankIdx * 97) % size;
        const endJoint = jointX < 3 ? 1 : 0;
        seam = Math.max(plankEdge, endJoint);
        h = 0.65 * grain + 0.2 * noise + 0.15 - seam * 0.45;
      } else if (pattern === 'stone') {
        const brickH = size / 4;
        const brickW = size / 2;
        const row = Math.floor(y / brickH);
        const offsetX = (row % 2) * (brickW * 0.5);
        const bx = (x + offsetX) % brickW;
        const by = y % brickH;
        const mortar = bx < 4 || by < 4 ? 1 : 0;
        const roughNoise = hash2D(x * 0.3, y * 0.3) * 0.28 + hash2D(x * 0.08, y * 0.08) * 0.22;
        seam = mortar;
        h = 0.45 + roughNoise - mortar * 0.42;
      } else if (pattern === 'tile') {
        const tileS = size / 4;
        const tx = x % tileS;
        const ty = y % tileS;
        const grout = tx < 3 || ty < 3 ? 1 : 0;
        const checker = (Math.floor(x / tileS) + Math.floor(y / tileS)) % 2;
        seam = grout;
        h = (checker ? 0.72 : 0.62) - grout * 0.45 + hash2D(x, y) * 0.05;
      } else {
        // concrete / plaster
        const n1 = hash2D(Math.floor(x / 4), Math.floor(y / 4)) * 0.35;
        const n2 = hash2D(x, y) * 0.2;
        h = 0.4 + n1 + n2;
      }

      h = Math.max(0, Math.min(1, h));
      height[idx] = h;

      const mixT = Math.max(0, Math.min(1, (1 - h) * 0.85 + seam * 0.4));
      const r = THREE.MathUtils.lerp(baseCol.r, accCol.r, mixT);
      const g = THREE.MathUtils.lerp(baseCol.g, accCol.g, mixT);
      const b = THREE.MathUtils.lerp(baseCol.b, accCol.b, mixT);

      const p4 = idx * 4;
      albedoImg.data[p4] = Math.round(r * 255);
      albedoImg.data[p4 + 1] = Math.round(g * 255);
      albedoImg.data[p4 + 2] = Math.round(b * 255);
      albedoImg.data[p4 + 3] = 255;

      const roughVal = Math.round((pattern === 'tile' ? 0.25 + seam * 0.6 : 0.65 + (1 - h) * 0.3) * 255);
      roughImg.data[p4] = roughVal;
      roughImg.data[p4 + 1] = roughVal;
      roughImg.data[p4 + 2] = roughVal;
      roughImg.data[p4 + 3] = 255;

      const aoVal = Math.round(Math.max(0.25, Math.min(1, 0.55 + h * 0.45 - seam * 0.35)) * 255);
      aoImg.data[p4] = aoVal;
      aoImg.data[p4 + 1] = aoVal;
      aoImg.data[p4 + 2] = aoVal;
      aoImg.data[p4 + 3] = 255;
    }
  }

  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  aoctx.putImageData(aoImg, 0, 0);

  // Sobel Normal Map from heightfield
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nctx = normCanvas.getContext('2d');
  const normImg = nctx.createImageData(size, size);

  const sampleH = (x, y) => {
    const wx = (x + size) % size;
    const wy = (y + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const p4 = (y * size + x) * 4;
      normImg.data[p4] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normImg.data[p4 + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normImg.data[p4 + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      normImg.data[p4 + 3] = 255;
    }
  }
  nctx.putImageData(normImg, 0, 0);

  const configure = (canvas, isColor = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    normalMap: configure(normCanvas, false),
    roughnessMap: configure(roughCanvas, false),
    aoMap: configure(aoCanvas, false)
  };
}

/**
 * Generates a transparent blood-splatter & dried-stain decal texture.
 */
export function createBloodDecalTexture(seed = 1) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const rand = (i) => {
    const n = Math.sin((seed * 73.1 + i * 19.7)) * 43758.5453;
    return n - Math.floor(n);
  };

  // Main dark crimson pool
  for (let i = 0; i < 18; i++) {
    const x = 32 + rand(i * 3) * 64;
    const y = 24 + rand(i * 3 + 1) * 64;
    const r = 6 + rand(i * 3 + 2) * 18;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, 'rgba(95, 8, 12, 0.88)');
    grad.addColorStop(0.65, 'rgba(130, 14, 18, 0.65)');
    grad.addColorStop(1, 'rgba(80, 5, 8, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical blood drips
  ctx.strokeStyle = 'rgba(110, 10, 14, 0.78)';
  for (let d = 0; d < 7; d++) {
    const dx = 28 + rand(d * 7 + 50) * 72;
    const dy = 36 + rand(d * 7 + 51) * 24;
    const len = 18 + rand(d * 7 + 52) * 44;
    ctx.lineWidth = 1.5 + rand(d * 7 + 53) * 3;
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx + (rand(d) - 0.5) * 3, dy + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
