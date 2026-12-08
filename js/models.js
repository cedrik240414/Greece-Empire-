// Prozedurale 3D-Modelle: Menschen, Fahrzeuge, Waffen, Tiere, Objekte. Alle Modelle schauen nach +Z.
import * as THREE from 'three';

export const MQ = { quality: 'high' };
const matCache = new Map();
export function paint(color, opts = {}) {
  const key = 'p' + color + JSON.stringify(opts) + MQ.quality;
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (MQ.quality === 'low') m = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35, ...opts });
  else m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, ...opts });
  matCache.set(key, m); return m;
}
export function mat(color, opts = {}) {
  const key = 'm' + color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts }); matCache.set(key, m); return m;
}
const GLASS = () => mat(0x10161e, { metalness: 0.9, roughness: 0.05 });
const RUBBER = () => mat(0x161616, { roughness: 0.9 });
const CHROME = () => mat(0xdddddd, { metalness: 1, roughness: 0.15 });
const METAL = (c = 0x444a50) => mat(c, { metalness: 0.8, roughness: 0.35 });
const WOOD = () => mat(0x6b4526, { roughness: 0.85 });

function add(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); return o;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const S = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);

// ---------- Mensch ----------
export function createHuman(o = {}) {
  const g = new THREE.Group();
  const skin = mat(o.skin ?? 0xd9a77c), shirt = mat(o.shirt ?? 0x335577), pants = mat(o.pants ?? 0x23272e), shoe = mat(0x1a1a1a);
  const s = o.scale ?? 1;
  const hips = new THREE.Group(); hips.position.y = 0.95; g.add(hips);
  const torso = add(hips, B(0.46, 0.62, 0.26), shirt, 0, 0.36, 0);
  if (o.jacket) add(hips, B(0.5, 0.5, 0.3), mat(o.jacket), 0, 0.42, 0);
  if (o.dress) add(hips, C(0.24, 0.36, 0.55, 10), shirt, 0, -0.15, 0);
  const head = new THREE.Group(); head.position.y = 0.82; hips.add(head);
  add(head, B(0.1, 0.1, 0.1), skin, 0, -0.06, 0);
  add(head, S(0.15, 12, 10), skin, 0, 0.1, 0);
  add(head, B(0.04, 0.03, 0.02), mat(0x111111), -0.055, 0.13, 0.14); add(head, B(0.04, 0.03, 0.02), mat(0x111111), 0.055, 0.13, 0.14);
  if (o.hair !== null) {
    const hair = mat(o.hair ?? 0x2a1b10);
    add(head, S(0.16, 12, 8), hair, 0, 0.15, -0.02).scale.set(1, 0.7, 1);
    if (o.longHair) add(head, B(0.3, 0.4, 0.1), hair, 0, -0.05, -0.13);
  }
  if (o.hat) add(head, C(0.17, 0.17, 0.12), mat(o.hat), 0, 0.28, 0);
  if (o.cap) { add(head, C(0.16, 0.16, 0.1), mat(o.cap), 0, 0.25, 0); add(head, B(0.25, 0.02, 0.14), mat(o.cap), 0, 0.21, 0.14); }
  const mkArm = (side) => {
    const p = new THREE.Group(); p.position.set(side * 0.3, 0.6, 0); hips.add(p);
    add(p, B(0.13, 0.36, 0.13), o.jacket ? mat(o.jacket) : shirt, 0, -0.18, 0);
    const fore = new THREE.Group(); fore.position.y = -0.36; p.add(fore);
    add(fore, B(0.11, 0.3, 0.11), skin, 0, -0.15, 0);
    const hand = new THREE.Group(); hand.position.y = -0.32; fore.add(hand);
    return { p, fore, hand };
  };
  const mkLeg = (side) => {
    const p = new THREE.Group(); p.position.set(side * 0.12, 0, 0); hips.add(p);
    add(p, B(0.17, 0.48, 0.18), pants, 0, -0.24, 0);
    const shin = new THREE.Group(); shin.position.y = -0.48; p.add(shin);
    add(shin, B(0.15, 0.42, 0.16), pants, 0, -0.21, 0);
    add(shin, B(0.16, 0.08, 0.28), shoe, 0, -0.43, 0.05);
    return { p, shin };
  };
  const la = mkArm(-1), ra = mkArm(1), ll = mkLeg(-1), rl = mkLeg(1);
  g.userData.parts = { hips, torso, head, la, ra, ll, rl };
  g.scale.setScalar(s);
  return g;
}
// state: {speed, aim, sit, swim, fall, t}
export function animateHuman(h, st) {
  const P = h.userData.parts; if (!P) return;
  const t = st.t ?? 0, sp = Math.min(st.speed ?? 0, 9);
  const k = sp > 0.2 ? Math.sin(t * (4 + sp * 1.1)) : 0, amp = Math.min(sp / 6, 1) * 0.9;
  P.hips.position.y = 0.95 + (sp > 0.2 ? Math.abs(k) * 0.05 : 0);
  if (st.sit) {
    P.ll.p.rotation.x = -1.45; P.rl.p.rotation.x = -1.45; P.ll.shin.rotation.x = 1.4; P.rl.shin.rotation.x = 1.4;
    P.la.p.rotation.x = -0.9; P.ra.p.rotation.x = -0.9; P.hips.position.y = 0.55; return;
  }
  if (st.swim) {
    P.hips.rotation.x = 1.3; P.la.p.rotation.x = Math.sin(t * 5) * 2; P.ra.p.rotation.x = -Math.sin(t * 5) * 2;
    P.ll.p.rotation.x = Math.sin(t * 8) * 0.4; P.rl.p.rotation.x = -Math.sin(t * 8) * 0.4; return;
  }
  P.hips.rotation.x = st.fall ? 0.3 : 0;
  if (st.dead) { P.hips.rotation.x = -1.5; P.hips.position.y = 0.25; return; }
  P.ll.p.rotation.x = k * amp; P.rl.p.rotation.x = -k * amp;
  P.ll.shin.rotation.x = Math.max(0, -k) * amp * 1.2; P.rl.shin.rotation.x = Math.max(0, k) * amp * 1.2;
  if (st.aim) {
    P.ra.p.rotation.set(-1.5 + (st.aimPitch ?? 0), 0, 0); P.ra.fore.rotation.x = 0;
    P.la.p.rotation.set(-1.4 + (st.aimPitch ?? 0), 0, 0.5); P.la.fore.rotation.x = -0.2;
  } else if (st.melee) {
    P.ra.p.rotation.set(-2.2 + st.melee * 2.5, 0, 0); P.la.p.rotation.x = -k * amp * 0.8;
  } else {
    P.la.p.rotation.set(-k * amp * 0.8, 0, 0); P.ra.p.rotation.set(k * amp * 0.8, 0, 0);
    P.la.fore.rotation.x = -0.25 - amp * 0.3; P.ra.fore.rotation.x = -0.25 - amp * 0.3;
  }
  if (st.fall) { P.la.p.rotation.z = -2.5; P.ra.p.rotation.z = 2.5; } else { P.la.p.rotation.z = 0; if (!st.aim) P.ra.p.rotation.z = 0; }
}

