// Geheimnisse & Events: Mond, Backrooms, Yeti, Spukhaus, Geisterschiff, Friedhof, Atlantis, UFO, Zeus,
// Gartenzwerge, Tornado/Hurrikan, Wildtiere, Weihnachten/Schnee, Adventskalender, Innenräume
import * as THREE from 'three';
import { POI, ll, CITIES, cityByName } from './geo.js';
import { createCreature, createAircraft, createBoat, createHuman, createTree, mat, paint } from './models.js';
import { Ped } from './npc.js';
import { SECRETS, ADVENT, PROPERTIES, FURNITURE, PAINTS } from './data.js';
import { fbm, mulberry32, rnd, pick, fmtMoney, clamp } from './util.js';
import { sfx } from './audio.js';

const MOON_X = 20000, BR_X = -20000, INT_Z = 20000;

export class Secrets {
  constructor(game) { this.game = game; this.scene = game.scene; this.items = []; }

  init() {
    const g = this.game;
    this.isDecember = new Date().getMonth() === 11 || g.opts.forceXmas;
    this.buildMoon(); this.buildBackrooms(); this.buildInterior();
    this.buildPOIs(); this.buildGnomes();
    if (this.isDecember) this.buildXmas();
    this.snow = this.isDecember;
    this.buildSnowfall();
    this.tornadoT = rnd(600, 1100);
  }
  claim(id) {
    const st = this.game.state; if (st.secrets.includes(id)) return false;
    st.secrets.push(id); const s = SECRETS[id];
    this.game.ui.bigText('GEHEIMNIS ENTDECKT', '#b06bff', `${s.name}  +${fmtMoney(s.reward)}`);
    this.game.addMoney(s.reward, s.name); this.game.save(); return true;
  }

