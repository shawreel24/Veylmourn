import * as THREE from 'three';
import { buildItemMesh } from '../world/HighPolyModels.js';

const iconCache = new Map();
let sharedRenderer = null;

function getRenderer() {
  if (sharedRenderer) return sharedRenderer;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  sharedRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  sharedRenderer.setSize(128, 128, false);
  return sharedRenderer;
}

/**
 * Renders a crisp 128x128 thumbnail image (data URL) of the actual 3D item mesh.
 */
export function getItemImageUrl(type, tintHex = null) {
  const cacheKey = `${type}_${tintHex || 'default'}`;
  if (iconCache.has(cacheKey)) return iconCache.get(cacheKey);

  try {
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 10);
    cam.position.set(0.28, 0.22, 0.42);
    cam.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.3));
    const dir = new THREE.DirectionalLight(0xffe8cc, 1.8);
    dir.position.set(1, 2, 1.5);
    scene.add(dir);

    const mesh = buildItemMesh(type);
    if (tintHex) {
      mesh.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.color.set(tintHex);
          o.material.emissive?.set(tintHex);
        }
      });
    }
    mesh.rotation.y = 0.5;
    scene.add(mesh);

    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL('image/png');
    iconCache.set(cacheKey, url);
    return url;
  } catch {
    return '';
  }
}

