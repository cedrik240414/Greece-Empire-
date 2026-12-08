// Waffen, Projektile, Effekte (Partikel, Tracer, Explosionen)
import * as THREE from 'three';
import { rnd } from './util.js';
import { sfx } from './audio.js';

const W = (name, cat, o) => ({ name, cat, ...o });
export const WEAPONS = {
  fist: W('Faust', 'melee', { dmg: 12, rate: 2.5, range: 2, price: 0 }),
  knife: W('Messer', 'melee', { dmg: 40, rate: 2.5, range: 2.2, price: 400 }),
  bat: W('Baseballschläger', 'melee', { dmg: 35, rate: 1.8, range: 2.6, price: 300 }),
  katana: W('Katana', 'melee', { dmg: 70, rate: 1.8, range: 2.8, price: 2500 }),
  pistol: W('Pistole', 'pistol', { dmg: 26, rate: 4, mag: 15, reload: 1.2, spread: 0.012, range: 160, price: 1500, ammoPrice: 60 }),
  revolver: W('Revolver', 'pistol', { dmg: 60, rate: 1.4, mag: 6, reload: 2, spread: 0.008, range: 180, price: 3500, ammoPrice: 80 }),
  deagle: W('Desert Eagle', 'pistol', { dmg: 75, rate: 1.6, mag: 7, reload: 1.6, spread: 0.01, range: 200, price: 6000, ammoPrice: 120 }),
  uzi: W('Uzi', 'smg', { dmg: 16, rate: 14, mag: 32, reload: 1.5, spread: 0.04, range: 110, auto: true, price: 4500, ammoPrice: 90 }),
  smg: W('Maschinenpistole', 'smg', { dmg: 20, rate: 12, mag: 30, reload: 1.6, spread: 0.028, range: 140, auto: true, price: 7500, ammoPrice: 100 }),
  shotgun: W('Pump-Schrotflinte', 'shotgun', { dmg: 14, pellets: 9, rate: 1.2, mag: 8, reload: 2.4, spread: 0.07, range: 45, price: 5000, ammoPrice: 90 }),
  dbshotgun: W('Doppelläufige Flinte', 'shotgun', { dmg: 16, pellets: 12, rate: 2.5, mag: 2, reload: 1.8, spread: 0.1, range: 35, price: 6500, ammoPrice: 70 }),
  rifle: W('Sturmgewehr', 'rifle', { dmg: 30, rate: 9, mag: 30, reload: 1.9, spread: 0.014, range: 260, auto: true, price: 12000, ammoPrice: 150 }),
  ak47: W('AK-47', 'rifle', { dmg: 34, rate: 8, mag: 30, reload: 2.1, spread: 0.02, range: 240, auto: true, price: 11000, ammoPrice: 140 }),
  sniper: W('Scharfschützengewehr', 'sniper', { dmg: 180, rate: 0.7, mag: 5, reload: 2.6, spread: 0.0005, range: 900, scope: true, price: 25000, ammoPrice: 300 }),
  mg: W('Maschinengewehr', 'heavy', { dmg: 32, rate: 11, mag: 100, reload: 3.5, spread: 0.035, range: 260, auto: true, price: 30000, ammoPrice: 400 }),
  minigun: W('Minigun', 'heavy', { dmg: 28, rate: 30, mag: 500, reload: 4, spread: 0.045, range: 260, auto: true, spinup: 0.5, price: 120000, ammoPrice: 1500 }),
  grenadelauncher: W('Granatwerfer', 'heavy', { rate: 1.2, mag: 6, reload: 2.8, range: 200, price: 45000, ammoPrice: 800, proj: { speed: 45, grav: 18, radius: 7, dmg: 180, kind: 'grenade' } }),
  rpg: W('RPG', 'heavy', { rate: 0.6, mag: 1, reload: 2.5, range: 500, price: 80000, ammoPrice: 1500, proj: { speed: 90, grav: 0, radius: 9, dmg: 400, kind: 'rocket' } }),
  laser: W('Laserkanone', 'special', { dmg: 55, rate: 10, mag: 60, reload: 2, spread: 0.002, range: 600, auto: true, beam: true, price: 500000, ammoPrice: 5000 }),
  grenade: W('Granaten', 'throw', { rate: 1, mag: 1, reload: 0.5, price: 6000, ammoPrice: 500, proj: { speed: 22, grav: 18, radius: 7, dmg: 200, kind: 'grenade', fuse: 2.5 } }),
  // Pack-Waffen
  diamondsword: W('Diamantschwert', 'melee', { dmg: 120, rate: 2.2, range: 3, price: 0, pack: 'scholl' }),
  tnt: W('TNT', 'throw', { rate: 0.8, mag: 1, reload: 0.5, price: 0, ammoPrice: 300, pack: 'scholl', proj: { speed: 16, grav: 18, radius: 14, dmg: 450, kind: 'tnt', fuse: 3.2 } }),
  wand: W('Zauberstab', 'special', { rate: 2.5, mag: 999, reload: 0.1, range: 300, price: 0, pack: 'wizard', proj: { speed: 70, grav: 0, radius: 3, dmg: 90, kind: 'spell' } }),
  avocado: W('Avocado-Werfer', 'throw', { rate: 3, mag: 20, reload: 1, price: 0, ammoPrice: 100, pack: 'avocado', proj: { speed: 38, grav: 14, radius: 2.5, dmg: 45, kind: 'avocado' } }),
};
export const WEAPON_ORDER = ['fist', 'knife', 'bat', 'katana', 'diamondsword', 'pistol', 'revolver', 'deagle', 'uzi', 'smg', 'shotgun', 'dbshotgun', 'rifle', 'ak47', 'sniper', 'mg', 'minigun', 'grenadelauncher', 'rpg', 'laser', 'grenade', 'tnt', 'wand', 'avocado'];