export const CHARACTERS = {
  jack: { name: 'Jack Moretti', skin: 0xd8a47a, shirt: 0x2b2b2b, jacket: 0x111111, pants: 0x2a3140, hair: 0x2a1a0e },
  marco: { name: 'Marco Bellini', skin: 0xc99266, shirt: 0xf2f2f2, jacket: 0x34363f, pants: 0x34363f, hair: 0x111111 },
  sofia: { name: 'Sofia Romano', skin: 0xe2b18c, shirt: 0xb3122e, pants: 0x1c1c22, hair: 0x5a2d12, longHair: true },
};

// ---------- Autos ----------
function wheel(g, x, y, z, r, w = 0.3) {
  const p = new THREE.Group(); p.position.set(x, y, z); g.add(p);
  const sp = new THREE.Group(); p.add(sp);
  add(sp, C(r, r, w, 16), RUBBER(), 0, 0, 0, 0, 0, Math.PI / 2);
  add(sp, C(r * 0.6, r * 0.6, w + 0.02, 10), CHROME(), 0, 0, 0, 0, 0, Math.PI / 2);
  g.userData.wheels.push({ pivot: p, spin: sp, front: z > 0 });
  return p;
}
function taper(geo, topScaleX, topScaleZ, shiftZ = 0) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * topScaleX); p.setZ(i, p.getZ(i) * topScaleZ + shiftZ); }
  geo.computeVertexNormals(); return geo;
}
const CAR_SPECS = {
  small: { L: 3.6, W: 1.7, H: 0.7, cab: [1.9, 0.7, -0.1], wr: 0.33 },
  sedan: { L: 4.7, W: 1.85, H: 0.72, cab: [2.4, 0.62, -0.2], wr: 0.36 },
  suv: { L: 4.8, W: 2.0, H: 1.0, cab: [3.0, 0.8, -0.3], wr: 0.45, high: 0.25 },
  sport: { L: 4.5, W: 2.0, H: 0.55, cab: [1.9, 0.5, -0.3], wr: 0.36, spoiler: true },
  super: { L: 4.6, W: 2.05, H: 0.5, cab: [1.7, 0.45, 0.0], wr: 0.36, spoiler: true },
  van: { L: 5.2, W: 2.0, H: 1.0, cab: [4.0, 1.1, -0.4], wr: 0.4 },
  kombi: { L: 4.8, W: 1.85, H: 0.72, cab: [3.0, 0.65, -0.5], wr: 0.36 },
  pickup: { L: 5.3, W: 2.0, H: 0.9, cab: [1.8, 0.8, 0.8], wr: 0.45, bed: true, high: 0.2 },
  retro: { L: 4.0, W: 1.7, H: 0.75, cab: [1.8, 0.65, -0.2], wr: 0.36, retro: true },
  cabrio: { L: 4.4, W: 1.85, H: 0.65, cab: [1.8, 0.4, -0.2], wr: 0.36, cabrio: true },
  taxi: { L: 4.7, W: 1.85, H: 0.72, cab: [2.4, 0.62, -0.2], wr: 0.36, sign: true },
  police: { L: 4.7, W: 1.85, H: 0.72, cab: [2.4, 0.62, -0.2], wr: 0.36, police: true },
  anglia: { L: 3.9, W: 1.6, H: 0.75, cab: [2.0, 0.75, -0.1], wr: 0.34, retro: true },
  minecart: null,
};
export function createCar(kind, color) {
  const s = CAR_SPECS[kind] ?? CAR_SPECS.sedan;
  const g = new THREE.Group(); g.userData.wheels = [];
  const body = paint(color);
  const base = 0.35 + s.wr * 0.4 + (s.high ?? 0);
  const bodyGeo = B(s.W, s.H, s.L);
  const bm = add(g, bodyGeo, body, 0, base + s.H / 2, 0);
  if (s.retro) { add(g, new THREE.CapsuleGeometry(0.42, s.L * 0.55, 6, 12), body, -s.W / 2 + 0.25, base + 0.25, 0, Math.PI / 2); add(g, new THREE.CapsuleGeometry(0.42, s.L * 0.55, 6, 12), body, s.W / 2 - 0.25, base + 0.25, 0, Math.PI / 2); add(g, C(0.12, 0.12, 0.3), CHROME(), 0, base + s.H * 0.6, s.L / 2 + 0.1, Math.PI / 2); }
  // Haube etwas abgeschrägt
  add(g, B(s.W * 0.96, 0.06, s.L * 0.3), body, 0, base + s.H + 0.01, s.L * 0.33, -0.06);
  const [cl, ch, cz] = s.cab;
  if (!s.cabrio) {
    const cg = taper(B(s.W * 0.88, ch, cl), 0.92, 0.72, -0.1);
    add(g, cg, GLASS(), 0, base + s.H + ch / 2, cz);
    add(g, B(s.W * 0.8, 0.07, cl * 0.68), body, 0, base + s.H + ch + 0.02, cz - 0.1);
    // Säulen
    for (const x of [-1, 1]) add(g, B(0.08, ch, 0.1), body, x * s.W * 0.42, base + s.H + ch / 2, cz + cl * 0.36 - 0.1, -0.5);
  } else {
    add(g, B(s.W * 0.86, 0.45, 0.06), GLASS(), 0, base + s.H + 0.22, cz + cl / 2, -0.4);
    add(g, B(s.W * 0.4, 0.5, 0.5), mat(0x3a2a22), -s.W * 0.22, base + s.H + 0.1, cz - 0.2);
    add(g, B(s.W * 0.4, 0.5, 0.5), mat(0x3a2a22), s.W * 0.22, base + s.H + 0.1, cz - 0.2);
  }
  if (s.bed) { add(g, B(s.W * 0.96, 0.4, s.L * 0.4), mat(0x222222), 0, base + s.H + 0.05, -s.L * 0.27); }
  if (s.spoiler) { add(g, B(s.W * 0.9, 0.06, 0.35), body, 0, base + s.H + 0.35, -s.L / 2 + 0.2); for (const x of [-0.6, 0.6]) add(g, B(0.06, 0.32, 0.1), mat(0x111111), x, base + s.H + 0.17, -s.L / 2 + 0.2); }
  // Lichter
  const hl = mat(0xffffee, { emissive: 0xffffcc, emissiveIntensity: 0.6 }), tl = mat(0xff2020, { emissive: 0xaa0000, emissiveIntensity: 0.6 });
  for (const x of [-1, 1]) { add(g, B(0.38, 0.14, 0.05), hl, x * s.W * 0.33, base + s.H * 0.7, s.L / 2 + 0.01); add(g, B(0.38, 0.12, 0.05), tl, x * s.W * 0.33, base + s.H * 0.7, -s.L / 2 - 0.01); }
  add(g, B(s.W * 0.5, 0.18, 0.05), mat(0x111111), 0, base + s.H * 0.35, s.L / 2 + 0.01);
  // Räder
  const wz = s.L / 2 - s.wr - 0.35;
  for (const x of [-1, 1]) for (const z of [-1, 1]) wheel(g, x * (s.W / 2 - 0.12), s.wr, z * wz, s.wr);
  if (s.sign) add(g, B(0.7, 0.22, 0.25), mat(0xffee55, { emissive: 0x665500 }), 0, base + s.H + s.cab[1] + 0.15, cz);
  if (s.police) {
    const bar = new THREE.Group(); bar.position.set(0, base + s.H + s.cab[1] + 0.12, cz); g.add(bar);
    const r = add(bar, B(0.5, 0.14, 0.25), mat(0xff0000, { emissive: 0xff0000, emissiveIntensity: 1 }), -0.3, 0, 0);
    const b = add(bar, B(0.5, 0.14, 0.25), mat(0x0044ff, { emissive: 0x0044ff, emissiveIntensity: 1 }), 0.3, 0, 0);
    g.userData.siren = [r, b];
    add(g, B(0.02, 0.25, s.L * 0.6), mat(0x1a4fb5), s.W / 2 + 0.005, base + s.H * 0.5, 0);
    add(g, B(0.02, 0.25, s.L * 0.6), mat(0x1a4fb5), -s.W / 2 - 0.005, base + s.H * 0.5, 0);
  }
  g.userData.seatY = base + s.H * 0.3; g.userData.size = [s.W, base + s.H + s.cab[1], s.L];
  return g;
}