  // ---------- Mond ----------
  buildMoon() {
    const W = this.game.world, S = 3000;
    const ground = (x, z) => {
      const lx = x - MOON_X, lz = z;
      let h = fbm(lx / 300, lz / 300, 4) * 40 - 20;
      for (let i = 0; i < 14; i++) { const r = mulberry32(i * 99); const cx = (r() - 0.5) * 2400, cz = (r() - 0.5) * 2400, R = 30 + r() * 120; const d = Math.hypot(lx - cx, lz - cz) / R; if (d < 1.3) h += d < 1 ? -(1 - d * d) * R * 0.25 : (1.3 - d) * R * 0.15; }
      return h;
    };
    W.zones.push({ minx: MOON_X - S / 2, maxx: MOON_X + S / 2, minz: -S / 2, maxz: S / 2, ground });
    const geo = new THREE.PlaneGeometry(S, S, 160, 160); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i) + MOON_X, p.getZ(i)));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6e6e72, roughness: 1, flatShading: true }));
    m.position.x = MOON_X; m.receiveShadow = true; this.scene.add(m);
    this.moonGroup = new THREE.Group(); this.scene.add(this.moonGroup);
    const earth = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ color: 0x3a7bd5, fog: false }));
    earth.position.set(MOON_X + 2000, 1500, -3000); this.moonGroup.add(earth);
    const land = new THREE.Mesh(new THREE.SphereGeometry(302, 16, 8, 0, 1.4, 0.6, 0.9), new THREE.MeshBasicMaterial({ color: 0x4f9a3a, fog: false })); land.position.copy(earth.position); this.moonGroup.add(land);
    const sg = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 1500; i++) { const v = new THREE.Vector3(rnd(-1, 1), rnd(0.05, 1), rnd(-1, 1)).normalize().multiplyScalar(4000); sp.push(v.x + MOON_X, v.y, v.z); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.moonGroup.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 6, sizeAttenuation: false, fog: false })));
    // Mondbasis + Rückkehr-Rakete
    const rocket = createAircraft('rocket'); rocket.position.set(MOON_X + 30, ground(MOON_X + 30, 0), 0); this.scene.add(rocket);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.6 }));
    dome.position.set(MOON_X - 60, ground(MOON_X - 60, 40), 40); this.scene.add(dome);
    this.moonGroup.visible = false;
    this.game.addMarker({ type: 'moonret', x: MOON_X + 30, z: 8, color: 0x66aaff, label: 'Rakete: Zurück zur Erde', icon: 'rocket', onInteract: () => this.leaveMoon() });
    // Raketenbasis auf der Erde
    const [rx, rz] = POI.rocket; const ry = W.height(rx, rz);
    const er = createAircraft('rocket'); er.position.set(rx, ry, rz); this.scene.add(er); this.earthRocket = er;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 50, 4), mat(0x8a2a1a, { metalness: 0.5 })); tower.position.set(rx + 8, ry + 25, rz); this.scene.add(tower);
    W.addCircle(rx, rz, 3.5, ry + 50);
    this.game.addMarker({ type: 'rocket', x: rx, z: rz + 8, color: 0x66aaff, h: 10, label: 'Hydra-Rakete: Flug zum Mond ($25.000)', icon: 'rocket', onInteract: () => this.launchRocket() });
  }
  launchRocket() {
    const g = this.game;
    if (this.launching) return;
    if (!g.spend(25000)) return;
    this.launching = { t: 10 };
    g.ui.toast('Countdown gestartet! Bleib an der Rakete…', 3000);
  }
  updateLaunch(dt) {
    const L = this.launching; if (!L) return;
    const g = this.game, before = Math.ceil(L.t); L.t -= dt;
    if (L.t > 0) { if (Math.ceil(L.t) !== before) { g.ui.bigText(String(Math.ceil(L.t)), '#66aaff'); sfx.ui(); } return; }
    if (!L.lift) { L.lift = 0; g.ui.bigText('ABHEBEN!', '#ff8800'); g.effects.explosion(this.earthRocket.position.clone(), 6, 0, null); }
    L.lift += dt; this.earthRocket.position.y += L.lift * L.lift * dt * 30;
    g.player.pos.copy(this.earthRocket.position).add(new THREE.Vector3(0, 20, 6));
    g.effects.smoke(this.earthRocket.position.clone(), 0xffaa55, 4);
    if (L.lift > 4) { this.earthRocket.position.y = g.world.height(...POI.rocket); this.launching = null; this.enterMoon(); }
  }
  enterMoon() {
    const g = this.game, st = g.state;
    if (g.player.vehicle) g.player.exit();
    st.onMoon = true; g.clearWanted();
    this.moonGroup.visible = true; g.setSkyMode('moon');
    g.player.teleport(MOON_X, undefined, 20);
    g.ui.toast('Willkommen auf dem Mond! Geringe Schwerkraft. Aliens statt Polizei!', 5000);
    for (let i = 0; i < 8; i++) { const a = new Ped(g, MOON_X + rnd(-300, 300), rnd(-300, 300), 'enemy', { kind: 'alien', weapon: 'laser' }); a.home.set(a.pos.x, 0, a.pos.z); a.aggro = false; g.wildlife.push(a); this.items.push({ moonAlien: a }); }
    this.claim('moon');
  }
  leaveMoon(dead) {
    const g = this.game, st = g.state;
    st.onMoon = false; this.moonGroup.visible = false; g.setSkyMode('day');
    g.wildlife.filter(w => w.kind === 'alien').forEach(w => w.remove()); g.wildlife = g.wildlife.filter(w => !w.removed);
    g.peds.filter(w => w.kind === 'alien').forEach(w => w.remove()); g.peds = g.peds.filter(w => !w.removed);
    g.clearWanted();
    if (!dead) { const [rx, rz] = POI.rocket; g.player.teleport(rx + 15, undefined, rz + 15); g.ui.toast('Zurück auf der Erde.'); }
  }

  // ---------- Backrooms ----------
  buildBackrooms() {
    const W = this.game.world, N = 14, C = 10, H = 4;
    W.zones.push({ minx: BR_X - 100, maxx: BR_X + N * C + 100, minz: -100, maxz: N * C + 100, ground: () => 0 });
    const rng = mulberry32(4242);
    const walls = []; const vis = new Array(N * N).fill(false);
    const hw = Array.from({ length: N + 1 }, () => new Array(N).fill(true)), vw = Array.from({ length: N }, () => new Array(N + 1).fill(true));
    const stack = [[0, 0]]; vis[0] = true; let far = [0, 0], depth = 0, best = 0;
    while (stack.length) {
      const [x, z] = stack[stack.length - 1];
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [x + dx, z + dz, dx, dz]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !vis[b * N + a]);
      if (!nb.length) { stack.pop(); continue; }
      const [nx, nz, dx, dz] = nb[Math.floor(rng() * nb.length)];
      if (dx === 1) vw[z][x + 1] = false; if (dx === -1) vw[z][x] = false; if (dz === 1) hw[z + 1][x] = false; if (dz === -1) hw[z][x] = false;
      vis[nz * N + nx] = true; stack.push([nx, nz]);
      if (stack.length > best) { best = stack.length; far = [nx, nz]; }
    }
    // einige Wände zusätzlich entfernen (offener)
    for (let i = 0; i < 40; i++) { const z = 1 + Math.floor(rng() * (N - 1)), x = Math.floor(rng() * N); hw[z][x] = false; }
    const geos = [];
    const addWall = (x0, z0, x1, z1) => { const w = Math.max(0.4, x1 - x0), d = Math.max(0.4, z1 - z0); const gm = new THREE.BoxGeometry(w, H, d); gm.translate((x0 + x1) / 2, H / 2, (z0 + z1) / 2); geos.push(gm); W.addBox(Math.min(x0, x1) - 0.2, Math.min(z0, z1) - 0.2, Math.max(x0, x1) + 0.2, Math.max(z0, z1) + 0.2, H + 50); };
    for (let z = 0; z <= N; z++) for (let x = 0; x < N; x++) if (hw[z][x]) addWall(BR_X + x * C, z * C, BR_X + (x + 1) * C, z * C);
    for (let z = 0; z < N; z++) for (let x = 0; x <= N; x++) if (vw[z][x]) addWall(BR_X + x * C, z * C, BR_X + x * C, (z + 1) * C);
    const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#c9b458'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#b39f45'; for (let i = 0; i < 64; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const group = new THREE.Group();
    for (const gm of geos) { const m = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })); group.add(m); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(N * C, N * C), new THREE.MeshStandardMaterial({ color: 0x8a7a48, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.set(BR_X + N * C / 2, 0.01, N * C / 2); group.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(N * C, N * C), new THREE.MeshStandardMaterial({ color: 0xd8d0a8, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(BR_X + N * C / 2, H, N * C / 2); group.add(ceil);
    for (let z = 0; z < N; z += 2) for (let x = 0; x < N; x += 2) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ color: 0xfffbe0, side: THREE.DoubleSide })); l.rotation.x = Math.PI / 2; l.position.set(BR_X + x * C + C / 2, H - 0.02, z * C + C / 2); group.add(l); }
    const amb = new THREE.PointLight(0xfff2b0, 3, 80, 1); amb.position.set(BR_X + N * C / 2, H - 0.5, N * C / 2); group.add(amb);
    this.scene.add(group);
    const chest = createCreature('chest'); const cx = BR_X + far[0] * C + C / 2, cz = far[1] * C + C / 2; chest.position.set(cx, 0, cz); this.scene.add(chest);
    this.brStart = [BR_X + C / 2, C / 2]; this.brChest = chest;
    this.game.addMarker({ type: 'brchest', x: cx, z: cz + 1.2, y: 0, color: 0xffd700, label: 'Truhe öffnen', icon: null, onInteract: () => { if (this.claim('backrooms')) { chest.rotation.x = -0.3; } else this.game.ui.toast('Die Truhe ist leer…'); } });
    this.game.addMarker({ type: 'brexit', x: BR_X + C / 2, z: 2, y: 0, color: 0xffffff, label: 'Ausgang (zurück nach Athen)', onInteract: () => this.leaveBackrooms() });
    // Glitch-Tür in Athen
    const [dx, dz] = POI.backroomsDoor; const dy = W.height(dx, dz);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xc9b458, emissive: 0x554400 })); door.position.set(dx, dy + 1.2, dz); this.scene.add(door); this.glitchDoor = door;
    this.game.addMarker({ type: 'brdoor', x: dx, z: dz + 1, color: null, radius: 1.5, label: '??? Seltsame gelbe Tür', onInteract: () => this.enterBackrooms() });
  }
  enterBackrooms() {
    const g = this.game; g.state.inBackrooms = true; g.clearWanted(); g.setSkyMode('backrooms');
    g.player.teleport(this.brStart[0], 0.1, this.brStart[1] + 2); g.ui.toast('Du hast die Realität verlassen… Finde die Truhe.', 5000);
  }
  leaveBackrooms() {
    const g = this.game; g.state.inBackrooms = false; g.setSkyMode('day');
    const [dx, dz] = POI.backroomsDoor; g.player.teleport(dx, undefined, dz + 3);
  }

  // ---------- Innenräume der Immobilien ----------
  buildInterior() {
    this.game.world.zones.push({ minx: -200, maxx: 200, minz: INT_Z - 100, maxz: INT_Z + 100, ground: () => 0 });
    this.interior = new THREE.Group(); this.interior.position.set(0, 0, INT_Z); this.scene.add(this.interior);
  }
  enterProperty(prop) {
    const g = this.game, st = g.state; const data = st.propData[prop.id] ?? (st.propData[prop.id] = { paint: 0xf4f2ec, furniture: [] });
    this.curProp = prop;
    this.interior.clear();
    const big = prop.type === 'mansion'; const W = big ? 40 : 22, D = big ? 26 : 14, H = big ? 7 : 4;
    const wallM = new THREE.MeshStandardMaterial({ color: data.paint, roughness: 0.8, side: THREE.DoubleSide });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.25, metalness: 0.1 })); floor.rotation.x = -Math.PI / 2; this.interior.add(floor);
    const ceil = floor.clone(); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.material = new THREE.MeshStandardMaterial({ color: 0xffffff }); this.interior.add(ceil);
    for (const [x, z, w, d] of [[0, -D / 2, W, 0.3], [0, D / 2, W, 0.3], [-W / 2, 0, 0.3, D], [W / 2, 0, 0.3, D]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallM); m.position.set(x, H / 2, z); this.interior.add(m);
    }
    if (!this.intColliders) { this.intColliders = true; const wd = 22, dd = 14; for (const [W2, D2] of [[40, 26]]) { const w = this.game.world; w.addBox(-W2 / 2 - 1, INT_Z - D2 / 2 - 1, W2 / 2 + 1, INT_Z - D2 / 2, 50); w.addBox(-W2 / 2 - 1, INT_Z + D2 / 2, W2 / 2 + 1, INT_Z + D2 / 2 + 1, 50); w.addBox(-W2 / 2 - 1, INT_Z - D2 / 2, -W2 / 2, INT_Z + D2 / 2, 50); w.addBox(W2 / 2, INT_Z - D2 / 2, W2 / 2 + 1, INT_Z + D2 / 2, 50); } }
    const lamp = new THREE.PointLight(0xfff0d0, 8, 60, 1.2); lamp.position.set(0, H - 0.5, 0); this.interior.add(lamp);
    // Möbel
    const slots = [[-W / 2 + 3, -D / 2 + 3], [0, -D / 2 + 3], [W / 2 - 3, -D / 2 + 3], [-W / 2 + 3, 0], [W / 2 - 3, 0], [-W / 2 + 3, D / 2 - 3], [W / 2 - 6, D / 2 - 3], [-4, 2], [4, 2], [0, 4], [-8, -2], [8, -2]];
    data.furniture.forEach((f, i) => { const s = slots[i % slots.length]; const m = this.furnitureMesh(f); m.position.set(s[0], 0, s[1]); this.interior.add(m); });
    if (st.pets.includes('penguin')) { const pg = createCreature('penguin'); pg.scale.setScalar(2); pg.position.set(W / 2 - 3, 0, -2); this.interior.add(pg); }
    if (st.packs.includes('avocado')) { const av = createCreature('avocado'); av.position.set(-W / 2 + 3, 0, 3); this.interior.add(av); }
    // Marker
    this.intMarkers?.forEach(m => g.removeMarker(m));
    const exitZ = INT_Z + D / 2 - 2;
    this.intMarkers = [
      g.addMarker({ type: 'intexit', x: 0, z: exitZ, y: 0, color: 0xffffff, label: 'Haus verlassen', onInteract: () => this.leaveProperty() }),
      g.addMarker({ type: 'locker', x: -W / 2 + 2, z: INT_Z + D / 2 - 2, y: 0, color: 0xff4444, label: 'Waffenlager', onInteract: () => g.ui.openLocker() }),
      g.addMarker({ type: 'deco', x: W / 2 - 2, z: INT_Z + D / 2 - 2, y: 0, color: 0x66ff66, label: 'Einrichten & Streichen', onInteract: () => g.ui.openDecorate(prop) }),
    ];
    st.inInterior = true; g.setSkyMode('interior');
    g.player.teleport(0, 0.1, exitZ - 2);
  }
  furnitureMesh(id) {
    const g = new THREE.Group(); const B = (w, h, d, c, x = 0, y = 0, z = 0, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, o)); m.position.set(x, y, z); g.add(m); };
    switch (id) {
      case 'sofa': B(3, 0.5, 1, 0x3a2a22, 0, 0.35); B(3, 0.8, 0.3, 0x3a2a22, 0, 0.8, -0.4); break;
      case 'tv': B(3, 1.7, 0.1, 0x111111, 0, 1.6, 0, { emissive: 0x223355 }); B(1, 0.6, 0.4, 0x333333, 0, 0.3); break;
      case 'bed': B(2.2, 0.5, 2.6, 0xffffff, 0, 0.35); B(2.2, 1.0, 0.2, 0x5a3a22, 0, 0.6, -1.3); break;
      case 'table': B(2.5, 0.1, 1.2, 0xf0ece4, 0, 0.8, 0, { roughness: 0.2 }); B(0.2, 0.8, 0.2, 0x888888, 0, 0.4); break;
      case 'plant': { const t = createTree(false); t.scale.setScalar(0.25); g.add(t); B(0.8, 0.6, 0.8, 0xb5651d, 0, 0.3); break; }
      case 'pool': B(5, 0.2, 3, 0x33aadd, 0, 0.1, 0, { roughness: 0.05 }); break;
      case 'bar': B(3, 1.1, 0.8, 0x4a2a12, 0, 0.55); for (let i = 0; i < 5; i++) B(0.12, 0.4, 0.12, 0x2a8a3a, -1 + i * 0.5, 1.3); break;
      case 'statue': { const h = createHuman({}); h.traverse(o => { if (o.isMesh) o.material = mat(0xffd700, { metalness: 1, roughness: 0.2 }); }); h.scale.setScalar(1.3); g.add(h); B(1, 0.5, 1, 0x888888, 0, 0.25); h.position.y = 0.5; break; }
      case 'piano': B(1.6, 1, 2, 0x111111, 0, 0.9, 0, { roughness: 0.1 }); break;
      case 'aquarium': { B(3, 2, 1, 0x66ccff, 0, 1, 0, { transparent: true, opacity: 0.5 }); const s = createCreature('shark'); s.scale.setScalar(0.25); s.position.y = 1; s.rotation.y = Math.PI / 2; g.add(s); break; }
      case 'safe': B(1, 1.2, 1, 0x444444, 0, 0.6, 0, { metalness: 0.8 }); break;
      case 'arcade': B(0.9, 1.9, 0.8, 0x6a1fb0, 0, 0.95); B(0.7, 0.5, 0.05, 0x000000, 0, 1.4, 0.41, { emissive: 0x33ff66 }); break;
    }
    return g;
  }
  leaveProperty() {
    const g = this.game, p = this.curProp; g.state.inInterior = false; g.setSkyMode('day');
    this.intMarkers?.forEach(m => g.removeMarker(m)); this.intMarkers = null;
    g.player.teleport(p.x, undefined, p.z + 14);
  }

  // ---------- Orte ----------
  buildPOIs() {
    const g = this.game, W = g.world;
    // Spukhaus
    const [hx, hz] = POI.hauntedHouse; const hy = W.height(hx, hz);
    const house = new THREE.Group();
    const wood = mat(0x3a2a1e, { roughness: 1 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 10), wood); b.position.y = 4; house.add(b);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(10, 6, 4), mat(0x1a1410)); roof.position.y = 11; roof.rotation.y = Math.PI / 4; house.add(roof);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 14, 8), wood); tower.position.set(6, 7, 4); house.add(tower);
    for (const x of [-4, 0, 4]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2), new THREE.MeshBasicMaterial({ color: 0xffaa33 })); w.position.set(x, 5, 5.01); house.add(w); }
    house.position.set(hx, hy, hz); house.rotation.z = 0.03; this.scene.add(house); W.addBox(hx - 7, hz - 5, hx + 7, hz + 5, hy + 8);
    this.addSpot('haunted', hx, hz + 8, 6);
    // Friedhof
    const [cx, cz] = POI.cemetery; const cy = W.height(cx, cz);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.2), mat(0x888888)); t.position.set(cx - 15 + i * 6, cy + 0.6, cz - 10 + j * 6); t.rotation.z = rnd(-0.1, 0.1); this.scene.add(t); }
    const crypt = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 6), mat(0x6a6a6a)); crypt.position.set(cx, cy + 2.5, cz + 14); this.scene.add(crypt); W.addBox(cx - 3, cz + 11, cx + 3, cz + 17, cy + 5);
    this.addSpot('cemetery', cx, cz + 19, 3);
    // Geisterschiff
    const gs = W.findSea(...POI.ghostShip); this.ghostShip = createBoat('ghostship'); this.ghostShip.position.set(gs.x, 0, gs.z); this.scene.add(this.ghostShip);
    // Atlantis (unter Wasser bei Santorini)
    const at = W.findSea(...ll(25.25, 36.3)); const ay = W.height(at.x, at.z);
    const atl = new THREE.Group(); const marble = mat(0xd8e8e0);
    for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 10 - (i % 3) * 3, 10), marble); const a = i / 10 * Math.PI * 2; c.position.set(Math.cos(a) * 12, 4, Math.sin(a) * 12); c.rotation.z = (i % 4 === 0) ? 0.4 : 0; atl.add(c); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc9a227, { metalness: 0.8 })); atl.add(dome);
    atl.position.set(at.x, ay, at.z); this.scene.add(atl);
    this.addSpot('atlantis', at.x, at.z, 25, true);
    // UFO auf Kreta
    const [ux, uz] = ll(24.6, 35.22); const uy = W.height(ux, uz);
    const ufo = new THREE.Group(); const disc = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 8), mat(0xaab0b8, { metalness: 0.9, roughness: 0.2 })); disc.scale.y = 0.25; ufo.add(disc);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x66ffcc, transparent: true, opacity: 0.6, emissive: 0x22aa88 })); cup.position.y = 1.2; ufo.add(cup);
    ufo.position.set(ux, uy + 1, uz); ufo.rotation.z = 0.35; this.scene.add(ufo); this.ufo = ufo;
    this.addSpot('ufo', ux, uz, 14);
    // Goldener Zeus auf dem Olymp
    const [ox, oz] = POI.olympus; const oy = W.height(ox, oz);
    const zeus = createHuman({}); zeus.traverse(o => { if (o.isMesh) o.material = mat(0xffd700, { metalness: 1, roughness: 0.15 }); }); zeus.scale.setScalar(3); zeus.position.set(ox, oy, oz); this.scene.add(zeus);
    this.addSpot('zeus', ox, oz, 9);
  }
  addSpot(id, x, z, r, under) { this.items.push({ spot: id, x, z, r, under }); }

  buildGnomes() {
    const g = this.game, W = g.world, rng = mulberry32(31337);
    this.gnomes = [];
    const anchors = CITIES.map(c => [c.x, c.z, c.r * 1.3]).concat(Object.values(POI).map(p => [p[0], p[1], 60]));
    let id = 0, tries = 0;
    while (this.gnomes.length < 30 && tries++ < 3000) {
      const a = anchors[Math.floor(rng() * anchors.length)];
      const ang = rng() * Math.PI * 2, r = rng() * a[2];
      const x = a[0] + Math.cos(ang) * r, z = a[1] + Math.sin(ang) * r;
      const h = W.height(x, z); if (h < 1) continue;
      const y = W.ground(x, z);
      const gid = 'g' + (id++);
      const m = createCreature('gnome'); m.position.set(x, y, z); m.rotation.y = rng() * 6; this.scene.add(m);
      this.gnomes.push({ id: gid, x, z, y, m });
    }
  }

  // ---------- Weihnachten ----------
  buildXmas() {
    const g = this.game;
    for (const name of ['Athen', 'Thessaloniki', 'Patras', 'Heraklion', 'Larisa', 'Mykonos']) {
      const c = cityByName(name); const x = Math.round(c.x / 64) * 64, z = Math.round(c.z / 64) * 64 + 0;
      const t = createTree(true); t.scale.setScalar(name === 'Athen' ? 2.2 : 1.5); t.position.set(x, g.world.ground(x, z), z); this.scene.add(t);
    }
    this.santa = createAircraft('sleigh'); this.santa.scale.setScalar(1.5); this.scene.add(this.santa);
    // Schneemänner
    for (let i = 0; i < 12; i++) {
      const c = pick(CITIES); const x = c.x + rnd(-c.r, c.r) * 0.8, z = c.z + rnd(-c.r, c.r) * 0.8; if (g.world.height(x, z) < 1) continue;
      const s = new THREE.Group(); const w = mat(0xffffff);
      [[0.9, 0.9], [0.65, 2.2], [0.45, 3.2]].forEach(([r, y]) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), w); b.position.y = y; s.add(b); });
      const n = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8), mat(0xff7700)); n.rotation.x = Math.PI / 2; n.position.set(0, 3.2, 0.5); s.add(n);
      s.position.set(x, g.world.ground(x, z), z); this.scene.add(s);
    }
  }
  buildSnowfall() {
    const n = this.game.opts.quality === 'low' ? 1200 : 3000;
    const geo = new THREE.BufferGeometry(); const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = rnd(-60, 60); p[i * 3 + 1] = rnd(0, 40); p[i * 3 + 2] = rnd(-60, 60); }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
    this.snowPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, map: dot, transparent: true, opacity: 0.9, depthWrite: false }));
    this.snowPts.frustumCulled = false; this.scene.add(this.snowPts);
    this.rainPts = new THREE.Points(geo.clone(), new THREE.PointsMaterial({ color: 0x9ab0c8, size: 0.12, transparent: true, opacity: 0.7 }));
    this.rainPts.frustumCulled = false; this.rainPts.visible = false; this.scene.add(this.rainPts);
  }
  claimAdvent(day) {
    const g = this.game, st = g.state, now = new Date();
    if (!(now.getMonth() === 11 || g.opts.forceXmas) || day > now.getDate()) { g.ui.toast(`Türchen ${day} öffnet am ${day}. Dezember!`); return; }
    if (st.advent.includes(day)) { g.ui.toast('Schon geöffnet'); return; }
    st.advent.push(day);
    const r = ADVENT[day - 1];
    g.grantItem(r);
    g.ui.bigText(`TÜRCHEN ${day}`, '#c0182a', g.describeItem(r));
    g.save();
  }

  // ---------- Tornado / Hurrikan ----------
  startTornado(kind = 'Tornado') {
    const g = this.game, p = g.player.pos;
    if (this.tornado || g.state.onMoon || g.state.inBackrooms || g.state.inInterior) return;
    const grp = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x6a6a70, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(3 + i * 2.6, 2 + i * 2.6, 9, 16, 1, true), m); c.position.y = i * 8.5 + 4; grp.add(c); }
    const a = rnd(0, Math.PI * 2);
    grp.position.set(p.x + Math.cos(a) * 250, 0, p.z + Math.sin(a) * 250);
    this.scene.add(grp);
    this.tornado = { grp, t: 90, kind, dir: Math.atan2(p.x - grp.position.x, p.z - grp.position.z) };
    this.rainPts.visible = true; g.setWeather(true);
    g.ui.bigText(`⚠ ${kind.toUpperCase()}-WARNUNG`, '#ff5500', 'Such Schutz!');
  }
  updateTornado(dt) {
    const T = this.tornado, g = this.game; if (!T) return;
    T.t -= dt; const tp = T.grp.position;
    T.dir += Math.sin(g.time * 0.3) * dt * 0.5;
    const toP = g.player.pos.clone().sub(tp); if (toP.length() > 200) T.dir = Math.atan2(toP.x, toP.z);
    tp.x += Math.sin(T.dir) * 9 * dt; tp.z += Math.cos(T.dir) * 9 * dt; tp.y = g.world.height(tp.x, tp.z);
    T.grp.children.forEach((c, i) => c.rotation.y += dt * (3 + i * 0.3));
    for (let i = 0; i < 3; i++) g.effects.spawn(tp.clone().add(new THREE.Vector3(rnd(-12, 12), rnd(0, 60), rnd(-12, 12))), new THREE.Vector3(rnd(-8, 8), rnd(2, 8), rnd(-8, 8)), 0x5a4a3a, 0.8, 1.2);
    const pull = (obj, pos, isV) => {
      const d = Math.hypot(pos.x - tp.x, pos.z - tp.z); if (d > 45) return;
      const f = 1 - d / 45; const ang = Math.atan2(pos.x - tp.x, pos.z - tp.z) + dt * 2.5 * f;
      pos.x = tp.x + Math.sin(ang) * Math.max(4, d - dt * 4); pos.z = tp.z + Math.cos(ang) * Math.max(4, d - dt * 4);
      pos.y += dt * 10 * f;
      if (isV) { obj.onGround = false; obj.vy = 2; obj.yaw += dt * 4 * f; obj.damage?.(dt * 60 * f, 'tornado'); }
      else if (obj.damage) obj.damage(dt * 8 * f, 'tornado');
    };
    for (const v of g.vehicles) if (!v.def.deck && !v.isAir && v.cat !== 'boat') pull(v, v.pos, true);
    for (const p of g.peds) if (p.alive) { pull(p, p.pos, false); p.vy = 0; }
    if (g.player.alive) { if (g.player.vehicle) { } else { pull(g.player, g.player.pos, false); g.player.vel.y = Math.max(g.player.vel.y, 0); g.player.onGround = false; } }
    g.effects.shake = Math.max(g.effects.shake, Math.max(0, 0.5 - toP.length() / 300));
    if (T.t <= 0) { this.scene.remove(T.grp); this.tornado = null; this.rainPts.visible = false; g.setWeather(false); g.ui.toast('Das Unwetter ist vorbei.'); }
  }

  // ---------- Wildtiere ----------
  manageWildlife() {
    const g = this.game, p = g.player.pos, W = g.world;
    const near = (pt, r) => Math.hypot(p.x - pt[0], p.z - pt[1]) < r;
    const count = k => g.wildlife.filter(w => w.kind === k && w.alive).length;
    const spawn = (k, x, z, opts = {}) => { const a = new Ped(g, x, z, 'animal', { kind: k, ...opts }); a.home.set(x, 0, z); g.wildlife.push(a); return a; };
    if (near(POI.lagoon, 300) && count('flamingo') < 10) for (let i = 0; i < 10; i++) { const l = W.findLand(POI.lagoon[0] + rnd(-30, 30), POI.lagoon[1] + rnd(-30, 30)); spawn('flamingo', l.x, l.z); }
    if (near(POI.swamp, 300) && count('alligator') < 5) for (let i = 0; i < 5; i++) spawn('alligator', POI.swamp[0] + rnd(-25, 25), POI.swamp[1] + rnd(-25, 25), { health: 250 });
    if (near(POI.olympus, 500) && count('yeti') < 1 && !g.state.secrets.includes('yeti')) { const y = spawn('yeti', POI.olympus[0] + 30, POI.olympus[1] + 20); y.isYeti = true; }
    if ((near(POI.hauntedHouse, 250) || near(POI.cemetery, 250)) && count('ghost') < 5) { const c = near(POI.cemetery, 250) ? POI.cemetery : POI.hauntedHouse; for (let i = 0; i < 4; i++) spawn('ghost', c[0] + rnd(-20, 20), c[1] + rnd(-20, 20), { health: 80 }); }
    if (W.isWater(p.x, p.z) && !g.state.onMoon) {
      if (count('dolphin') < 4) for (let i = 0; i < 3; i++) { const s = W.findSea(p.x + rnd(-80, 80), p.z + rnd(-80, 80)); spawn('dolphin', s.x, s.z, { y: -0.5 }); }
      if (count('shark') < 2) { const s = W.findSea(p.x + rnd(-100, 100), p.z + rnd(-100, 100)); spawn('shark', s.x, s.z, { y: -0.4, health: 300 }); }
    }
    for (const w of g.wildlife) if (!w.follow && !w.isMoon && (w.pos.distanceTo(p) > 600 || w.dead > 20) && w.kind !== 'alien') w.remove();
    g.wildlife = g.wildlife.filter(w => !w.removed);
  }
  onKill(ped) { if (ped.isYeti) this.claim('yeti'); }

  update(dt) {
    const g = this.game, p = g.player.pos, st = g.state;
    this.updateLaunch(dt); this.updateTornado(dt);
    if (!st.onMoon && !st.inBackrooms && !st.inInterior) {
      this.tornadoT -= dt; if (this.tornadoT <= 0) { this.tornadoT = rnd(900, 1500); if (Math.random() < 0.6) this.startTornado(Math.random() < 0.5 ? 'Tornado' : 'Hurrikan'); }
    }
    for (const it of this.items) if (it.spot && !st.secrets.includes(it.spot)) {
      if (Math.hypot(p.x - it.x, p.z - it.z) < it.r && (!it.under || p.y < 0.5 || g.player.swimming)) this.claim(it.spot);
    }
    for (const gn of this.gnomes) {
      if (st.gnomes.includes(gn.id)) { gn.m.visible = false; continue; }
      gn.m.rotation.y += dt;
      if (Math.abs(p.x - gn.x) < 2.5 && Math.abs(p.z - gn.z) < 2.5 && Math.abs(p.y - gn.y) < 4) {
        st.gnomes.push(gn.id); gn.m.visible = false; g.addMoney(10000, 'Gartenzwerg');
        g.ui.toast(`🧙 Gartenzwerg gefunden! ${st.gnomes.length}/30`, 3000);
        if (st.gnomes.length >= 30) this.claim('gnomes'); g.save();
      }
    }
    if (this.ghostShip) {
      const gs = this.ghostShip; gs.position.y = Math.sin(g.time) * 0.4; gs.rotation.z = Math.sin(g.time * 0.7) * 0.05;
      gs.visible = !st.secrets.includes('ghostship') || Math.sin(g.time * 0.1) > 0.3;
      if (gs.visible && Math.hypot(p.x - gs.position.x, p.z - gs.position.z) < 25) this.claim('ghostship');
    }
    if (this.ufo && Math.random() < dt * 4) g.effects.smoke(this.ufo.position.clone().add(new THREE.Vector3(rnd(-3, 3), 1, rnd(-3, 3))), 0x444444, 2);
    if (this.santa) { const c = cityByName('Athen'); const a = g.time * 0.15; this.santa.position.set(c.x + Math.cos(a) * 250, 120 + Math.sin(a * 3) * 10, c.z + Math.sin(a) * 250); this.santa.rotation.y = -a; }
    if (this.glitchDoor) this.glitchDoor.material.emissive.setHex(Math.random() < 0.05 ? 0xffff00 : 0x554400);
    // Schnee/Regen um die Kamera
    const cam = g.camera.position;
    for (const pts of [this.snowPts, this.rainPts]) {
      const show = pts === this.snowPts ? this.snow && !st.onMoon && !st.inBackrooms && !st.inInterior : pts.visible;
      pts.visible = show; if (!show) continue;
      pts.position.set(cam.x, cam.y - 20, cam.z);
      const a = pts.geometry.attributes.position; const fall = pts === this.snowPts ? 2.5 : 30;
      for (let i = 0; i < a.count; i++) { let y = a.getY(i) - fall * dt; if (y < 0) y += 40; a.setY(i, y); if (pts === this.snowPts) a.setX(i, a.getX(i) + Math.sin(g.time + i) * 0.01); }
      a.needsUpdate = true;
    }
  }
}