// ---------- Partikel ----------
function dotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}
export class Effects {
  constructor(game) {
    this.game = game; this.scene = game.scene;
    this.tex = dotTex();
    this.parts = []; this.pool = [];
    this.tracers = [];
    this.flash = new THREE.PointLight(0xffaa55, 0, 60, 1.5); this.scene.add(this.flash); this.flashT = 0;
    this.shake = 0;
    this.max = game.opts.quality === 'low' ? 150 : 350;
  }
  spawn(pos, vel, color, size, life, grow = 1, additive = false, grav = 0) {
    if (this.parts.length >= this.max) return;
    let s = this.pool.pop();
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false })); }
    s.material.color.setHex(color); s.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; s.material.opacity = 1;
    s.position.copy(pos); s.scale.setScalar(size); s.visible = true; this.scene.add(s);
    this.parts.push({ s, vel, life, max: life, size, grow, grav });
  }
  smoke(pos, color = 0x777777, size = 1.5) { this.spawn(pos, new THREE.Vector3(rnd(-0.5, 0.5), rnd(1, 2.5), rnd(-0.5, 0.5)), color, size, 1.6, 2.5); }
  splash(pos) { this.spawn(pos, new THREE.Vector3(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), 0xffffff, 0.8, 0.6, 1.5, false, 6); }
  sparks(pos, n = 8, color = 0xffcc55) { for (let i = 0; i < n; i++) this.spawn(pos, new THREE.Vector3(rnd(-6, 6), rnd(1, 7), rnd(-6, 6)), color, 0.25, 0.4, 0.5, true, 15); }
  blood(pos) { for (let i = 0; i < 6; i++) this.spawn(pos, new THREE.Vector3(rnd(-2, 2), rnd(0, 3), rnd(-2, 2)), 0x8a0000, 0.3, 0.5, 1, false, 12); }
  magic(pos, color = 0x99ccff) { for (let i = 0; i < 3; i++) this.spawn(pos, new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), color, 0.5, 0.5, 0.2, true); }
  muzzle(pos) { this.spawn(pos, new THREE.Vector3(), 0xffd27a, 0.7, 0.05, 1.5, true); this.flash.position.copy(pos); this.flash.intensity = Math.max(this.flash.intensity, 6); this.flashT = 0.05; }
  tracer(a, b, color = 0xffe9a0, life = 0.06) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    this.scene.add(l); this.tracers.push({ l, life, max: life });
  }
  explosion(pos, radius, dmg, src, opts = {}) {
    const n = this.game.opts.quality === 'low' ? 12 : 26;
    for (let i = 0; i < n; i++) this.spawn(pos.clone().add(new THREE.Vector3(rnd(-1, 1), rnd(0, 1), rnd(-1, 1))), new THREE.Vector3(rnd(-1, 1), rnd(0.2, 1.2), rnd(-1, 1)).multiplyScalar(radius * 1.3), opts.color ?? (i % 3 ? 0xff7a1a : 0xffd04a), radius * 0.35, 0.6, 3, true);
    for (let i = 0; i < n / 2; i++) this.spawn(pos.clone(), new THREE.Vector3(rnd(-3, 3), rnd(2, 6), rnd(-3, 3)), 0x333333, radius * 0.4, 2.2, 3);
    this.flash.position.copy(pos); this.flash.intensity = 40; this.flashT = 0.25;
    const d = this.game.camera.position.distanceTo(pos);
    this.shake = Math.max(this.shake, Math.max(0, 1 - d / (radius * 8)) * 1.2);
    sfx.explosion(Math.max(0.1, 1 - d / 400));
    this.game.radiusDamage(pos, radius, dmg, src);
  }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.s); p.s.visible = false; this.pool.push(p.s); this.parts.splice(i, 1); continue; }
      p.vel.y -= p.grav * dt; p.s.position.addScaledVector(p.vel, dt); p.vel.multiplyScalar(Math.exp(-1.5 * dt));
      const k = p.life / p.max; p.s.material.opacity = k; p.s.scale.setScalar(p.size * (1 + (1 - k) * p.grow));
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.life -= dt;
      if (t.life <= 0) { this.scene.remove(t.l); t.l.geometry.dispose(); t.l.material.dispose(); this.tracers.splice(i, 1); } else t.l.material.opacity = t.life / t.max;
    }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.intensity = 0; }
    this.shake = Math.max(0, this.shake - dt * 2);
  }
}