export function createMinecart() {
  const g = new THREE.Group(); g.userData.wheels = [];
  const iron = mat(0x6d6d6d, { roughness: 0.6, metalness: 0.5, flatShading: true });
  add(g, B(1.8, 0.15, 2.6), iron, 0, 0.55, 0);
  for (const [x, z, w, d] of [[-0.85, 0, 0.12, 2.6], [0.85, 0, 0.12, 2.6], [0, 1.25, 1.8, 0.12], [0, -1.25, 1.8, 0.12]]) add(g, B(w, 0.8, d), iron, x, 0.95, z);
  for (const x of [-1, 1]) for (const z of [-1, 1]) wheel(g, x * 0.75, 0.3, z * 0.85, 0.3, 0.2);
  g.userData.seatY = 0.6; g.userData.size = [1.8, 1.4, 2.6];
  return g;
}

export function createBike(color, chopper) {
  const g = new THREE.Group(); g.userData.wheels = [];
  const body = paint(color);
  wheel(g, 0, 0.36, 0.85, 0.36, 0.14); wheel(g, 0, 0.36, -0.8, 0.38, 0.2);
  add(g, B(0.35, 0.35, 1.0), body, 0, 0.75, 0.05);
  add(g, B(0.3, 0.12, 0.7), mat(0x1a1a1a), 0, 0.98, -0.3);
  add(g, C(0.04, 0.04, 0.9), CHROME(), 0, 0.85, 0.75, 0.35);
  add(g, C(0.03, 0.03, 0.7), CHROME(), 0, 1.25, 0.6, 0, 0, Math.PI / 2);
  add(g, B(0.25, 0.25, 0.3), METAL(), 0, 0.5, -0.05);
  add(g, C(0.06, 0.06, 0.8), CHROME(), 0.2, 0.45, -0.45, Math.PI / 2);
  add(g, B(0.16, 0.1, 0.05), mat(0xffffee, { emissive: 0xffffaa }), 0, 1.05, 0.95);
  g.userData.seatY = 0.95; g.userData.size = [0.6, 1.3, 2.2]; g.userData.bike = true;
  return g;
}

