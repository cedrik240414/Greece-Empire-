// NPCs: Fußgänger, Verkehr, Polizei, Gegner, Tiere, Aliens, Yeti, Geister
import * as THREE from 'three';
import { createHuman, animateHuman, createCreature, createWeapon } from './models.js';
import { Vehicle, VEHICLES } from './vehicles.js';
import { BLOCK, STREET } from './world.js';
import { rnd, pick, angDiff, clamp } from './util.js';
import { WEAPONS } from './weapons.js';

const SHIRTS = [0x8a2b2b, 0x2b5a8a, 0xe8e8e8, 0x3a7a3a, 0xd9a03a, 0x6a3a8a, 0x222222, 0xc85a8a, 0x5a8aa8, 0xa86a3a];
const SKINS = [0xf1c8a0, 0xd9a77c, 0xc08a5a, 0x8d5a3a, 0x5a3a28];
const HAIR = [0x111111, 0x3a2412, 0x8a5a2a, 0xd8c07a, 0x777777];

export class Ped {
  constructor(game, x, z, role = 'civ', opts = {}) {
    this.game = game; this.role = role;
    this.kind = opts.kind ?? 'human';
    if (this.kind === 'human') {
      const police = role === 'police', enemy = role === 'enemy', fib = role === 'fib';
      this.mesh = createHuman({
        skin: pick(SKINS), hair: pick(HAIR), longHair: Math.random() < 0.35,
        shirt: police ? 0x1f3f7a : fib ? 0x111111 : enemy ? (opts.color ?? 0x2a2a2a) : pick(SHIRTS),
        pants: police ? 0x1a2238 : fib ? 0x111111 : pick([0x22252e, 0x3a4a6a, 0x5a4a3a, 0x1a1a1a]),
        cap: police ? 0x1a2a4a : undefined, jacket: fib ? 0x0d0d0d : enemy && Math.random() < 0.5 ? 0x3a1a1a : undefined,
      });
    } else {
      this.mesh = createCreature(this.kind);
    }
    this.scale = { yeti: 2.2, alligator: 1, shark: 1, dolphin: 1 }[this.kind] ?? 1;
    this.mesh.traverse(o => { if (o.isMesh) o.castShadow = game.opts.quality === 'high'; });
    game.scene.add(this.mesh);
    this.pos = new THREE.Vector3(x, game.world.ground(x, z), z);
    if (opts.y !== undefined) this.pos.y = opts.y;
    this.yaw = rnd(0, Math.PI * 2);
    this.health = opts.health ?? (this.kind === 'yeti' ? 1500 : role === 'police' ? 120 : role === 'enemy' ? 110 : 60);
    this.alive = true; this.dead = 0; this.t = rnd(0, 10);
    this.speed = 0; this.state = opts.state ?? 'walk';
    this.weapon = opts.weapon ?? (role === 'police' ? 'pistol' : role === 'enemy' ? pick(['pistol', 'uzi', 'ak47', 'shotgun']) : role === 'fib' ? 'smg' : null);
    this.fireCd = rnd(0.5, 1.5);
    this.radius = this.kind === 'alligator' ? 1.2 : this.kind === 'shark' ? 1.4 : 0.45;
    this.bodyR = this.kind === 'human' || this.kind === 'yeti' || this.kind === 'alien' ? 0.5 : 0.8;
    this.target = null; this.street = null; this.dir = 1; this.home = new THREE.Vector3(x, 0, z);
    this.vy = 0; this.money = Math.floor(rnd(5, 120));
    if (this.weapon && this.mesh.userData.parts) { const w = createWeapon(this.weapon); this.mesh.userData.parts.ra.hand.add(w); w.rotation.x = Math.PI / 2; this.weaponMesh = w; }
    this.swims = this.kind === 'shark' || this.kind === 'dolphin';
    this.hostile = role === 'police' || role === 'enemy' || role === 'fib' || ['alligator', 'shark', 'yeti', 'alien', 'ghost'].includes(this.kind);
    this.aggro = role === 'enemy' || role === 'fib' || this.kind === 'alien';
    this.isPed = true;
  }
  get isVehicle() { return false; }
  damage(n, src, head) {
    if (!this.alive) return;
    this.health -= n;
    if (src === 'player' || src?.isPlayerSrc) { this.aggro = this.hostile || this.aggro; if (!this.hostile) this.state = 'flee'; }
    this.lastHitBy = src;
    if (this.health <= 0) { this.alive = false; this.dead = 0.001; this.game.onPedKilled?.(this, src, head); }
    else if (this.role === 'civ') this.state = 'flee';
  }
  remove() { this.game.scene.remove(this.mesh); this.removed = true; }

