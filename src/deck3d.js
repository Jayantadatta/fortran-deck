// The hero: a deck of punch cards holding a real program. Light passes through the holes and their
// shadows fall on the desk. The deck fans toward the pointer; it renders only while something moves.
import * as THREE from 'three';
import { cardCanvas } from './cards.js';

export function mountDeck(host, lines, { reduced = false, onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const aim = new THREE.Vector3(-0.1, 0, -1.5);

  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3020, 0.75));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4);
  key.position.set(-4, 9, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 7; key.shadow.camera.bottom = -7;
  key.shadow.bias = -0.0004; key.shadow.radius = 3;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a45, 0.9);
  rim.position.set(6, 2, -5);
  scene.add(rim);

  const desk = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.32 }));
  desk.rotation.x = -Math.PI / 2; desk.position.y = -0.02; desk.receiveShadow = true;
  scene.add(desk);

  const W = 7.375 * 0.62, H = 3.25 * 0.62;
  const geo = new THREE.PlaneGeometry(W, H);
  const deck = new THREE.Group();
  scene.add(deck);
  const cards = lines.slice(0, 9).map((line, i) => {
    const tex = new THREE.CanvasTexture(cardCanvas(line, 1180, { band: i === 0 ? '#d9532b' : null }));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    m.rotation.x = -Math.PI / 2;
    deck.add(m);
    return m;
  });
  const n = cards.length;

  // targets: a fan that opens toward the pointer
  let spread = reduced ? 1 : 0, spreadT = 1, tiltX = 0, tiltY = 0, tx = 0, ty = 0, drop = reduced ? 1 : 0;
  function layout() {
    cards.forEach((m, i) => {
      const d = Math.min(1, Math.max(0, drop * 1.6 - (n - 1 - i) * 0.07));
      const e = 1 - Math.pow(1 - d, 3);
      m.position.set(i * 0.1 * spread + tiltY * 0.06 * i, 0.03 + (n - i) * 0.07 + (1 - e) * 3.2, -i * 0.46 * spread);
      m.rotation.z = i * 0.03 * spread + tiltY * 0.01 * i;
      if (i === 0) { const lift = spread - 0.2; m.position.y += 0.32 * lift; m.position.z += 0.18 * lift; m.rotation.x = -Math.PI / 2 + 0.11 * lift; }
    });
    deck.rotation.x = tiltX * 0.05;
    deck.rotation.y = -0.16 + tiltY * 0.1;
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const far = w / h < 1 ? 1.55 : w / h < 1.15 ? 1.18 : 1.05;
    camera.position.set(-0.6, 7.4 * far, 7.0 * far);
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    render();
  }
  const render = () => renderer.render(scene, camera);

  let raf = 0, visible = true;
  function tick() {
    raf = 0;
    const s0 = spread, x0 = tiltX, y0 = tiltY, d0 = drop;
    spread += (spreadT - spread) * 0.08;
    tiltX += (tx - tiltX) * 0.08;
    tiltY += (ty - tiltY) * 0.08;
    if (drop < 1) drop = Math.min(1, drop + 0.012);
    layout(); render();
    const moving = Math.abs(spread - s0) + Math.abs(tiltX - x0) + Math.abs(tiltY - y0) + Math.abs(drop - d0) > 0.0004;
    if (moving && visible) raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf && !reduced) raf = requestAnimationFrame(tick); };

  function onMove(e) {
    const r = host.getBoundingClientRect();
    tx = ((e.clientY - r.top) / r.height - 0.5) * -2;
    ty = ((e.clientX - r.left) / r.width - 0.5) * 2;
    spreadT = 1.3; kick();
  }
  function onLeave() { tx = 0; ty = 0; spreadT = 1; kick(); }
  if (!reduced) { host.addEventListener('pointermove', onMove); host.addEventListener('pointerleave', onLeave); }

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  layout(); resize();
  document.fonts && document.fonts.ready.then(() => {   // redraw the card text once IBM Plex Mono is loaded
    cards.forEach((m, i) => { const c = m.material.map.image; const fresh = cardCanvas(lines[i], 1180, { band: i === 0 ? '#d9532b' : null }); c.getContext('2d').clearRect(0, 0, c.width, c.height); c.getContext('2d').drawImage(fresh, 0, 0); m.material.map.needsUpdate = true; });
    render();
  });
  kick();
  if (import.meta.env.DEV) window.__deck = { deck, camera, aim, render, cards, layout };
  onReady && onReady();

  return {
    destroy() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      host.removeEventListener('pointermove', onMove); host.removeEventListener('pointerleave', onLeave);
      cards.forEach(m => { m.material.map.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); });
      geo.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}