// ---------- Boote ----------
function hull(L, W, H, color) {
  const geo = B(W, H, L);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), y = p.getY(i);
    if (z > 0) { const f = z / (L / 2); p.setX(i, p.getX(i) * (1 - f * 0.85)); }
    if (y < 0) p.setX(i, p.getX(i) * 0.6);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, paint(color));
}
export function createBoat(kind, color = 0xffffff) {
  const g = new THREE.Group(); g.userData.wheels = [];
  const white = paint(0xffffff), dark = mat(0x1d2530);
  if (kind === 'speedboat') {
    const h = hull(8, 2.6, 1.2, color); h.position.y = 0.4; h.castShadow = true; g.add(h);
    add(g, B(2.2, 0.1, 5), mat(0xe8dcc0), 0, 1.0, -0.6);
    add(g, B(2.2, 0.6, 0.08), GLASS(), 0, 1.3, 1.1, -0.6);
    add(g, B(0.5, 0.6, 0.6), METAL(), 0, 0.9, -3.8);
    g.userData.seatY = 1.0; g.userData.size = [2.6, 2, 8];
  } else if (kind === 'yacht' || kind === 'flyyacht') {
    const h = hull(28, 7, 3, 0xf8f8f8); h.position.y = 0.8; h.castShadow = true; g.add(h);
    add(g, B(6.5, 0.15, 20), mat(0xc8a878), 0, 2.35, -2);
    add(g, B(5.5, 2.4, 13), white, 0, 3.6, -3); add(g, B(5.6, 0.9, 13.1), GLASS(), 0, 3.8, -3);
    add(g, B(4.5, 2, 8), white, 0, 5.9, -4); add(g, B(4.6, 0.8, 8.1), GLASS(), 0, 6.1, -4);
    add(g, B(3.5, 0.2, 5), white, 0, 7.2, -5); add(g, C(0.1, 0.1, 3), METAL(), 0, 8.5, -5);
    add(g, B(3, 0.3, 3), mat(0x3399cc, { roughness: 0.1 }), 0, 2.5, -10); // Pool
    if (kind === 'flyyacht') {
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const e = add(g, C(1.1, 1.1, 2.5, 14), METAL(0x333a44), x * 5, 3, z * 8, Math.PI / 2);
        add(g, C(0.9, 0.9, 0.1, 14), mat(0x66ccff, { emissive: 0x2288ff, emissiveIntensity: 2 }), x * 5, 3, z * 8 - 1.3, Math.PI / 2);
        add(g, B(2.5, 0.3, 0.6), METAL(), x * 3.8, 3, z * 8);
      }
    }
    g.userData.seatY = 4.0; g.userData.size = [7, 9, 28];
  } else if (kind === 'cruise') {
    const h = hull(140, 22, 12, 0x1a2a4a); h.position.y = 2; g.add(h);
    for (let i = 0; i < 6; i++) { add(g, B(20 - i * 0.5, 3, 100 - i * 6), white, 0, 9.5 + i * 3, -8); add(g, B(20.2 - i * 0.5, 0.8, 100.2 - i * 6), dark, 0, 9.8 + i * 3, -8); }
    add(g, C(3, 3.5, 10, 14), paint(0xcc2222), 0, 31, -30);
    add(g, B(8, 0.5, 6), mat(0x3399cc), 0, 26.3, 10);
    g.userData.seatY = 27; g.userData.size = [22, 34, 140]; g.userData.deck = 26;
  } else if (kind === 'carrier') {
    const h = hull(160, 26, 14, 0x6c737a); h.position.y = 2; g.add(h);
    const deck = add(g, B(34, 1, 170), mat(0x4a4f55), 4, 9.5, -2);
    add(g, B(0.4, 0.05, 150), mat(0xffffff), 4, 10.05, -2); add(g, B(0.4, 0.05, 80), mat(0xffee00), 10, 10.05, 10, 0, -0.15);
    add(g, B(6, 14, 24), mat(0x6c737a), 16, 17, -10); add(g, C(0.3, 0.3, 10), METAL(), 16, 29, -10);
    g.userData.seatY = 10.2; g.userData.size = [34, 24, 170]; g.userData.deck = 10;
  } else if (kind === 'sub') {
    add(g, new THREE.CapsuleGeometry(2.2, 22, 8, 16), mat(0x1c1f24, { metalness: 0.6, roughness: 0.4 }), 0, 0, 0, Math.PI / 2);
    add(g, B(1.6, 3.5, 5), mat(0x1c1f24), 0, 3, 2);
    add(g, B(6, 0.2, 1.5), mat(0x1c1f24), 0, 3.5, 2);
    add(g, B(5, 0.2, 1.8), mat(0x1c1f24), 0, 0, -12);
    const prop = new THREE.Group(); prop.position.z = -13.6; g.add(prop);
    for (let i = 0; i < 5; i++) add(prop, B(0.25, 1.6, 0.1), METAL(0xb08d57), 0, 0.8, 0, 0, 0, 0).parent.children.at(-1).rotation.z = i * 1.256;
    g.userData.prop = prop; g.userData.seatY = 1.5; g.userData.size = [4.4, 6, 26];
  } else if (kind === 'ghostship') {
    const gm = mat(0x88ffbb, { transparent: true, opacity: 0.45, emissive: 0x33aa66, emissiveIntensity: 0.6 });
    const h = hull(30, 8, 5, 0x334433); h.material = gm; h.position.y = 1.5; g.add(h);
    for (const z of [-8, 2, 10]) { add(g, C(0.3, 0.4, 22), gm, 0, 12, z); add(g, B(9, 7, 0.1), gm, 0, 15, z); }
    g.userData.size = [8, 24, 30];
  }
  return g;
}