  update(dt) {
    const game = this.game, world = game.world, pl = game.player;
    this.t += dt;
    if (!this.alive) {
      this.dead += dt;
      if (this.kind === 'human' || this.kind === 'yeti' || this.kind === 'alien') animateHuman(this.mesh.userData.human ?? this.mesh, { dead: true });
      else this.mesh.rotation.z = Math.min(Math.PI / 2, this.dead * 4);
      this.mesh.position.copy(this.pos);
      return;
    }
    const toP = pl.pos.clone().sub(this.pos); toP.y = 0; const dP = toP.length();
    let move = 0, wantYaw = this.yaw;
    const plTarget = pl.alive && !pl.jailed && !game.state.invisible;
    // Verhalten
    if (this.swims) {
      this.pos.y = this.kind === 'dolphin' ? (Math.sin(this.t * 1.5) * 1.2 - 0.6) : -0.4;
      if (this.kind === 'shark' && plTarget && pl.swimming && dP < 60) { wantYaw = Math.atan2(toP.x, toP.z); move = 9; if (dP < 2.5 && this.fireCd <= 0) { pl.damage(25, this); this.fireCd = 1; } }
      else { wantYaw = this.yaw + Math.sin(this.t * 0.3) * 0.6 * dt * 10; move = this.kind === 'dolphin' ? 8 : 4; }
      const nx = this.pos.x + Math.sin(this.yaw) * move * dt, nz = this.pos.z + Math.cos(this.yaw) * move * dt;
      if (world.height(nx, nz) > -2) this.yaw += Math.PI * dt * 2; else { this.pos.x = nx; this.pos.z = nz; }
      if (this.kind === 'dolphin') this.mesh.rotation.x = Math.cos(this.t * 1.5) * -0.6;
    } else if (this.hostile && (this.aggro || (this.role === 'police' && game.state.wanted > 0)) && plTarget && dP < (this.role === 'police' ? 140 : 90)) {
      wantYaw = Math.atan2(toP.x, toP.z);
      const melee = !this.weapon || WEAPONS[this.weapon]?.cat === 'melee';
      const keep = melee ? 1.6 : 12;
      if (dP > keep) move = this.kind === 'yeti' ? 6 : this.kind === 'alligator' ? 4.5 : 4.2;
      this.fireCd -= dt;
      if (this.fireCd <= 0 && dP < (melee ? 2.4 * this.scale : 70)) {
        if (melee) { pl.damage(this.kind === 'yeti' ? 35 : this.kind === 'alligator' ? 22 : 10, this); this.fireCd = 1.1; this.meleeT = 0.3; }
        else {
          const w = WEAPONS[this.weapon];
          const origin = this.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
          const tgt = (pl.vehicle ? pl.vehicle.pos.clone().add(new THREE.Vector3(0, 1, 0)) : pl.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
          const dir = tgt.sub(origin).normalize();
          const acc = this.role === 'police' ? 0.06 : 0.05;
          dir.add(new THREE.Vector3(rnd(-acc, acc), rnd(-acc, acc), rnd(-acc, acc))).normalize();
          game.weapons.fire({ src: this, pos: this.pos }, this.weapon, origin, dir);
          this.fireCd = 1 / Math.min(w.rate, 4) + rnd(0.2, 0.9);
        }
      }
      this.aiming = !melee;
    } else if (this.state === 'flee') {
      wantYaw = Math.atan2(-toP.x, -toP.z); move = 6.5; if (dP > 120) this.state = 'walk';
    } else if (this.kind === 'flamingo' || this.kind === 'penguin' || this.kind === 'ghost' || this.kind === 'yeti' || this.kind === 'alien' || this.kind === 'alligator') {
      if (this.kind === 'flamingo' && dP < 10) { this.state = 'flee'; }
      if (this.follow) { const tp = this.follow.pos.clone().sub(this.pos); tp.y = 0; if (tp.length() > 3) { wantYaw = Math.atan2(tp.x, tp.z); move = Math.min(tp.length(), 7); } }
      else {
        const toH = this.home.clone().sub(this.pos); toH.y = 0;
        if (toH.length() > 25) wantYaw = Math.atan2(toH.x, toH.z); else wantYaw = this.yaw + Math.sin(this.t * 0.4) * 0.05;
        move = Math.sin(this.t * 0.2) > 0 ? 1.2 : 0;
      }
      if ((this.kind === 'yeti' || this.kind === 'alien') && plTarget && dP < 35) this.aggro = true;
      if (this.kind === 'alligator' && plTarget && dP < 12) this.aggro = true;
      if (this.kind === 'ghost') { this.pos.y = world.ground(this.pos.x, this.pos.z) + 0.5 + Math.sin(this.t * 2) * 0.4; this.mesh.children.forEach(c => c.material && (c.material.opacity = 0.3 + 0.25 * Math.sin(this.t * 3))); if (plTarget && dP < 18) { this.aggro = true; } }
    } else if (this.street) {
      // Bürgersteig
      const s = this.street; move = 1.4;
      wantYaw = s.axis === 0 ? (this.dir > 0 ? 0 : Math.PI) : (this.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      const along = s.axis === 0 ? this.pos.z : this.pos.x;
      if ((this.dir > 0 && along > s.b) || (this.dir < 0 && along < s.a)) this.dir *= -1;
    } else { move = 1.2; wantYaw += Math.sin(this.t * 0.5) * dt; }
    if (this.role === 'police' && game.state.wanted === 0 && !this.aggro) { if (this.policeCar && !this.policeCar.destroyed) { this.state = 'return'; } }
    this.yaw += clamp(angDiff(this.yaw, wantYaw), -dt * 6, dt * 6);
    if (!this.swims && move > 0) {
      this.pos.x += Math.sin(this.yaw) * move * dt; this.pos.z += Math.cos(this.yaw) * move * dt;
      world.collide(this.pos, this.radius, this.pos.y + 0.2);
    }
    this.speed = move;
    if (!this.swims && this.kind !== 'ghost') {
      const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 1);
      if (this.pos.y > g + 0.1) { this.vy -= (game.state.onMoon ? 3 : 20) * dt; this.pos.y = Math.max(g, this.pos.y + this.vy * dt); } else { this.pos.y = g; this.vy = 0; }
      if (g < -1 && this.kind === 'human') { this.health -= dt * 5; }
    }
    // Von Fahrzeug überfahren
    const pv = pl.vehicle;
    if (pv && !pv.isAir && Math.abs(pv.speed) > 6 && pv.pos.distanceTo(this.pos) < pv.radius * 0.8 + 0.4) {
      this.damage(Math.abs(pv.speed) * 6, 'player'); this.vy = 6; this.pos.addScaledVector(pv.vel.clone().normalize(), 2);
    }
    if (this.meleeT > 0) this.meleeT -= dt;
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
    const h = this.mesh.userData.parts ? this.mesh : this.mesh.userData.human;
    if (h) animateHuman(h, { speed: move, t: this.t, aim: this.aiming && move < 1, melee: this.meleeT > 0 ? this.meleeT / 0.3 : 0 });
    else if (this.mesh.userData.legs) this.mesh.userData.legs.forEach((l, i) => l.rotation.x = Math.sin(this.t * 8 + i * Math.PI) * 0.5 * Math.min(move, 1));
  }
}

// ---------- Verkehr (kinematisch auf Straßen) ----------
export class TrafficCar {
  constructor(game, street, along, dir, type) {
    this.game = game; this.street = street; this.dir = dir; this.along = along;
    this.v = new Vehicle(game, type, 0, 0, 0);
    this.v.ai = this; this.v.npcDriven = true;
    this.speed = type === 'taxi' ? 13 : rnd(10, 15); this.cur = this.speed;
    this.driver = createHuman({ shirt: pick(SHIRTS), skin: pick(SKINS), hair: pick(HAIR) });
    this.driver.scale.setScalar(0.9); this.v.mesh.add(this.driver);
    animateHuman(this.driver, { sit: true });
    this.driver.position.set(this.v.size[0] * 0.22, (this.v.mesh.userData.seatY ?? 0.8) - 0.55, 0.1);
    this.placeOnStreet();
  }
  placeOnStreet() {
    const s = this.street, lane = 3.5 * this.dir;
    if (s.highway) {
      const smp = s.samples, i = clamp(Math.floor(this.along), 0, smp.length - 2), f = this.along - i;
      const a = smp[i], b = smp[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const fx = dx / l * this.dir, fz = dz / l * this.dir;
      this.v.pos.set(a.x + dx * f - fz * 3.5, a.y + (b.y - a.y) * f + 0.15, a.z + dz * f + fx * 3.5);
      this.v.yaw = Math.atan2(fx, fz);
    } else if (s.axis === 0) { this.v.pos.set(s.coord - lane, s.y + 0.1, this.along); this.v.yaw = this.dir > 0 ? 0 : Math.PI; }
    else { this.v.pos.set(this.along, s.y + 0.1, s.coord + lane); this.v.yaw = this.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  }
  update(dt) {
    const v = this.v, game = this.game;
    if (v.destroyed || v.driver === 'player' || this.detached) return false;
    // Hindernis voraus?
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let block = false;
    const pl = game.player; const pp = pl.vehicle ? pl.vehicle.pos : pl.pos;
    const check = (p, r) => { const dx = p.x - v.pos.x, dz = p.z - v.pos.z; const ahead = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx); return ahead > 0 && ahead < 10 + r && side < 2.6; };
    if (check(pp, 0)) block = true;
    for (const o of game.traffic) if (o !== this && check(o.v.pos, 0)) { block = true; break; }
    this.cur += ((block ? 0 : this.speed) - this.cur) * Math.min(1, dt * (block ? 5 : 1));
    v.speed = this.cur;
    const s = this.street;
    if (s.highway) {
      const smp = s.samples; const i = clamp(Math.floor(this.along), 0, smp.length - 2);
      const seg = Math.hypot(smp[i + 1].x - smp[i].x, smp[i + 1].z - smp[i].z) || 6;
      this.along += this.dir * this.cur * dt / seg;
      if (this.along >= smp.length - 1.01 || this.along <= 0) { this.dir *= -1; this.along = clamp(this.along, 0, smp.length - 1.02); }
    } else {
      const prev = this.along;
      this.along += this.dir * this.cur * dt;
      // Kreuzung?
      const k0 = Math.floor(prev / BLOCK), k1 = Math.floor(this.along / BLOCK);
      if (k0 !== k1 && Math.random() < 0.35) {
        const cross = (this.dir > 0 ? k1 : k0) * BLOCK;
        const other = game.world.streets.filter(o => o.axis !== s.axis && o.coord === cross && o.city === s.city && s.coord >= o.a && s.coord <= o.b);
        if (other.length) { const o = other[0]; this.street = o; this.along = s.coord; this.dir = Math.random() < 0.5 ? 1 : -1; if (this.along + this.dir * 20 > o.b || this.along + this.dir * 20 < o.a) this.dir *= -1; }
      }
      const st = this.street;
      if (this.along > st.b - 4) { this.dir = -1; this.along = st.b - 4; }
      if (this.along < st.a + 4) { this.dir = 1; this.along = st.a + 4; }
    }
    this.placeOnStreet();
    v.vel.set(Math.sin(v.yaw) * this.cur, 0, Math.cos(v.yaw) * this.cur);
    v.syncMesh();
    const ud = v.mesh.userData; if (ud.wheels) for (const w of ud.wheels) w.spin.rotation.x += this.cur * dt / 0.36;
    return true;
  }
  ejectDriver() {
    if (!this.driver) return null;
    this.v.mesh.remove(this.driver); this.driver = null;
    const p = this.v.pos.clone().add(new THREE.Vector3(Math.cos(this.v.yaw) * 2, 0, -Math.sin(this.v.yaw) * 2));
    const ped = new Ped(this.game, p.x, p.z, 'civ'); ped.state = 'flee';
    this.game.peds.push(ped);
    return ped;
  }
}

// ---------- Polizei-KI für echte Fahrzeuge ----------
export class ChaseAI {
  constructor(game, v, role = 'police') { this.game = game; this.v = v; v.ai = this; this.role = role; this.crew = []; this.stopped = false; v.sirenOn = true; }
  control(dt) {
    const v = this.v, pl = this.game.player;
    const target = pl.vehicle ? pl.vehicle.pos : pl.pos;
    const to = target.clone().sub(v.pos); const d = Math.hypot(to.x, to.z);
    if (v.cat === 'heli') {
      const want = target.clone().add(new THREE.Vector3(Math.sin(this.game.time * 0.3) * 30, 35, Math.cos(this.game.time * 0.3) * 30));
      const tw = want.sub(v.pos);
      const yawTo = Math.atan2(tw.x, tw.z);
      return { throttle: clamp(Math.hypot(tw.x, tw.z) / 30, 0, 1), steer: clamp(-angDiff(v.yaw, yawTo) * 2, -1, 1), up: tw.y > 2, down: tw.y < -2, fire: false };
    }
    if (this.stopped) return { throttle: 0, steer: 0 };
    const yawTo = Math.atan2(to.x, to.z);
    const da = angDiff(v.yaw, yawTo);
    if (d < (pl.vehicle ? 10 : 18)) { this.stopped = !pl.vehicle || Math.abs(pl.vehicle.speed) < 6; return { throttle: -1, steer: 0 }; }
    this.stopped = false;
    const rev = Math.abs(v.speed) < 1 && (this.stuck = (this.stuck ?? 0) + dt) > 2;
    if (rev && this.stuck > 3.5) this.stuck = 0;
    return { throttle: rev ? -1 : (Math.abs(da) > 1.4 ? 0.5 : 1), steer: clamp(-da * 2, -1, 1) * (rev ? -1 : 1), boost: d > 80, fire: v.cat === 'tank' && d < 120 && Math.abs(angDiff(v.yaw + (v.mesh.userData.turret?.rotation.y ?? 0), yawTo)) < 0.2, aimYaw: yawTo, aimPitch: 0 };
  }
}