// ---------- Projektile / Treffer ----------
const _inv = new THREE.Quaternion(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
function rayBox(o, d, half) {
  let tmin = -Infinity, tmax = Infinity;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-8) { if (o[a] < -half[a] || o[a] > half[a]) return null; continue; }
    let t1 = (-half[a] - o[a]) / d[a], t2 = (half[a] - o[a]) / d[a]; if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return null;
  }
  return tmax < 0 ? null : Math.max(tmin, 0);
}
function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc; if (h < 0) return null; const t = -b - Math.sqrt(h); return t < 0 ? null : t;
}

export class Weapons {
  constructor(game) { this.game = game; this.projectiles = []; }
  // Strahltest gegen alle Ziele (+ Welt). Gibt nächstes Ziel zurück.
  hitTest(origin, dir, range, ignore) {
    const world = this.game.world;
    const wh = world.raycast(origin, dir, range);
    let best = wh ? wh.dist : range, target = null, head = false;
    const c = new THREE.Vector3();
    for (const t of this.game.targets()) {
      if (t === ignore || !t.alive || t.ignoreHits) continue;
      if (t.isVehicle) {
        if (t === ignore?.vehicle) continue;
        const dx = t.pos.x - origin.x, dz = t.pos.z - origin.z; if (dx * dx + dz * dz > (best + t.radius + 5) ** 2) continue;
        _inv.copy(t.mesh.quaternion).invert();
        _o.copy(origin).sub(t.pos).applyQuaternion(_inv); _d.copy(dir).applyQuaternion(_inv);
        _o.y -= t.size[1] / 2;
        const tt = rayBox(_o, _d, { x: t.size[0] / 2, y: t.size[1] / 2, z: t.size[2] / 2 });
        if (tt !== null && tt < best) { best = tt; target = t; head = false; }
      } else {
        const dx = t.pos.x - origin.x, dz = t.pos.z - origin.z; if (dx * dx + dz * dz > (best + 3) ** 2) continue;
        const s = t.scale ?? 1;
        c.copy(t.pos); c.y += 1.15 * s;
        let tt = raySphere(origin, dir, c, (t.bodyR ?? 0.5) * s);
        c.y = t.pos.y + 0.55 * s; const t2 = raySphere(origin, dir, c, 0.45 * s); if (t2 !== null && (tt === null || t2 < tt)) tt = t2;
        if (tt !== null && tt < best) { best = tt; target = t; head = false; }
        c.y = t.pos.y + 1.78 * s; const th = raySphere(origin, dir, c, 0.2 * s);
        if (th !== null && th <= best + 0.3) { best = th; target = t; head = true; }
      }
    }
    return { target, dist: best, head, point: origin.clone().addScaledVector(dir, best), world: !target && !!wh };
  }