// ---------- Luftfahrzeuge ----------
export function createAircraft(kind, color = 0xdddddd) {
  const g = new THREE.Group(); g.userData.wheels = []; g.userData.rotors = [];
  const body = paint(color);
  if (kind === 'jet' || kind === 'fighter') {
    add(g, C(0.9, 1.1, 12, 14), body, 0, 1.6, 0, Math.PI / 2);
    add(g, new THREE.ConeGeometry(0.9, 3, 14), body, 0, 1.6, 7.5, Math.PI / 2);
    add(g, S(0.75), GLASS(), 0, 2.3, 4).scale.set(1, 0.7, 2);
    const wing = new THREE.Shape(); wing.moveTo(0, 3); wing.lineTo(7, -1.5); wing.lineTo(7, -3); wing.lineTo(0, -2.5); wing.lineTo(-7, -3); wing.lineTo(-7, -1.5); wing.closePath();
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.2, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
    add(g, wg, body, 0, 1.6, 0);
    add(g, B(0.15, 2.8, 2.2), body, 0, 3.0, -5, 0.3);
    add(g, B(5, 0.12, 1.8), body, 0, 1.7, -5.3);
    add(g, C(0.7, 0.6, 0.6, 12), mat(0x222222, { emissive: 0xff5500, emissiveIntensity: 0.5 }), 0, 1.6, -6.2, Math.PI / 2);
    if (kind === 'fighter') for (const x of [-4, 4]) add(g, C(0.15, 0.15, 2.2, 8), mat(0xdddddd), x, 1.3, 0.5, Math.PI / 2);
    for (const [x, z] of [[0, 4], [-1.5, -1], [1.5, -1]]) add(g, C(0.3, 0.3, 0.25, 10), RUBBER(), x, 0.3, z, 0, 0, Math.PI / 2);
    g.userData.seatY = 2; g.userData.size = [14, 4, 16];
  } else if (kind === 'prop' || kind === 'sleigh') {
    if (kind === 'sleigh') {
      const red = paint(0xb3121b);
      add(g, B(1.6, 1.0, 4), red, 0, 1.3, 0); add(g, B(1.6, 1.4, 0.3), red, 0, 1.7, -1.8);
      for (const x of [-0.8, 0.8]) { add(g, B(0.1, 0.1, 4.6), mat(0xffd700, { metalness: 1, roughness: 0.2 }), x, 0.4, 0.2); add(g, B(0.1, 0.6, 0.1), mat(0xffd700, { metalness: 1 }), x, 0.7, 1); add(g, B(0.1, 0.6, 0.1), mat(0xffd700, { metalness: 1 }), x, 0.7, -1); }
      add(g, B(10, 0.15, 1.4), mat(0xffffff), 0, 2.0, 0.6);
      add(g, S(0.5), mat(0x7a5230), 0, 1.6, 2.6); add(g, S(0.12), mat(0xff0000, { emissive: 0xff0000 }), 0, 1.7, 3.1); // Rentiernase vorne
    } else {
      add(g, C(0.7, 0.5, 8, 12), body, 0, 1.6, 0, Math.PI / 2);
      add(g, B(11, 0.15, 1.6), body, 0, 2.0, 0.8);
      add(g, B(0.12, 1.6, 1.4), body, 0, 2.5, -3.6);
      add(g, B(3.5, 0.1, 1), body, 0, 1.7, -3.7);
      add(g, S(0.6), GLASS(), 0, 2.2, 1.2).scale.set(1, 0.7, 1.6);
    }
    const prop = new THREE.Group(); prop.position.set(0, 1.6, kind === 'sleigh' ? 3.3 : 4.1); g.add(prop);
    add(prop, B(2.6, 0.18, 0.05), mat(0x222222), 0, 0, 0);
    g.userData.rotors.push({ obj: prop, axis: 'z' });
    for (const [x, z] of [[0, 3], [-1.2, 0], [1.2, 0]]) add(g, C(0.3, 0.3, 0.2, 10), RUBBER(), x, 0.3, z, 0, 0, Math.PI / 2);
    g.userData.seatY = 1.6; g.userData.size = [11, 3, 9];
  } else if (kind === 'heli' || kind === 'attackheli' || kind === 'policeheli') {
    const c = kind === 'attackheli' ? 0x3b4a32 : kind === 'policeheli' ? 0x1a3f8f : color;
    add(g, S(1.5, 16, 12), paint(c), 0, 1.9, 0.6).scale.set(1, 1, 1.6);
    add(g, S(1.3, 16, 12), GLASS(), 0, 2.1, 1.6).scale.set(0.95, 0.85, 1.0);
    add(g, C(0.35, 0.2, 6, 8), paint(c), 0, 2.2, -4, Math.PI / 2);
    add(g, B(0.1, 1.2, 0.8), paint(c), 0, 2.8, -6.8);
    for (const x of [-0.9, 0.9]) add(g, B(0.1, 0.1, 3.2), METAL(), x, 0.15, 0.5);
    const rotor = new THREE.Group(); rotor.position.set(0, 3.6, 0.5); g.add(rotor);
    for (let i = 0; i < 4; i++) { const b = add(rotor, B(0.35, 0.05, 6), mat(0x222222), 0, 0, 0); b.rotation.y = i * Math.PI / 4 * 2; }
    add(g, C(0.15, 0.15, 0.7), METAL(), 0, 3.3, 0.5);
    const tail = new THREE.Group(); tail.position.set(0.25, 2.6, -6.8); g.add(tail);
    add(tail, B(0.05, 1.6, 0.2), mat(0x222222), 0, 0, 0);
    g.userData.rotors.push({ obj: rotor, axis: 'y' }, { obj: tail, axis: 'x' });
    if (kind === 'attackheli') for (const x of [-1.8, 1.8]) { add(g, B(1.4, 0.1, 0.5), paint(c), x * 0.6, 1.4, 0.4); add(g, C(0.25, 0.25, 1.6, 8), mat(0x222222), x, 1.3, 0.6, Math.PI / 2); }
    if (kind === 'policeheli') add(g, S(0.2), mat(0xffffff, { emissive: 0xffffff }), 0, 0.8, 2.3);
    g.userData.seatY = 1.5; g.userData.size = [3.2, 4, 10];
  } else if (kind === 'blimp') {
    add(g, S(6, 24, 16), paint(0xd8d8d8), 0, 10, 0).scale.set(1, 1, 3.2);
    add(g, B(2.5, 2, 6), paint(0x223355), 0, 3.5, 2);
    for (const [rx, rz] of [[0, 0], [0, Math.PI / 2]]) add(g, B(0.2, 7, 4), paint(0xcc2222), 0, 10, -17, 0, 0, rz);
    const prop = new THREE.Group(); prop.position.set(0, 3.5, -1.2); g.add(prop); add(prop, B(2, 0.12, 0.05), mat(0x222222));
    g.userData.rotors.push({ obj: prop, axis: 'z' });
    g.userData.seatY = 3; g.userData.size = [12, 16, 38];
  } else if (kind === 'broom') {
    add(g, C(0.05, 0.06, 2.4, 8), WOOD(), 0, 1, 0.3, Math.PI / 2);
    add(g, new THREE.ConeGeometry(0.28, 0.9, 10), mat(0xc9a25a), 0, 1, -1.2, -Math.PI / 2);
    g.userData.seatY = 1.0; g.userData.size = [0.6, 1, 3];
  } else if (kind === 'rocket') {
    add(g, C(3, 3, 40, 20), paint(0xf2f2f2), 0, 22, 0);
    add(g, new THREE.ConeGeometry(3, 8, 20), paint(0xcc1111), 0, 46, 0);
    for (let i = 0; i < 4; i++) { const f = add(g, B(0.3, 8, 4), paint(0xcc1111), 0, 5, 0); f.rotation.y = i * Math.PI / 2; f.position.set(Math.sin(i * Math.PI / 2) * 3.5, 5, Math.cos(i * Math.PI / 2) * 3.5); }
    add(g, C(2, 2.6, 2, 16), METAL(), 0, 1, 0);
    g.userData.size = [8, 50, 8];
  }
  return g;
}

