/** The photo on a court record: the person as they looked that day, drawn once into a small picture. */
import * as THREE from 'three';
import { Character } from '../character.js';
import { readLook } from '../looks.js';
const made = new Map(), W = 192, H = 224;
/** face: 0 looks at the camera, 1 and 2 are turned to either side. Returns a data URL. */
export function mugshot(renderer, env, look, face = 0) {
  const key = look + face; if (made.has(key)) return made.get(key); const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(17, W / H, 0.1, 10), man = new Character(readLook(look)), target = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), px = new Uint8Array(W * H * 4); scene.background = new THREE.Color('#aeb6b6'); const sun = new THREE.DirectionalLight('#ffffff', 2.2); sun.position.set(0.6, 1.4, 2.4); scene.add(new THREE.HemisphereLight('#ffffff', '#8d8f8c', 1.7), sun, man.root); man.setEnv(env); man.pose(0.016, { speed: 0 }); man.root.rotation.y = [0, 0.9, -0.9][face] || 0;
  man.root.updateMatrixWorld(true); const y = man.head.getWorldPosition(new THREE.Vector3()).y + 0.03; for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3, i % 2 ? 0.004 : 0.008), new THREE.MeshBasicMaterial({ color: '#6f7a7c' })); l.position.set(0, y - 0.35 + i * 0.1, -0.5); scene.add(l); } cam.position.set(0, y + 0.03, 1.9); cam.lookAt(0, y + 0.02, 0);
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.readRenderTargetPixels(target, 0, 0, W, H, px); renderer.setRenderTarget(was); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H), f = (v) => { v /= 255; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
  for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) { const a = ((H - 1 - r) * W + q) * 4, b = (r * W + q) * 4; for (let i = 0; i < 3; i++) d.data[b + i] = f(px[a + i]); d.data[b + 3] = 255; } g.putImageData(d, 0, 0); target.dispose(); man.dispose(); scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) { o.geometry.dispose(); o.material.dispose(); } }); const url = c.toDataURL('image/png'); made.set(key, url); if (made.size > 12) made.delete(made.keys().next().value); return url;
}