  // Schuss: shooter = {pos, isPlayer, vehicle}, origin/dir Welt
  fire(shooter, id, origin, dir, opts = {}) {
    const w = WEAPONS[id]; const fx = this.game.effects;
    if (w.cat === 'melee') {
      const r = this.hitTest(origin, dir, w.range + 0.8, shooter);
      if (r.target) { r.target.damage(w.dmg, shooter.src ?? shooter, false, dir); fx.blood(r.point); sfx.punch(); }
      return;
    }
    if (w.proj) {
      const sp = w.proj.speed;
      this.projectiles.push({ pos: origin.clone(), vel: dir.clone().multiplyScalar(sp).add(w.proj.grav ? new THREE.Vector3(0, w.proj.kind === 'avocado' ? 4 : 5, 0) : new THREE.Vector3()), p: w.proj, life: w.proj.fuse ?? 8, src: shooter.src ?? shooter, mesh: this.projMesh(w.proj.kind), ignore: shooter });
      sfx.shot(w.proj.kind === 'rocket' ? 'rocket' : 'launch');
      return;
    }
    const pellets = w.pellets ?? 1;
    const spread = (w.spread ?? 0.01) * (opts.aiming ? 0.5 : 1) * (opts.moving ? 1.6 : 1);
    for (let i = 0; i < pellets; i++) {
      const d = dir.clone().add(new THREE.Vector3(rnd(-spread, spread), rnd(-spread, spread), rnd(-spread, spread))).normalize();
      const r = this.hitTest(origin, d, w.range, shooter);
      if (r.target) { r.target.damage(w.dmg * (r.head ? 2.2 : 1), shooter.src ?? shooter, r.head, d); if (!r.target.isVehicle) fx.blood(r.point); else fx.sparks(r.point, 3); }
      else if (r.world) fx.sparks(r.point, 3, 0xcccccc);
      if (w.beam) fx.tracer(origin, r.point, 0xb04bff, 0.12);
      else if (i === 0 || Math.random() < 0.3) fx.tracer(origin.clone().addScaledVector(d, 0.5), r.point);
    }
    fx.muzzle(origin.clone().addScaledVector(dir, 0.3));
    sfx.shot(w.cat, shooter.isPlayer ? 1 : Math.max(0.05, 1 - origin.distanceTo(this.game.camera.position) / 200));
    if (shooter.isPlayer || shooter.src === 'player') this.game.onPlayerShot?.(origin);
  }