export function createTank(color = 0x4f5a3a) {
  const g = new THREE.Group(); g.userData.wheels = [];
  const m = mat(color, { roughness: 0.8, metalness: 0.3 });
  add(g, B(3.4, 1.1, 6.6), m, 0, 1.2, 0);
  for (const x of [-1.6, 1.6]) { add(g, B(0.8, 1.1, 7), mat(0x222222), x, 0.6, 0); for (let i = 0; i < 6; i++) add(g, C(0.45, 0.45, 0.85, 10), METAL(), x, 0.55, -2.7 + i * 1.08, 0, 0, Math.PI / 2); }
  const turret = new THREE.Group(); turret.position.y = 1.75; g.add(turret);
  add(turret, B(2.4, 0.9, 3), m, 0, 0.4, -0.2);
  const barrel = new THREE.Group(); barrel.position.set(0, 0.45, 1.2); turret.add(barrel);
  add(barrel, C(0.16, 0.2, 4.5, 10), m, 0, 0, 2.25, Math.PI / 2);
  add(turret, C(0.3, 0.3, 0.4, 8), m, 0.6, 1.0, -0.5);
  g.userData.turret = turret; g.userData.barrel = barrel; g.userData.seatY = 2; g.userData.size = [3.4, 3, 7];
  return g;
}

