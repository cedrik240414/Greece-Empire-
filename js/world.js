// Welt: Terrain von Griechenland, Wasser, Himmel, Städte, Straßen, Vegetation, Kollision
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { POLYGONS, insideLand, coastDist, CITIES, ROADS_DEF, PEAKS, AIRPORTS, MARINAS, POI, ll, cityByName } from './geo.js';
import { fbm, vnoise, mulberry32, clamp, lerp, smoothstep } from './util.js';

export const BLOCK = 64, STREET = 14;
const X0 = -4300, SIZE = 8800;

// ---------- Spatial Hash für Kollider ----------
class SpatialHash {
  constructor(cell = 32) { this.cell = cell; this.map = new Map(); }
  key(ix, iz) { return (ix + 30000) * 70000 + (iz + 30000); }
  add(o) {
    const c = this.cell;
    const x0 = Math.floor(o.minx / c), x1 = Math.floor(o.maxx / c), z0 = Math.floor(o.minz / c), z1 = Math.floor(o.maxz / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this.key(ix, iz); let a = this.map.get(k); if (!a) { a = []; this.map.set(k, a); } a.push(o);
    }
    return o;
  }
  remove(o) {
    const c = this.cell;
    const x0 = Math.floor(o.minx / c), x1 = Math.floor(o.maxx / c), z0 = Math.floor(o.minz / c), z1 = Math.floor(o.maxz / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = this.map.get(this.key(ix, iz)); if (a) { const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); }
    }
  }
  at(x, z) { return this.map.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))); }
}

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class World {
  constructor(scene, opts) {
    this.scene = scene; this.opts = opts;
    this.N = opts.quality === 'low' ? 384 : 512;
    this.cell = SIZE / (this.N - 1);
    this.colliders = new SpatialHash(32);
    this.roadHash = new SpatialHash(48);
    this.platforms = [];
    this.zones = [];
    this.streets = [];
    this.highways = [];
    this.cityData = [];
    this.landmarks = [];
    this.group = new THREE.Group(); scene.add(this.group);
  }

  build() {
    this.buildHeights();
    this.buildTerrainMesh();
    this.buildWater();
    this.buildRoadsMesh();
    this.buildCities();
    this.buildAirports();
    this.buildMarinas();
    this.buildLandmarks();
    this.buildVegetation();
    this.buildLoops();
    this.buildPrison();
  }

  // ---------- Höhenfeld ----------
  buildHeights() {
    const N = this.N, cell = this.cell;
    const H = this.H = new Float32Array(N * N);
    const landMask = this.landMask = new Uint8Array(N * N);
    const peaks = PEAKS.map(p => { const [x, z] = ll(p[1], p[2]); return { x, z, h: p[3], r: p[4] }; });
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const x = X0 + ix * cell, z = X0 + iz * cell;
      const land = insideLand(x, z);
      const d = coastDist(x, z, 320);
      let h;
      if (land) {
        landMask[iz * N + ix] = 1;
        const inland = smoothstep(0, 260, d);
        const n = fbm(x / 900, z / 900, 4), hills = fbm(x / 230 + 7, z / 230 - 3, 3);
        h = 1.5 + inland * (6 + n * n * 90 * inland + hills * 22);
        for (const p of peaks) {
          const dx = x - p.x, dz = z - p.z, dd = (dx * dx + dz * dz) / (p.r * p.r);
          if (dd < 9) h += p.h * Math.exp(-dd) * (0.75 + 0.5 * vnoise(x / 60, z / 60)) * smoothstep(0, 60, d);
        }
        if (d < 14) h = lerp(0.6, h, d / 14);
      } else {
        h = -1.5 - Math.min(d, 320) * 0.22 - fbm(x / 200, z / 200, 2) * 6;
      }
      H[iz * N + ix] = h;
    }
    this.raw = H.slice();
    // Städte einebnen
    for (const c of CITIES) {
      const ch = clamp(this.sampleRaw(c.x, c.z), 2.5, 30);
      c.y = ch;
      this.flatten(c.x, c.z, c.r * 0.97, c.r * 1.35, ch, true);
    }
    for (const a of AIRPORTS) {
      a.y = clamp(this.sampleRaw(a.x, a.z), 3, 40);
      for (let t = -380; t <= 380; t += 20) {
        const px = a.x + Math.cos(a.rot) * t, pz = a.z + Math.sin(a.rot) * t;
        this.flatten(px, pz, 70, 130, a.y, true);
      }
    }
    // Spezialorte einebnen
    this.flatten(POI.rocket[0], POI.rocket[1], 70, 120, clamp(this.sampleRaw(...POI.rocket), 4, 50), true);
    this.flatten(POI.prison[0], POI.prison[1], 85, 140, clamp(this.sampleRaw(...POI.prison), 4, 50), true);
    for (const k of ['loop1', 'loop2', 'hauntedHouse', 'cemetery']) this.flatten(POI[k][0], POI[k][1], 55, 100, clamp(this.sampleRaw(...POI[k]), 3, 80), true);
    // Straßen
    this.computeRoads();
  }

  sampleRaw(x, z) { return this._bilinear(this.raw, x, z); }
  _bilinear(A, x, z) {
    const N = this.N;
    let fx = (x - X0) / this.cell, fz = (z - X0) / this.cell;
    if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return -80;
    const ix = fx | 0, iz = fz | 0; fx -= ix; fz -= iz;
    const i = iz * N + ix;
    const a = A[i], b = A[i + 1], c = A[i + N], d = A[i + N + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
  flatten(cx, cz, r0, r1, h, landOnly) {
    const N = this.N, cell = this.cell, H = this.H;
    const i0 = Math.max(0, Math.floor((cx - r1 - X0) / cell)), i1 = Math.min(N - 1, Math.ceil((cx + r1 - X0) / cell));
    const j0 = Math.max(0, Math.floor((cz - r1 - X0) / cell)), j1 = Math.min(N - 1, Math.ceil((cz + r1 - X0) / cell));
    for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) {
      const k = iz * N + ix;
      if (landOnly && !this.landMask[k]) continue;
      const x = X0 + ix * cell, z = X0 + iz * cell, d = Math.hypot(x - cx, z - cz);
      const w = 1 - smoothstep(r0, r1, d);
      if (w > 0) H[k] = lerp(H[k], h, w);
    }
  }

  computeRoads() {
    for (const [name, pts] of ROADS_DEF) {
      const P = pts.map(p => typeof p === 'string' ? [cityByName(p).x, cityByName(p).z] : ll(p.lon, p.lat));
      // Catmull-Rom glätten
      const curve = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], 0, p[1])));
      const len = curve.getLength();
      const n = Math.ceil(len / 6);
      const pts3 = curve.getSpacedPoints(n);
      const raw = pts3.map(p => this._bilinear(this.H, p.x, p.z));
      const sm = raw.map((_, i) => {
        let s = 0, c = 0;
        for (let k = -10; k <= 10; k++) { const v = raw[clamp(i + k, 0, raw.length - 1)]; s += Math.max(v, 1.5); c++; }
        return s / c;
      });
      const samples = pts3.map((p, i) => {
        const sea = raw[i] < 0.8;
        return { x: p.x, z: p.z, y: sea ? Math.max(sm[i], 7) : Math.max(sm[i], 1.8), bridge: sea };
      });
      // Brücken weich anfahren
      for (let i = 0; i < samples.length; i++) if (samples[i].bridge) {
        for (let k = -12; k <= 12; k++) { const j = i + k; if (j >= 0 && j < samples.length && !samples[j].bridge) samples[j].y = Math.max(samples[j].y, lerp(7, samples[j].y, Math.abs(k) / 12)); }
      }
      const road = { name, samples, width: 14 };
      this.highways.push(road);
      for (const s of samples) if (!s.bridge) this.flatten(s.x, s.z, 9, 22, s.y, true);
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i], b = samples[i + 1];
        this.roadHash.add({ a, b, minx: Math.min(a.x, b.x) - 8, maxx: Math.max(a.x, b.x) + 8, minz: Math.min(a.z, b.z) - 8, maxz: Math.max(a.z, b.z) + 8 });
      }
    }
  }

  // Terrainhöhe (ohne Straßenbrücken)
  height(x, z) {
    for (const zn of this.zones) if (x > zn.minx && x < zn.maxx && z > zn.minz && z < zn.maxz) return zn.ground(x, z);
    return this._bilinear(this.H, x, z);
  }
  roadDeck(x, z) {
    const segs = this.roadHash.at(x, z); if (!segs) return -Infinity;
    let best = -Infinity;
    for (const s of segs) {
      const { a, b } = s; const dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const px = a.x + dx * t, pz = a.z + dz * t;
      if ((px - x) ** 2 + (pz - z) ** 2 < 56) best = Math.max(best, lerp(a.y, b.y, t) + 0.15);
    }
    return best;
  }
  // Boden für Figuren/Fahrzeuge; y = aktuelle Höhe (für Dächer/Plattformen)
  ground(x, z, y = 1e9) {
    let h = this.height(x, z);
    const d = this.roadDeck(x, z); if (d > h && y > d - 2.5) h = d;
    const cs = this.colliders.at(x, z);
    if (cs) for (const c of cs) {
      if (c.circle) continue;
      if (x > c.minx && x < c.maxx && z > c.minz && z < c.maxz && y >= c.top - 1.2 && c.top > h) h = c.top;
    }
    for (const p of this.platforms) { const ph = p.groundAt(x, z, y); if (ph > h) h = ph; }
    return h;
  }
  isWater(x, z) { return this.height(x, z) < 0 && this.roadDeck(x, z) === -Infinity; }

  // Seitliche Kollision: verschiebt pos aus Gebäuden; gibt Normale zurück oder null
  collide(pos, r, feetY) {
    const cs = this.colliders.at(pos.x, pos.z); if (!cs) return null;
    let hit = null;
    for (const c of cs) {
      if (feetY >= c.top - 0.6 || feetY + 2 < (c.bottom ?? -1e9)) continue;
      if (c.circle) {
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), rr = c.r + r;
        if (d < rr && d > 0.0001) { pos.x = c.x + dx / d * rr; pos.z = c.z + dz / d * rr; hit = { x: dx / d, z: dz / d, c }; }
        continue;
      }
      if (pos.x > c.minx - r && pos.x < c.maxx + r && pos.z > c.minz - r && pos.z < c.maxz + r) {
        const l = pos.x - (c.minx - r), rr = (c.maxx + r) - pos.x, t = pos.z - (c.minz - r), b = (c.maxz + r) - pos.z;
        const m = Math.min(l, rr, t, b);
        if (m === l) { pos.x = c.minx - r; hit = { x: -1, z: 0, c }; }
        else if (m === rr) { pos.x = c.maxx + r; hit = { x: 1, z: 0, c }; }
        else if (m === t) { pos.z = c.minz - r; hit = { x: 0, z: -1, c }; }
        else { pos.z = c.maxz + r; hit = { x: 0, z: 1, c }; }
      }
    }
    return hit;
  }
  addBox(minx, minz, maxx, maxz, top, extra = {}) { return this.colliders.add({ minx, minz, maxx, maxz, top, ...extra }); }
  addCircle(x, z, r, top) { return this.colliders.add({ circle: true, x, z, r, top, minx: x - r, maxx: x + r, minz: z - r, maxz: z + r }); }

  // Strahl gegen Terrain + Gebäude
  raycast(o, d, maxD = 600) {
    const step = 1.5;
    const p = new THREE.Vector3();
    for (let t = 0.5; t < maxD; t += step) {
      p.copy(o).addScaledVector(d, t);
      if (p.y < this.height(p.x, p.z)) return { dist: t, point: p.clone(), type: 'ground' };
      const cs = this.colliders.at(p.x, p.z);
      if (cs) for (const c of cs) {
        if (p.y > c.top || p.y < (c.bottom ?? -1e9)) continue;
        if (c.circle ? ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r) : (p.x > c.minx && p.x < c.maxx && p.z > c.minz && p.z < c.maxz))
          return { dist: t, point: p.clone(), type: 'building' };
      }
    }
    return null;
  }

  nearestCity(x, z) {
    let best = null, bd = Infinity;
    for (const c of CITIES) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } }
    return { city: best, dist: bd };
  }
  cityAt(x, z) { for (const c of CITIES) if (Math.hypot(c.x - x, c.z - z) < c.r) return c; return null; }

  // ---------- Terrain-Mesh ----------
  buildTerrainMesh() {
    const step = this.opts.quality === 'low' ? 2 : 1;
    const n = Math.floor((this.N - 1) / step) + 1;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, n - 1, n - 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(X0 + SIZE / 2, 0, X0 + SIZE / 2);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
    const snow = this.opts.snow;
    const c = new THREE.Color();
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const vi = iz * n + ix, gi = (iz * step) * this.N + ix * step;
      const h = this.H[gi];
      pos.setY(vi, h);
      const x = pos.getX(vi), z = pos.getZ(vi);
      const hx = this.H[Math.min(gi + step, this.H.length - 1)] - h, hz = this.H[Math.min(gi + this.N * step, this.H.length - 1)] - h;
      const slope = Math.hypot(hx, hz) / (this.cell * step);
      const nz = fbm(x / 120, z / 120, 3), field = vnoise(x / 45, z / 45);
      if (h < -0.2) { c.setRGB(0.76, 0.7, 0.5).lerp(new THREE.Color(0.1, 0.25, 0.3), clamp(-h / 25, 0, 1)); }
      else if (h < 2.2 && !this.isCityGround(x, z)) c.setRGB(0.86, 0.8, 0.6);
      else {
        // Felder, Olivenhaine, trockene Hügel
        if (field > 0.62) c.setRGB(0.55 + nz * 0.2, 0.55, 0.22);
        else if (field < 0.25) c.setRGB(0.32, 0.45, 0.18);
        else c.setRGB(0.42 + nz * 0.15, 0.5 + nz * 0.1, 0.24);
        if (h > 70) c.lerp(new THREE.Color(0.38, 0.4, 0.25), smoothstep(70, 130, h));
        if (slope > 0.55) c.lerp(new THREE.Color(0.52, 0.48, 0.42), smoothstep(0.55, 1.1, slope));
        if (h > 160) c.lerp(new THREE.Color(0.6, 0.58, 0.55), smoothstep(160, 210, h));
        const snowLine = snow ? 85 : 230;
        if (h > snowLine) c.lerp(new THREE.Color(0.96, 0.97, 1), smoothstep(snowLine, snowLine + 40, h + nz * 30));
        if (snow && h > 2.2) c.lerp(new THREE.Color(0.93, 0.95, 1), 0.35 + 0.35 * smoothstep(0.3, 0.7, nz));
        if (this.isCityGround(x, z)) c.setRGB(0.62, 0.6, 0.57).lerp(new THREE.Color(1, 1, 1), snow ? 0.4 : 0);
      }
      cols[vi * 3] = c.r; cols[vi * 3 + 1] = c.g; cols[vi * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const detail = canvasTex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let i = 0; i < w * h; i++) { const v = 200 + Math.random() * 55; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
      g.putImageData(img, 0, 0);
    });
    detail.colorSpace = THREE.NoColorSpace;
    detail.repeat.set(SIZE / 6, SIZE / 6);
    mat.map = detail;
    // UVs vom PlaneGeometry: auf 0..1 – Wiederholung per repeat
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.terrain = mesh;
    this.group.add(mesh);
  }
  isCityGround(x, z) {
    for (const c of CITIES) if (Math.hypot(c.x - x, c.z - z) < c.r * 0.97) return true;
    for (const a of AIRPORTS) { const dx = x - a.x, dz = z - a.z; const u = dx * Math.cos(a.rot) + dz * Math.sin(a.rot), v = -dx * Math.sin(a.rot) + dz * Math.cos(a.rot); if (Math.abs(u) < 400 && Math.abs(v) < 70) return true; }
    return false;
  }

  buildWater() {
    const normal = canvasTex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = Math.sin(x / w * Math.PI * 8 + Math.sin(y / h * Math.PI * 6) * 1.5), b = Math.cos(y / h * Math.PI * 10 + Math.sin(x / w * Math.PI * 4));
        img.data[i] = 128 + a * 40 + (Math.random() - 0.5) * 10; img.data[i + 1] = 128 + b * 40; img.data[i + 2] = 255; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    normal.colorSpace = THREE.NoColorSpace;
    normal.repeat.set(600, 600);
    this.waterNormal = normal;
    const mat = new THREE.MeshStandardMaterial({ color: 0x0f6d94, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.86, normalMap: normal, normalScale: new THREE.Vector2(0.35, 0.35) });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), mat);
    water.rotation.x = -Math.PI / 2; water.position.set(100, 0, 0);
    water.receiveShadow = true;
    this.water = water; this.group.add(water);
  }

  roadTexture() {
    if (this._roadTex) return this._roadTex;
    this._roadTex = canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = '#3a3b3d'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},255,0.04)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = '#e8e8e8'; g.fillRect(3, 0, 2, h); g.fillRect(w - 5, 0, 2, h);
      g.fillStyle = '#f2c94c'; g.fillRect(w / 2 - 1, 0, 2, h * 0.5);
    });
    return this._roadTex;
  }
  ribbon(samples, width, yOff = 0.15) {
    const pos = [], uv = [], idx = [];
    let L = 0;
    for (let i = 0; i < samples.length; i++) {
      const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const s = samples[i];
      if (i > 0) L += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
      pos.push(s.x - dz * width / 2, s.y + yOff, s.z + dx * width / 2, s.x + dz * width / 2, s.y + yOff, s.z - dx * width / 2);
      uv.push(0, L / width, 1, L / width);
      if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  buildRoadsMesh() {
    const geos = [], pillars = [];
    for (const r of this.highways) {
      geos.push(this.ribbon(r.samples, r.width));
      r.samples.forEach((s, i) => {
        if (s.bridge && i % 7 === 0) { const p = new THREE.BoxGeometry(3, s.y + 30, 3); p.translate(s.x, (s.y - 30) / 2, s.z); pillars.push(p); }
      });
      // Leitplanken auf Brücken
    }
    const mat = new THREE.MeshStandardMaterial({ map: this.roadTexture(), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; this.group.add(m);
    if (pillars.length) { const pm = new THREE.Mesh(mergeGeometries(pillars), new THREE.MeshStandardMaterial({ color: 0xb8b2a8 })); pm.castShadow = true; this.group.add(pm); }
  }

  // ---------- Städte ----------
  facadeTex() {
    if (this._facade) return this._facade;
    this._facade = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const x = i * 64 + 14, y = j * 64 + 12;
        g.fillStyle = '#2b3d52'; g.fillRect(x, y, 36, 34);
        g.fillStyle = 'rgba(160,200,240,0.55)'; g.fillRect(x + 3, y + 3, 14, 28);
        g.fillStyle = '#d8d4cc'; g.fillRect(x - 6, y + 38, 48, 6); // Balkon
        g.fillStyle = '#9aa4ad'; g.fillRect(x - 6, y + 36, 48, 2);
      }
    });
    return this._facade;
  }
  buildCities() {
    const sides = [], tops = [], domes = [];
    const rng = mulberry32(1234);
    const facadeMat = new THREE.MeshStandardMaterial({ map: this.facadeTex(), vertexColors: true, roughness: 0.75 });
    const roofMat = new THREE.MeshStandardMaterial({ color: this.opts.snow ? 0xf4f6fa : 0x8e8a82, roughness: 0.9 });
    const streetGeos = [];
    const done = [];
    const palettes = {
      metro: [0xf2efe8, 0xe2ddd2, 0xcfd6dc, 0xbfc7cf, 0xe8dcc4, 0xa8b8c8],
      city: [0xf4efe2, 0xeadcc0, 0xf0e2c8, 0xe0c8a8, 0xf8f4ec],
      town: [0xf6f0e4, 0xead4b0, 0xf2e6d0],
      port: [0xe0dcd4, 0xc8c4bc, 0xd8d0c0],
      island: [0xffffff, 0xfbfbf8, 0xf6f6f0],
    };
    for (const city of CITIES) {
      const cd = { city, streets: [], lots: [], parks: [] };
      this.cityData.push(cd);
      const y = city.y;
      const kx0 = Math.floor((city.x - city.r) / BLOCK), kx1 = Math.ceil((city.x + city.r) / BLOCK);
      const kz0 = Math.floor((city.z - city.r) / BLOCK), kz1 = Math.ceil((city.z + city.r) / BLOCK);
      const inCity = (x, z) => Math.hypot(x - city.x, z - city.z) < city.r * 0.97 && this.height(x, z) > 0.8 && !done.some(c => Math.hypot(x - c.x, z - c.z) < c.r * 0.97);
      // Straßenstreifen
      for (let axis = 0; axis < 2; axis++) {
        for (let k = (axis ? kz0 : kx0); k <= (axis ? kz1 : kx1); k++) {
          const c = k * BLOCK; let run = [];
          const flush = () => {
            if (run.length > 2) {
              streetGeos.push(this.ribbon(run, STREET, axis ? 0.1 : 0.08));
              const st = { axis, coord: c, a: axis ? run[0].x : run[0].z, b: axis ? run[run.length - 1].x : run[run.length - 1].z, y, city };
              cd.streets.push(st); this.streets.push(st);
            }
            run = [];
          };
          const lo = (axis ? city.x : city.z) - city.r, hi = (axis ? city.x : city.z) + city.r;
          for (let t = lo; t <= hi; t += 8) {
            const x = axis ? t : c, z = axis ? c : t;
            if (inCity(x, z)) run.push({ x, z, y }); else flush();
          }
          flush();
        }
      }
      // Gebäude
      const pal = palettes[city.style];
      for (let kx = kx0; kx < kx1; kx++) for (let kz = kz0; kz < kz1; kz++) {
        const bx0 = kx * BLOCK + STREET / 2 + 3, bz0 = kz * BLOCK + STREET / 2 + 3, bs = BLOCK - STREET - 6;
        const cx = bx0 + bs / 2, cz = bz0 + bs / 2;
        if (![[bx0, bz0], [bx0 + bs, bz0], [bx0, bz0 + bs], [bx0 + bs, bz0 + bs]].every(p => inCity(p[0], p[1]))) continue;
        const distF = 1 - Math.hypot(cx - city.x, cz - city.z) / city.r;
        if (rng() < 0.1 || (city.name === 'Athen' && Math.hypot(cx - POI.acropolis[0], cz - POI.acropolis[1]) < 70)) { cd.parks.push({ x: cx, z: cz, s: bs }); continue; }
        const split = city.style === 'metro' && distF > 0.5 && rng() < 0.5 ? 1 : (rng() < 0.7 ? 2 : 1);
        const ls = bs / split;
        for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
          const inset = 1 + rng() * 2;
          const x0 = bx0 + i * ls + inset, z0 = bz0 + j * ls + inset, x1 = bx0 + (i + 1) * ls - inset, z1 = bz0 + (j + 1) * ls - inset;
          let hgt;
          switch (city.style) {
            case 'metro': hgt = 10 + rng() * 18 + Math.pow(Math.max(distF, 0), 2.2) * (rng() < 0.3 ? 110 : 45); break;
            case 'city': hgt = 8 + rng() * 16 + distF * 18; break;
            case 'port': hgt = 8 + rng() * 14; break;
            case 'island': hgt = 4 + rng() * 5; break;
            default: hgt = 6 + rng() * 10;
          }
          const col = new THREE.Color(pal[Math.floor(rng() * pal.length)]);
          if (city.style === 'metro' && hgt > 60) col.setHex(rng() < 0.5 ? 0x9fb4c8 : 0xc0c8d0);
          this.addBuildingGeo(sides, tops, x0, z0, x1, z1, y, y + hgt, col);
          this.addBox(x0, z0, x1, z1, y + hgt);
          cd.lots.push({ x0, z0, x1, z1, top: y + hgt });
          if (city.style === 'island' && rng() < 0.15) {
            const d = new THREE.SphereGeometry(Math.min(x1 - x0, z1 - z0) * 0.35, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            d.translate((x0 + x1) / 2, y + hgt, (z0 + z1) / 2); domes.push(d);
          }
        }
      }
      done.push(city);
    }
    const geo = this.finishBuildingGeo(sides, tops);
    const mesh = new THREE.Mesh(geo, [facadeMat, roofMat]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.group.add(mesh);
    if (domes.length) this.group.add(new THREE.Mesh(mergeGeometries(domes), new THREE.MeshStandardMaterial({ color: 0x1f5fbf, roughness: 0.4 })));
    const sm = new THREE.Mesh(mergeGeometries(streetGeos), new THREE.MeshStandardMaterial({ map: this.roadTexture(), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3 }));
    sm.receiveShadow = true; this.group.add(sm);
  }
  addBuildingGeo(sides, tops, x0, z0, x1, z1, y0, y1, col) {
    const w = x1 - x0, d = z1 - z0, h = y1 - y0;
    const faces = [
      [[x0, z1], [x1, z1], [0, 0, 1], w], [[x1, z1], [x1, z0], [1, 0, 0], d],
      [[x1, z0], [x0, z0], [0, 0, -1], w], [[x0, z0], [x0, z1], [-1, 0, 0], d],
    ];
    for (const [a, b, n, len] of faces) {
      const u = Math.max(1, Math.round(len / 8)), v = Math.max(1, Math.round(h / 4));
      sides.push([a[0], y0, a[1], 0, 0, b[0], y0, b[1], u, 0, b[0], y1, b[1], u, v, a[0], y1, a[1], 0, v, n, col]);
    }
    tops.push([x0, z0, x1, z1, y1]);
  }
  finishBuildingGeo(sides, tops) {
    const nV = sides.length * 6 + tops.length * 6;
    const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), uv = new Float32Array(nV * 2), col = new Float32Array(nV * 3);
    let v = 0;
    const put = (x, y, z, u, w, n, c) => { pos.set([x, y, z], v * 3); nor.set(n, v * 3); uv.set([u, w], v * 2); col.set([c.r, c.g, c.b], v * 3); v++; };
    for (const s of sides) {
      const [ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv, dx, dy, dz, du, dv, n, c] = s;
      put(ax, ay, az, au, av, n, c); put(bx, by, bz, bu, bv, n, c); put(cx, cy, cz, cu, cv, n, c);
      put(ax, ay, az, au, av, n, c); put(cx, cy, cz, cu, cv, n, c); put(dx, dy, dz, du, dv, n, c);
    }
    const sideCount = v;
    const white = new THREE.Color(1, 1, 1), up = [0, 1, 0];
    for (const [x0, z0, x1, z1, y] of tops) {
      put(x0, y, z0, 0, 0, up, white); put(x0, y, z1, 0, 0, up, white); put(x1, y, z1, 0, 0, up, white);
      put(x0, y, z0, 0, 0, up, white); put(x1, y, z1, 0, 0, up, white); put(x1, y, z0, 0, 0, up, white);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.addGroup(0, sideCount, 0); g.addGroup(sideCount, nV - sideCount, 1);
    g.computeBoundingSphere();
    return g;
  }

  buildAirports() {
    const tex = canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = '#2f3032'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.fillRect(w / 2 - 2, 0, 4, h * 0.45); g.fillRect(2, 0, 2, h); g.fillRect(w - 4, 0, 2, h);
    });
    tex.repeat.set(1, 10);
    for (const a of AIRPORTS) {
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(50, 720), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
      rw.geometry.rotateX(-Math.PI / 2); rw.rotation.y = Math.PI / 2 - a.rot;
      rw.position.set(a.x, a.y + 0.12, a.z); rw.receiveShadow = true; this.group.add(rw);
      // Terminal + Tower + Hangar
      const ox = -Math.sin(a.rot) * 60, oz = Math.cos(a.rot) * 60;
      const tx = a.x + ox, tz = a.z + oz;
      const term = new THREE.Mesh(new THREE.BoxGeometry(80, 14, 30), new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.3, roughness: 0.4 }));
      term.position.set(tx + Math.cos(a.rot) * 120, a.y + 7, tz + Math.sin(a.rot) * 120); term.rotation.y = -a.rot; term.castShadow = true; this.group.add(term);
      this.addBox(term.position.x - 30, term.position.z - 30, term.position.x + 30, term.position.z + 30, a.y + 14);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 40, 10), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
      tower.position.set(tx - Math.cos(a.rot) * 60, a.y + 20, tz - Math.sin(a.rot) * 60); tower.castShadow = true; this.group.add(tower);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 6, 6, 10), new THREE.MeshStandardMaterial({ color: 0x335577, metalness: 0.8, roughness: 0.1 }));
      cab.position.copy(tower.position).y += 22; this.group.add(cab);
      this.addCircle(tower.position.x, tower.position.z, 4, a.y + 45);
      const hangar = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 40, 16, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8a949e, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
      hangar.rotation.z = Math.PI / 2; hangar.rotation.y = -a.rot;
      hangar.position.set(tx + Math.cos(a.rot) * 220, a.y, tz + Math.sin(a.rot) * 220); this.group.add(hangar);
      a.hangar = { x: hangar.position.x, z: hangar.position.z };
      a.spawn = { x: a.x - Math.cos(a.rot) * 300, z: a.z - Math.sin(a.rot) * 300, yaw: Math.atan2(Math.cos(a.rot), Math.sin(a.rot)) };
      a.heliPad = { x: tx - Math.cos(a.rot) * 120, z: tz - Math.sin(a.rot) * 120 };
    }
  }

  findSea(x, z) {
    for (let r = 0; r < 400; r += 8) for (let a = 0; a < Math.PI * 2; a += 0.3) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (this.height(px, pz) < -3 && this.height(px + 15, pz) < -2 && this.height(px - 15, pz) < -2 && this.height(px, pz + 15) < -2 && this.height(px, pz - 15) < -2) return { x: px, z: pz };
    }
    return { x, z };
  }
  findLand(x, z) {
    for (let r = 0; r < 400; r += 6) for (let a = 0; a < Math.PI * 2; a += 0.3) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (this.height(px, pz) > 1.2) return { x: px, z: pz };
    }
    return { x, z };
  }
  buildMarinas() {
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x8b6a4a, roughness: 0.9 });
    for (const m of MARINAS) {
      const sea = this.findSea(m.x, m.z), land = this.findLand(sea.x, sea.z);
      m.spawn = sea; m.land = land;
      const dx = sea.x - land.x, dz = sea.z - land.z, L = Math.hypot(dx, dz);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4, 1, L + 6), pierMat);
      pier.position.set((sea.x + land.x) / 2, 1.2, (sea.z + land.z) / 2); pier.rotation.y = Math.atan2(dx, dz);
      pier.receiveShadow = true; this.group.add(pier);
      const pm = pier;
      this.platforms.push({ groundAt: (x, z, y) => { const lx = x - pm.position.x, lz = z - pm.position.z; const c = Math.cos(-pm.rotation.y), s = Math.sin(-pm.rotation.y); const u = lx * c + lz * s, v = -lx * s + lz * c; return Math.abs(u) < 2.2 && Math.abs(v) < L / 2 + 3 && y > 0.5 ? 1.7 : -Infinity; } });
    }
  }

  buildLandmarks() {
    const marble = new THREE.MeshStandardMaterial({ color: this.opts.snow ? 0xf0f0f0 : 0xe6dfcc, roughness: 0.7 });
    // Akropolis
    const [ax, az] = POI.acropolis; const ay = this.height(ax, az);
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(34, 46, 16, 14), new THREE.MeshStandardMaterial({ color: 0xa89a80, roughness: 1 }));
    hill.position.set(ax, ay + 8, az); hill.castShadow = hill.receiveShadow = true; this.group.add(hill);
    this.addBox(ax - 33, az - 33, ax + 33, az + 33, ay + 16);
    const temple = this.temple(marble); temple.position.set(ax, ay + 16, az); this.group.add(temple);
    this.addBox(ax - 16, az - 8, ax + 16, az + 8, ay + 30);
    this.landmarks.push({ name: 'Akropolis', x: ax, z: az });
    // Weißer Turm
    const [wx, wz] = POI.whiteTower; const wy = this.height(wx, wz);
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.5, 34, 20), new THREE.MeshStandardMaterial({ color: 0xf4f1ea }));
    wt.position.set(wx, wy + 17, wz); wt.castShadow = true; this.group.add(wt);
    const wt2 = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 8, 16), wt.material); wt2.position.set(wx, wy + 38, wz); this.group.add(wt2);
    this.addCircle(wx, wz, 11.5, wy + 34);
    // Windmühlen auf Mykonos
    const my = cityByName('Mykonos');
    for (let i = 0; i < 5; i++) {
      const x = my.x + 30 + i * 12, z = my.z - my.r - 10 + i * 3; const y = this.height(x, z);
      if (y < 1) continue;
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 9, 12), new THREE.MeshStandardMaterial({ color: 0xffffff })); body.position.y = 4.5; g.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 3, 12), new THREE.MeshStandardMaterial({ color: 0x6b4a2a })); roof.position.y = 10.5; g.add(roof);
      const sails = new THREE.Group(); sails.position.set(0, 9, 3.6);
      for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.1), new THREE.MeshStandardMaterial({ color: 0xf2efe6 })); s.position.y = 3.5; const p = new THREE.Group(); p.rotation.z = k * Math.PI / 3; p.add(s); sails.add(p); }
      g.add(sails); g.userData.spin = sails;
      g.position.set(x, y, z); this.group.add(g); this.landmarks.push({ name: 'Windmühle', obj: g, spin: sails });
      this.addCircle(x, z, 3.5, y + 12);
    }
  }
  temple(mat) {
    const g = new THREE.Group(), geos = [];
    const base = new THREE.BoxGeometry(34, 1.6, 16); base.translate(0, 0.8, 0); geos.push(base);
    for (let i = 0; i < 8; i++) for (const zz of [-6.8, 6.8]) { const c = new THREE.CylinderGeometry(0.75, 0.85, 10, 10); c.translate(-14 + i * 4, 6.6, zz); geos.push(c); }
    for (let i = 1; i < 4; i++) for (const xx of [-14, 14]) { const c = new THREE.CylinderGeometry(0.75, 0.85, 10, 10); c.translate(xx, 6.6, -6.8 + i * 3.4); geos.push(c); }
    const ent = new THREE.BoxGeometry(32, 1.4, 15.5); ent.translate(0, 12.3, 0); geos.push(ent);
    const ped = new THREE.CylinderGeometry(8, 8, 32, 3, 1); ped.rotateZ(Math.PI / 2); ped.scale(1, 0.32, 1); ped.translate(0, 14.3, 0); geos.push(ped);
    const m = new THREE.Mesh(mergeGeometries(geos.map(g => g.toNonIndexed())), mat); m.castShadow = m.receiveShadow = true; g.add(m);
    return g;
  }

  buildVegetation() {
    const q = this.opts.quality;
    const count = q === 'high' ? 9000 : q === 'medium' ? 5000 : 2200;
    const rng = mulberry32(77);
    const snow = this.opts.snow;
    const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2.5, 5); trunk.translate(0, 1.25, 0);
    const olive = new THREE.IcosahedronGeometry(2.2, 0); olive.scale(1, 0.75, 1); olive.translate(0, 3.4, 0);
    const cypress = new THREE.ConeGeometry(1.1, 8, 6); cypress.translate(0, 5.5, 0);
    const pine = new THREE.ConeGeometry(2.6, 7, 7); pine.translate(0, 5.5, 0);
    const kinds = [
      { geo: olive, color: snow ? 0x9fb090 : 0x6b7d3a, list: [] },
      { geo: cypress, color: snow ? 0x7f9a80 : 0x2f4a24, list: [] },
      { geo: pine, color: snow ? 0xe8eef0 : 0x2d5530, list: [] },
    ];
    const trunks = [];
    let tries = 0;
    while (trunks.length < count && tries < count * 8) {
      tries++;
      const x = X0 + rng() * SIZE, z = X0 + rng() * SIZE;
      const h = this.height(x, z);
      if (h < 2.5 || h > 230) continue;
      if (this.isCityGround(x, z) || this.roadDeck(x, z) > -Infinity || this.roadDeck(x + 8, z) > -Infinity || this.roadDeck(x - 8, z) > -Infinity) continue;
      const k = h > 90 ? 2 : (rng() < 0.35 ? 1 : 0);
      const s = 0.8 + rng() * 0.6;
      kinds[k].list.push([x, h - 0.2, z, s, rng() * 6.28]);
      trunks.push([x, h - 0.2, z, s, 0]);
      this.addCircle(x, z, 0.6 * s, h + 6);
    }
    // Parks in Städten
    for (const cd of this.cityData) for (const p of cd.parks) for (let i = 0; i < 6; i++) {
      const x = p.x + (rng() - 0.5) * p.s * 0.8, z = p.z + (rng() - 0.5) * p.s * 0.8, h = cd.city.y;
      kinds[rng() < 0.5 ? 0 : 1].list.push([x, h, z, 0.9, rng() * 6]); trunks.push([x, h, z, 0.9, 0]);
      this.addCircle(x, z, 0.5, h + 6);
    }
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
    const mk = (geo, color, list) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }), list.length);
      list.forEach((t, i) => { e.set(0, t[4], 0); q4.setFromEuler(e); m4.compose(new THREE.Vector3(t[0], t[1], t[2]), q4, new THREE.Vector3(t[3], t[3], t[3])); im.setMatrixAt(i, m4); });
      im.castShadow = this.opts.quality !== 'low'; im.receiveShadow = false;
      im.computeBoundingSphere(); this.group.add(im);
    };
    for (const k of kinds) if (k.list.length) mk(k.geo, k.color, k.list);
    mk(trunk, 0x5a4330, trunks);
  }

  // Looping-Rampen (geskriptete Fahrt)
  buildLoops() {
    this.loops = [];
    for (const key of ['loop1', 'loop2']) {
      const [x, z] = POI[key]; const y = this.height(x, z);
      const yaw = 0.4, R = 16, side = 9;
      const loop = { x, z, y, yaw, R, side };
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      loop.point = (t) => {
        const th = t * Math.PI * 2;
        return new THREE.Vector3(x, y, z).addScaledVector(fwd, R * Math.sin(th)).addScaledVector(right, side * t).add(new THREE.Vector3(0, R * (1 - Math.cos(th)), 0));
      };
      // Mesh
      const pos = [], idx = [], W = 8, n = 80;
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = loop.point(t);
        const a = p.clone().addScaledVector(right, -W / 2), b = p.clone().addScaledVector(right, W / 2);
        const th = t * Math.PI * 2, inward = new THREE.Vector3().addScaledVector(fwd, -Math.sin(th)).add(new THREE.Vector3(0, Math.cos(th), 0));
        a.addScaledVector(inward, -0.3); b.addScaledVector(inward, -0.3);
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xff7a1a, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.4 }));
      mesh.castShadow = true; this.group.add(mesh);
      // Stützen
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, R * 2 + 2, 1), new THREE.MeshStandardMaterial({ color: 0x555555 })); p.position.copy(loop.point(0.5)).addScaledVector(right, s * 6); p.position.y = y + R; this.group.add(p); }
      loop.entry = new THREE.Vector3(x, y, z).addScaledVector(fwd, -3);
      loop.fwd = fwd; loop.right = right;
      this.loops.push(loop);
    }
  }

  buildPrison() {
    const [px, pz] = POI.prison; const py = this.height(px, pz);
    this.prison = { x: px, z: pz, y: py, half: 50 };
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.95 });
    const h = 9, L = 100;
    for (const [dx, dz, w, d] of [[0, -50, L, 2], [0, 50, L, 2], [-50, 0, 2, L], [50, 0, 2, L]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); m.position.set(px + dx, py + h / 2, pz + dz); m.castShadow = true; this.group.add(m);
      this.addBox(px + dx - w / 2, pz + dz - d / 2, px + dx + w / 2, pz + dz + d / 2, py + h + 50);
    }
    const block = new THREE.Mesh(new THREE.BoxGeometry(40, 12, 16), new THREE.MeshStandardMaterial({ color: 0x7a7670 }));
    block.position.set(px, py + 6, pz - 25); block.castShadow = true; this.group.add(block);
    this.addBox(px - 20, pz - 33, px + 20, pz - 17, py + 12);
    for (const [dx, dz] of [[-50, -50], [50, -50], [-50, 50], [50, 50]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 16, 8), wallMat); t.position.set(px + dx, py + 8, pz + dz); this.group.add(t);
    }
    // Tor-Terminal für Befreiung
    this.prison.gate = { x: px, z: pz + 56 };
  }

  update(dt, t) {
    if (this.waterNormal) { this.waterNormal.offset.x = t * 0.004; this.waterNormal.offset.y = t * 0.0025; }
    for (const l of this.landmarks) if (l.spin) l.spin.rotation.z += dt * 0.8;
  }
}

// ---------- Himmel ----------
export function createSky(scene) {
  const geo = new THREE.SphereGeometry(9000, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x2f7fd8) }, horizon: { value: new THREE.Color(0xcfe6f7) }, sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() }, night: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float night; varying vec3 vP;
      void main(){ float h = max(vP.y, 0.0); vec3 c = mix(horizon, top, pow(h, 0.55));
        if (vP.y < 0.0) c = horizon*0.9;
        float s = max(dot(normalize(vP), sunDir), 0.0); c += vec3(1.0,0.9,0.7)*pow(s, 400.0)*2.0 + vec3(1.0,0.8,0.6)*pow(s,8.0)*0.25;
        c = mix(c, vec3(0.0), night);
        gl_FragColor = vec4(c,1.0); }`,
  });
  const sky = new THREE.Mesh(geo, mat); sky.renderOrder = -1; sky.frustumCulled = false;
  scene.add(sky);
  return sky;
}