  projMesh(kind) {
    let m;
    if (kind === 'rocket' || kind === 'missile' || kind === 'torpedo') m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, kind === 'torpedo' ? 2 : 1, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x556644 }));
    else if (kind === 'tnt') m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xcc2222 }));
    else if (kind === 'avocado') m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6).scale(1, 1.3, 1), new THREE.MeshStandardMaterial({ color: 0x2f5a1c }));
    else if (kind === 'spell') m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3344 }));
    else if (kind === 'shell') m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcc66 }));
    else m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0x334422 }));
    this.game.scene.add(m); return m;
  }

  vehicleFire(v, kind, c) {
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(v.mesh.quaternion);
    const src = v.driver === 'player' ? 'player' : v;
    let dir = f.clone();
    if (c.aimDir) dir.copy(c.aimDir);
    const origin = v.pos.clone().add(new THREE.Vector3(0, v.size[1] * 0.5, 0)).addScaledVector(f, v.size[2] * 0.55);
    const shooter = { src, isPlayer: src === 'player', vehicle: v };
    if (kind === 'heligun' || kind === 'cannon') {
      const r = this.hitTest(origin, dir.clone().add(new THREE.Vector3(rnd(-0.02, 0.02), rnd(-0.02, 0.02), rnd(-0.02, 0.02))).normalize(), 400, v);
      if (r.target) r.target.damage(35, src, false); else if (r.world) this.game.effects.sparks(r.point, 4);
      this.game.effects.tracer(origin, r.point, 0xffcc55); sfx.shot('heavy', src === 'player' ? 0.6 : 0.3);
      if (src === 'player') this.game.onPlayerShot?.(origin);
      return;
    }
    const P = {
      shell: { speed: 120, grav: 4, radius: 10, dmg: 450, kind: 'shell' },
      missile: { speed: 160, grav: 0, radius: 10, dmg: 500, kind: 'missile', homing: true },
      torpedo: { speed: 40, grav: 0, radius: 12, dmg: 900, kind: 'torpedo', water: true },
    }[kind];
    if (kind === 'shell' && v.mesh.userData.barrel) { const b = v.mesh.userData.barrel; b.getWorldDirection(dir); b.getWorldPosition(origin); origin.addScaledVector(dir, 4.5); }
    if (kind === 'torpedo') origin.y = Math.min(v.pos.y - 1, -1.5);
    this.projectiles.push({ pos: origin, vel: dir.clone().multiplyScalar(P.speed + v.speed * 0.5), p: P, life: 10, src, mesh: this.projMesh(P.kind), ignore: v });
    this.game.effects.muzzle(origin); sfx.shot('rocket');
    if (src === 'player') this.game.onPlayerShot?.(origin);
  }

  update(dt) {
    const world = this.game.world, fx = this.game.effects;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]; const p = pr.p;
      pr.life -= dt;
      if (p.homing && pr.life < 9.7) {
        let best = null, bd = 250;
        for (const t of this.game.targets()) if (t.isVehicle && t !== pr.ignore && t.alive && t.isAir) { const d = t.pos.distanceTo(pr.pos); if (d < bd) { bd = d; best = t; } }
        if (best) { const want = best.pos.clone().sub(pr.pos).normalize().multiplyScalar(pr.vel.length()); pr.vel.lerp(want, Math.min(1, dt * 3)); }
      }
      pr.vel.y -= (p.grav ?? 0) * dt;
      const step = pr.vel.clone().multiplyScalar(dt);
      const len = step.length(), dir = step.clone().normalize();
      let boom = false;
      const r = this.hitTest(pr.pos, dir, len + 0.3, pr.ignore);
      if (r.target || r.world) {
        if (p.fuse && !r.target) { // abprallen
          pr.vel.multiplyScalar(-0.3); pr.vel.y = Math.abs(pr.vel.y) + 1;
        } else { pr.pos.copy(r.point); boom = true; }
      } else pr.pos.add(step);
      if (p.water) { const h = world.height(pr.pos.x, pr.pos.z); pr.pos.y = Math.max(pr.pos.y, h + 0.5); if (h > -0.5 || pr.pos.y > 0) boom = true; if (Math.random() < 0.5) fx.splash(pr.pos.clone()); }
      if (pr.life <= 0) boom = true;
      pr.mesh.position.copy(pr.pos); pr.mesh.lookAt(pr.pos.clone().add(pr.vel));
      if (p.kind === 'rocket' || p.kind === 'missile') fx.smoke(pr.pos.clone(), 0xaaaaaa, 0.6);
      if (p.kind === 'spell') fx.magic(pr.pos.clone(), 0xff4455);
      if (boom) {
        this.game.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
        if (p.kind === 'avocado') { for (let k = 0; k < 10; k++) fx.spawn(pr.pos.clone(), new THREE.Vector3(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), 0x9acd32, 0.4, 0.6, 1, false, 12); this.game.radiusDamage(pr.pos, p.radius, p.dmg, pr.src); sfx.punch(); }
        else if (p.kind === 'spell') { fx.explosion(pr.pos, p.radius, p.dmg, pr.src, { color: 0xff3355 }); }
        else fx.explosion(pr.pos, p.radius, p.dmg, pr.src);
      }
    }
  }
}