// ---------- Waffen (Griff im Ursprung, Lauf nach +Z) ----------
export function createWeapon(id) {
  const g = new THREE.Group();
  const blk = METAL(0x1e1f22), gun = METAL(0x2c2e33), wood = WOOD(), steel = METAL(0x9aa0a6);
  switch (id) {
    case 'fist': break;
    case 'knife': add(g, B(0.04, 0.1, 0.12), blk, 0, 0, 0); add(g, B(0.015, 0.05, 0.25), steel, 0, 0.01, 0.18); break;
    case 'bat': add(g, C(0.05, 0.025, 0.9, 8), wood, 0, 0, 0.4, Math.PI / 2); break;
    case 'katana': add(g, C(0.02, 0.02, 0.25, 6), mat(0x222222), 0, 0, 0, Math.PI / 2); add(g, B(0.1, 0.02, 0.02), mat(0xb8860b), 0, 0, 0.13); add(g, B(0.012, 0.035, 0.85), steel, 0, 0, 0.56); break;
    case 'diamondsword': {
      const dm = mat(0x4ee2ec, { flatShading: true, emissive: 0x0f5a60 });
      add(g, B(0.05, 0.05, 0.2), WOOD(), 0, 0, 0); add(g, B(0.25, 0.05, 0.05), dm, 0, 0, 0.12);
      for (let i = 0; i < 6; i++) add(g, B(0.08, 0.05, 0.1), dm, 0, 0, 0.2 + i * 0.1);
      break;
    }
    case 'wand': add(g, C(0.01, 0.018, 0.38, 6), mat(0x3b2412), 0, 0, 0.18, Math.PI / 2); add(g, S(0.02), mat(0xffffff, { emissive: 0xaaccff, emissiveIntensity: 2 }), 0, 0, 0.38); break;
    case 'pistol': add(g, B(0.05, 0.13, 0.07), blk, 0, -0.05, 0); add(g, B(0.05, 0.06, 0.22), gun, 0, 0.04, 0.06); break;
    case 'revolver': add(g, B(0.05, 0.13, 0.07), wood, 0, -0.05, -0.02); add(g, C(0.045, 0.045, 0.07, 8), steel, 0, 0.03, 0.06, Math.PI / 2); add(g, C(0.015, 0.015, 0.22, 8), steel, 0, 0.05, 0.2, Math.PI / 2); break;
    case 'deagle': add(g, B(0.055, 0.15, 0.08), blk, 0, -0.05, 0); add(g, B(0.06, 0.075, 0.3), steel, 0, 0.05, 0.09); add(g, B(0.02, 0.02, 0.28), blk, 0, 0.095, 0.09); break;
    case 'uzi': add(g, B(0.06, 0.15, 0.06), blk, 0, -0.06, 0.02); add(g, B(0.07, 0.09, 0.3), gun, 0, 0.04, 0.06); add(g, B(0.04, 0.2, 0.04), blk, 0, -0.14, 0.05); add(g, C(0.012, 0.012, 0.06, 6), blk, 0, 0.04, 0.24, Math.PI / 2); break;
    case 'smg': add(g, B(0.06, 0.12, 0.06), blk, 0, -0.06, 0); add(g, B(0.07, 0.1, 0.45), gun, 0, 0.04, 0.1); add(g, B(0.03, 0.22, 0.05), blk, 0, -0.14, 0.15); add(g, B(0.05, 0.06, 0.2), blk, 0, 0.03, -0.18); break;
    case 'shotgun': add(g, B(0.06, 0.12, 0.3), wood, 0, -0.02, -0.25); add(g, B(0.06, 0.08, 0.3), gun, 0, 0.03, 0.08); add(g, C(0.022, 0.022, 0.7, 8), steel, 0, 0.06, 0.45, Math.PI / 2); add(g, C(0.03, 0.03, 0.25, 8), wood, 0, 0.0, 0.35, Math.PI / 2); break;
    case 'dbshotgun': add(g, B(0.07, 0.12, 0.35), wood, 0, -0.03, -0.2); for (const x of [-0.02, 0.02]) add(g, C(0.02, 0.02, 0.65, 8), steel, x, 0.04, 0.38, Math.PI / 2); break;
    case 'rifle': add(g, B(0.06, 0.12, 0.3), blk, 0, 0, -0.25); add(g, B(0.07, 0.11, 0.45), gun, 0, 0.04, 0.12); add(g, C(0.016, 0.016, 0.4, 8), blk, 0, 0.05, 0.55, Math.PI / 2); add(g, B(0.04, 0.18, 0.07), blk, 0, -0.1, 0.12, 0.25); add(g, B(0.03, 0.05, 0.3), blk, 0, 0.12, 0.12); break;
    case 'ak47': add(g, B(0.06, 0.12, 0.3), wood, 0, -0.01, -0.25); add(g, B(0.07, 0.1, 0.4), gun, 0, 0.04, 0.1); add(g, B(0.07, 0.07, 0.25), wood, 0, 0.02, 0.38); add(g, C(0.015, 0.015, 0.35, 8), blk, 0, 0.06, 0.6, Math.PI / 2); { const mg = add(g, B(0.05, 0.22, 0.08), gun, 0, -0.12, 0.17); mg.rotation.x = 0.45; } break;
    case 'sniper': add(g, B(0.06, 0.13, 0.4), mat(0x3a4030), 0, -0.01, -0.3); add(g, B(0.07, 0.1, 0.5), gun, 0, 0.04, 0.12); add(g, C(0.017, 0.017, 0.8, 8), blk, 0, 0.05, 0.75, Math.PI / 2); add(g, C(0.035, 0.035, 0.35, 10), blk, 0, 0.14, 0.12, Math.PI / 2); add(g, C(0.045, 0.045, 0.02, 10), GLASS(), 0, 0.14, 0.3, Math.PI / 2); break;
    case 'mg': add(g, B(0.08, 0.14, 0.3), blk, 0, 0, -0.25); add(g, B(0.1, 0.14, 0.6), gun, 0, 0.04, 0.15); add(g, C(0.03, 0.03, 0.6, 8), blk, 0, 0.06, 0.7, Math.PI / 2); add(g, B(0.15, 0.12, 0.15), METAL(0x5a5a3a), 0.1, -0.06, 0.1); break;
    case 'minigun': {
      add(g, B(0.16, 0.18, 0.4), gun, 0, 0, -0.05); add(g, B(0.04, 0.2, 0.06), blk, 0, 0.18, -0.05);
      const sp = new THREE.Group(); sp.position.z = 0.15; g.add(sp);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(sp, C(0.018, 0.018, 0.8, 6), steel, Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.4, Math.PI / 2); }
      add(sp, C(0.09, 0.09, 0.03, 10), blk, 0, 0, 0.7, Math.PI / 2);
      g.userData.spin = sp; break;
    }
    case 'grenadelauncher': add(g, B(0.07, 0.12, 0.25), blk, 0, -0.02, -0.2); add(g, C(0.09, 0.09, 0.16, 6), gun, 0, 0.03, 0.05, Math.PI / 2); add(g, C(0.045, 0.045, 0.4, 10), blk, 0, 0.05, 0.3, Math.PI / 2); break;
    case 'rpg': add(g, C(0.06, 0.06, 1.1, 10), mat(0x4b5320), 0, 0.08, 0.1, Math.PI / 2); add(g, new THREE.ConeGeometry(0.08, 0.25, 10), mat(0x556b2f), 0, 0.08, 0.78, Math.PI / 2); add(g, B(0.04, 0.15, 0.05), blk, 0, -0.06, 0); break;
    case 'laser': add(g, B(0.09, 0.14, 0.5), mat(0xe8e8f0, { metalness: 0.8, roughness: 0.2 }), 0, 0.03, 0.1); add(g, C(0.035, 0.05, 0.4, 10), mat(0x6600ff, { emissive: 0x8833ff, emissiveIntensity: 1.5 }), 0, 0.05, 0.5, Math.PI / 2); for (let i = 0; i < 3; i++) add(g, C(0.07, 0.07, 0.02, 12), mat(0x00e5ff, { emissive: 0x00e5ff }), 0, 0.05, 0.3 + i * 0.1, Math.PI / 2); break;
    case 'tnt': add(g, B(0.25, 0.25, 0.25), mat(0xcc2222, { flatShading: true }), 0, 0.05, 0.1); add(g, B(0.26, 0.08, 0.26), mat(0xffffff), 0, 0.05, 0.1); break;
    case 'grenade': add(g, S(0.06, 8, 6), mat(0x3b4a2a), 0, 0, 0.05); break;
    case 'avocado': add(g, S(0.08, 10, 8), mat(0x2f5a1c), 0, 0, 0.06).scale.set(1, 1.3, 1); break;
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ---------- Tiere & Kreaturen ----------
export function createCreature(kind) {
  const g = new THREE.Group(); g.userData.legs = [];
  const leg = (parent, x, y, z, w, h, m) => { const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p); add(p, B(w, h, w), m, 0, -h / 2, 0); g.userData.legs.push(p); return p; };
  switch (kind) {
    case 'alligator': {
      const m = mat(0x3d5a2a, { roughness: 0.9 });
      add(g, B(1.0, 0.45, 3.2), m, 0, 0.4, 0); add(g, B(0.7, 0.3, 1.4), m, 0, 0.38, 2.2); add(g, B(0.5, 0.25, 2.2), m, 0, 0.35, -2.5);
      for (let i = 0; i < 6; i++) add(g, B(0.15, 0.15, 0.3), m, 0, 0.7, 1.2 - i * 0.6);
      for (const x of [-0.6, 0.6]) for (const z of [-1, 1]) leg(g, x, 0.3, z, 0.22, 0.3, m);
      add(g, S(0.08), mat(0xffff00), 0.25, 0.6, 2.6); add(g, S(0.08), mat(0xffff00), -0.25, 0.6, 2.6);
      break;
    }
    case 'flamingo': {
      const p = mat(0xff8fb1);
      add(g, S(0.35), p, 0, 1.3, 0).scale.set(0.8, 0.8, 1.3);
      add(g, C(0.05, 0.06, 0.8, 6), p, 0, 1.75, 0.3, 0.3); add(g, S(0.12), p, 0, 2.15, 0.42);
      add(g, new THREE.ConeGeometry(0.05, 0.2, 6), mat(0x222222), 0, 2.08, 0.58, 2.2);
      leg(g, 0.08, 1.05, 0, 0.04, 1.0, mat(0xff6f91)); leg(g, -0.08, 1.05, 0, 0.04, 1.0, mat(0xff6f91));
      break;
    }
    case 'shark': {
      const m = mat(0x6b7a88);
      add(g, S(1, 14, 10), m, 0, 0, 0).scale.set(0.8, 0.8, 3.2);
      add(g, B(0.15, 1.4, 1), m, 0, 1.1, 0, -0.3); add(g, B(0.15, 1.6, 0.8), m, 0, 0.3, -3.2, 0.3);
      add(g, B(2.6, 0.1, 0.7), m, 0, -0.3, 0.6);
      break;
    }
    case 'dolphin': {
      const m = mat(0x8aa0b8);
      add(g, S(0.6, 14, 10), m, 0, 0, 0).scale.set(0.8, 0.8, 3);
      add(g, new THREE.ConeGeometry(0.2, 0.6, 8), m, 0, -0.1, 2.0, Math.PI / 2);
      add(g, B(0.1, 0.7, 0.5), m, 0, 0.6, -0.2, -0.4); add(g, B(1.4, 0.08, 0.4), m, 0, 0, -1.9);
      break;
    }
    case 'yeti': {
      const h = createHuman({ skin: 0xdfe7ee, shirt: 0xf2f6fa, pants: 0xe6edf2, hair: 0xffffff, scale: 2.2 });
      h.traverse(o => { if (o.isMesh) o.material = mat(0xf0f4f8, { roughness: 1, flatShading: true }); });
      g.add(h); g.userData.human = h; break;
    }
    case 'alien': {
      const h = createHuman({ skin: 0x6fe36a, shirt: 0x4a8a46, pants: 0x3a6a36, hair: null, scale: 1.0 });
      h.userData.parts.head.scale.set(1.5, 1.7, 1.4);
      add(h.userData.parts.head, S(0.05), mat(0x000000, { roughness: 0.1 }), -0.07, 0.14, 0.14).scale.set(1, 1.6, 0.5);
      add(h.userData.parts.head, S(0.05), mat(0x000000, { roughness: 0.1 }), 0.07, 0.14, 0.14).scale.set(1, 1.6, 0.5);
      g.add(h); g.userData.human = h; break;
    }
    case 'penguin': {
      add(g, S(0.35), mat(0x111111), 0, 0.5, 0).scale.set(1, 1.5, 0.9);
      add(g, S(0.28), mat(0xffffff), 0, 0.45, 0.08).scale.set(1, 1.5, 0.9);
      add(g, S(0.2), mat(0x111111), 0, 1.05, 0); add(g, new THREE.ConeGeometry(0.06, 0.18, 6), mat(0xffa500), 0, 1.02, 0.22, Math.PI / 2);
      for (const x of [-0.12, 0.12]) add(g, B(0.15, 0.04, 0.2), mat(0xffa500), x, 0.02, 0.08);
      break;
    }
    case 'ghost': {
      const m = mat(0xffffff, { transparent: true, opacity: 0.55, emissive: 0x99aacc, emissiveIntensity: 0.6 });
      add(g, S(0.6), m, 0, 2.2, 0); add(g, C(0.6, 0.8, 1.6, 12, 1, true), m, 0, 1.3, 0);
      add(g, S(0.09), mat(0x000000), -0.2, 2.3, 0.52); add(g, S(0.09), mat(0x000000), 0.2, 2.3, 0.52);
      break;
    }
    case 'gnome': {
      add(g, C(0.22, 0.3, 0.5, 10), mat(0x2255cc), 0, 0.25, 0);
      add(g, S(0.16), mat(0xf1c7a0), 0, 0.62, 0);
      add(g, new THREE.ConeGeometry(0.2, 0.5, 10), mat(0xdd1111), 0, 0.95, 0);
      add(g, new THREE.ConeGeometry(0.15, 0.35, 8), mat(0xffffff), 0, 0.45, 0.12, Math.PI);
      break;
    }
    case 'chest': {
      add(g, B(1.4, 0.8, 0.9), WOOD(), 0, 0.4, 0);
      add(g, C(0.45, 0.45, 1.4, 12, 1, false, 0, Math.PI), WOOD(), 0, 0.8, 0, 0, 0, Math.PI / 2);
      add(g, B(1.45, 0.1, 0.95), mat(0xffd700, { metalness: 1, roughness: 0.2 }), 0, 0.8, 0);
      add(g, B(0.2, 0.25, 0.05), mat(0xffd700, { metalness: 1 }), 0, 0.75, 0.47);
      break;
    }
    case 'avocado': {
      add(g, S(0.9, 14, 12), mat(0x2f5a1c), 0, 1.1, 0).scale.set(1, 1.35, 1);
      add(g, S(0.75, 14, 12), mat(0xc8e07a), 0, 1.0, 0.3).scale.set(1, 1.3, 0.6);
      add(g, S(0.35), mat(0x6b3f1d), 0, 0.85, 0.6);
      break;
    }
  }
  return g;
}

// Leuchtender Marker (Zylinder-Strahl)
export function createMarker(color = 0xffcc00, r = 1.6, h = 6) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), m); cyl.position.y = h / 2; g.add(cyl);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.8, r, 24), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; g.add(ring);
  g.userData.ring = ring;
  return g;
}

export function createTree(xmas) {
  const g = new THREE.Group();
  add(g, C(0.4, 0.5, 1.5, 8), WOOD(), 0, 0.75, 0);
  for (let i = 0; i < 4; i++) add(g, new THREE.ConeGeometry(3.2 - i * 0.7, 3, 10), mat(0x1f5a2a), 0, 2.5 + i * 2, 0);
  if (xmas) {
    const cols = [0xff2020, 0xffd700, 0x2080ff, 0xff60ff, 0xffffff];
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 2 + (i / 26) * 7, r = 3 - (i / 26) * 2.6; add(g, S(0.18, 8, 6), mat(cols[i % 5], { emissive: cols[i % 5], emissiveIntensity: 0.8 }), Math.cos(a) * r, y, Math.sin(a) * r); }
    add(g, new THREE.OctahedronGeometry(0.6), mat(0xffd700, { emissive: 0xffcc00, emissiveIntensity: 1.2 }), 0, 11, 0);
  }
  return g;
}
