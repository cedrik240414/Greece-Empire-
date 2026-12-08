// Fahrzeuge: Katalog + Physik (Auto, Motorrad, Boot, U-Boot, Flugzeug, Heli, Panzer, Luftschiff, Besen)
import * as THREE from 'three';
import { createCar, createBike, createBoat, createAircraft, createTank, createMinecart } from './models.js';
import { clamp, lerp, angDiff } from './util.js';

const V = (name, cat, model, o) => ({ name, cat, model, ...o });
export const VEHICLES = {
  kleinwagen: V('Panda Mini', 'car', c => createCar('small', c), { max: 38, acc: 14, turn: 2.4, price: 9000, seats: 4 }),
  limousine: V('Ermou Limousine', 'car', c => createCar('sedan', c), { max: 48, acc: 16, turn: 2.2, price: 28000, seats: 4 }),
  kombi: V('Attika Kombi', 'car', c => createCar('kombi', c), { max: 45, acc: 15, turn: 2.2, price: 24000, seats: 4 }),
  suv: V('Olymp SUV', 'car', c => createCar('suv', c), { max: 46, acc: 15, turn: 2.0, price: 42000, seats: 4 }),
  pickup: V('Kreta Pickup', 'car', c => createCar('pickup', c), { max: 44, acc: 14, turn: 2.0, price: 30000, seats: 2 }),
  van: V('Hermes Van', 'car', c => createCar('van', c), { max: 36, acc: 11, turn: 1.8, price: 22000, seats: 6 }),
  retro: V('Retro 1965', 'car', c => createCar('retro', c), { max: 40, acc: 12, turn: 2.3, price: 35000, seats: 2 }),
  cabrio: V('Riviera Cabrio', 'car', c => createCar('cabrio', c), { max: 55, acc: 20, turn: 2.4, price: 75000, seats: 2 }),
  sport: V('Spartan GT', 'car', c => createCar('sport', c), { max: 70, acc: 28, turn: 2.6, price: 160000, seats: 2 }),
  super: V('Zeus Hypercar', 'car', c => createCar('super', c), { max: 88, acc: 36, turn: 2.7, price: 950000, seats: 2 }),
  taxi: V('Taxi', 'car', c => createCar('taxi', 0xf2c200), { max: 44, acc: 15, turn: 2.2, price: 0, seats: 4, fixedColor: true }),
  police: V('Polizei', 'car', c => createCar('police', 0xf4f4f4), { max: 60, acc: 24, turn: 2.5, price: 0, seats: 4, fixedColor: true }),
  motorrad: V('Ikarus 1000R', 'bike', c => createBike(c), { max: 72, acc: 30, turn: 2.9, price: 25000, seats: 2 }),
  chopper: V('Chopper', 'bike', c => createBike(c, true), { max: 55, acc: 20, turn: 2.4, price: 18000, seats: 2 }),
  minecart: V('Lore', 'car', () => createMinecart(), { max: 30, acc: 12, turn: 2.0, price: 0, seats: 1, fixedColor: true }),
  anglia: V('Fliegendes Retro-Auto', 'flycar', () => createCar('anglia', 0x5fa8d8), { max: 45, acc: 14, turn: 2.2, price: 0, seats: 4, fixedColor: true, fly: 40 }),
  speedboat: V('Poseidon Rennboot', 'boat', c => createBoat('speedboat', c), { max: 55, acc: 18, turn: 1.6, price: 60000, seats: 4 }),
  yacht: V('Mega-Yacht Aegean', 'boat', () => createBoat('yacht'), { max: 26, acc: 4, turn: 0.4, price: 2500000, seats: 12, fixedColor: true, deck: 2.4 }),
  cruise: V('Kreuzfahrtschiff Odyssee', 'boat', () => createBoat('cruise'), { max: 18, acc: 1.5, turn: 0.12, price: 25000000, seats: 50, fixedColor: true, deck: 26 }),
  carrier: V('Flugzeugträger Hellas', 'boat', () => createBoat('carrier'), { max: 16, acc: 1.2, turn: 0.1, price: 60000000, seats: 50, fixedColor: true, deck: 10 }),
  sub: V('U-Boot Triton', 'sub', () => createBoat('sub'), { max: 22, acc: 5, turn: 0.6, price: 3500000, seats: 4, fixedColor: true, weapon: 'torpedo' }),
  jet: V('Privatjet Aether', 'plane', c => createAircraft('jet', c), { max: 140, acc: 22, turn: 1.4, price: 4000000, seats: 6, stall: 35 }),
  fighter: V('Kampfjet Phoenix', 'plane', () => createAircraft('fighter', 0x7d8790), { max: 190, acc: 40, turn: 2.2, price: 9000000, seats: 1, stall: 40, fixedColor: true, weapon: 'missile' }),
  prop: V('Propellerflugzeug', 'plane', c => createAircraft('prop', c), { max: 75, acc: 14, turn: 1.6, price: 350000, seats: 2, stall: 20 }),
  sleigh: V('Schlittenflugzeug', 'plane', () => createAircraft('sleigh'), { max: 90, acc: 18, turn: 1.9, price: 0, seats: 2, stall: 12, fixedColor: true }),
  heli: V('Heli Pegasus', 'heli', c => createAircraft('heli', c), { max: 60, acc: 14, turn: 1.6, price: 1200000, seats: 4 }),
  attackheli: V('Kampfheli Ares', 'heli', () => createAircraft('attackheli'), { max: 70, acc: 18, turn: 1.9, price: 6000000, seats: 2, fixedColor: true, weapon: 'heligun' }),
  policeheli: V('Polizeiheli', 'heli', () => createAircraft('policeheli'), { max: 60, acc: 14, turn: 1.6, price: 0, seats: 2, fixedColor: true }),
  blimp: V('Luftschiff Zephyr', 'heli', () => createAircraft('blimp'), { max: 22, acc: 3, turn: 0.4, price: 800000, seats: 6, fixedColor: true, blimp: true }),
  flyyacht: V('Fliegende Yacht', 'heli', () => createBoat('flyyacht'), { max: 45, acc: 6, turn: 0.6, price: 15000000, seats: 12, fixedColor: true, deck: 2.4 }),
  broom: V('Sturmbesen 3000', 'plane', () => createAircraft('broom'), { max: 55, acc: 25, turn: 2.6, price: 0, seats: 1, stall: 0, fixedColor: true, broom: true }),
  tank: V('Panzer Leonidas', 'tank', () => createTank(), { max: 22, acc: 8, turn: 1.2, price: 3000000, seats: 1, fixedColor: true, weapon: 'shell', armor: 6 }),
};
export const COLORS = [0xc0182a, 0x1b3fa6, 0x111111, 0xf2f2f2, 0x9aa3ab, 0x0f6b3a, 0xf28c00, 0xf2c200, 0x6a1fb0, 0x00a3c4, 0x5a2a12, 0xff4fa3, 0x2a2f38];

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
let VID = 1;

export class Vehicle {
  constructor(game, type, x, z, yaw = 0, color) {
    this.id = 'v' + (VID++); this.isVehicle = true;
    this.game = game; this.type = type; this.def = VEHICLES[type];
    this.color = color ?? (this.def.fixedColor ? 0xffffff : COLORS[Math.floor(Math.random() * COLORS.length)]);
    this.mesh = this.def.model(this.color);
    this.mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    this.mesh.rotation.order = 'YXZ';
    game.scene.add(this.mesh);
    const cat = this.def.cat;
    this.cat = cat;
    const world = game.world;
    let y = world.ground(x, z) + 0.05;
    if (cat === 'boat' || cat === 'sub') y = 0;
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3();
    this.yaw = yaw; this.pitch = 0; this.roll = 0;
    this.quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
    this.speed = 0; this.throttle = 0; this.vy = 0; this.onGround = true;
    this.maxHealth = 1000 * (this.def.armor ?? 1) * (['cruise', 'carrier'].includes(type) ? 10 : 1);
    this.health = this.maxHealth;
    this.size = this.mesh.userData.size ?? [2, 1.5, 4.5];
    this.radius = Math.max(this.size[0], this.size[2]) * 0.5;
    this.driver = null; this.passengers = [];
    this.destroyed = false; this.wreckTime = 0;
    this.fireCd = 0; this.steerVis = 0; this.flying = false; this.loop = null;
    this.npc = null; this.ai = null; this.owned = false;
    this.rotorSpeed = 0;
    if (this.def.deck) {
      this.platform = { groundAt: (px, pz, py) => this.deckAt(px, pz, py), owner: this };
      world.platforms.push(this.platform);
    }
    this.syncMesh();
  }
  get isAir() { return this.cat === 'plane' || this.cat === 'heli' || (this.cat === 'flycar' && this.flying); }
  get isWater() { return this.cat === 'boat' || this.cat === 'sub'; }
  forward(out = new THREE.Vector3()) { return out.set(0, 0, 1).applyQuaternion(this.mesh.quaternion); }
  deckAt(px, pz, py) {
    const lx = px - this.pos.x, lz = pz - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
    const u = lx * c + lz * s, v = -lx * s + lz * c;
    const [W, , L] = this.size;
    const top = this.pos.y + this.def.deck;
    if (Math.abs(u) < W * 0.48 && Math.abs(v) < L * 0.45 && py > top - 3) return top;
    return -Infinity;
  }
  damage(n, src) {
    if (this.destroyed) return;
    this.health -= n / (this.def.armor ?? 1);
    if (this.ai) this.ai.hit = src;
    if (this.health <= 0) this.explode(src);
  }
  explode(src) {
    if (this.destroyed) return;
    this.destroyed = true; this.health = 0;
    this.game.effects.explosion(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), Math.min(14, 5 + this.radius), 220, src);
    this.mesh.traverse(o => { if (o.isMesh) { o.material = o.material.clone?.() ?? o.material; if (o.material.color) o.material.color.multiplyScalar(0.18); if (o.material.emissive) o.material.emissive.setHex(0); } });
    this.wreckTime = 0;
    this.game.onVehicleDestroyed?.(this, src);
  }
  remove() {
    this.game.scene.remove(this.mesh);
    if (this.platform) { const i = this.game.world.platforms.indexOf(this.platform); if (i >= 0) this.game.world.platforms.splice(i, 1); }
    this.removed = true;
  }

  // ctrl: {throttle, steer, up, down, boost, drift, pitch, roll, fire, aimYaw, aimPitch}
  update(dt, ctrl) {
    const world = this.game.world;
    if (this.destroyed) {
      this.wreckTime += dt;
      if (!this.isWater) { const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 1); if (this.pos.y > g) { this.vy -= 20 * dt; this.pos.y = Math.max(g, this.pos.y + this.vy * dt); } }
      else this.pos.y -= dt * 0.8;
      if (Math.random() < dt * 8) this.game.effects.smoke(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x222222);
      this.syncMesh(); return;
    }
    ctrl = Object.assign({ throttle: 0, steer: 0, pitch: 0, roll: 0 }, ctrl);
    this.fireCd -= dt;
    if (this.loop) return this.updateLoop(dt);
    switch (this.cat) {
      case 'car': case 'bike': case 'tank': this.updateCar(dt, ctrl); break;
      case 'flycar': if (this.flying) this.updateHeli(dt, ctrl, true); else this.updateCar(dt, ctrl); break;
      case 'boat': case 'sub': this.updateBoat(dt, ctrl); break;
      case 'plane': this.updatePlane(dt, ctrl); break;
      case 'heli': this.updateHeli(dt, ctrl); break;
    }
    if (this.health < this.maxHealth * 0.3 && Math.random() < dt * 6) this.game.effects.smoke(this.pos.clone().add(new THREE.Vector3(0, this.size[1], 0)), this.health < this.maxHealth * 0.15 ? 0x111111 : 0x888888);
    // Animation
    const ud = this.mesh.userData;
    if (ud.wheels) for (const w of ud.wheels) { w.spin.rotation.x += this.speed * dt / 0.36; if (w.front) w.pivot.rotation.y = -this.steerVis * 0.45; }
    if (ud.rotors) for (const r of ud.rotors) r.obj.rotation[r.axis] += this.rotorSpeed * dt;
    if (ud.prop) ud.prop.rotation.z += this.speed * dt;
    if (ud.siren) { const on = Math.floor(this.game.time * 6) % 2 === 0; ud.siren[0].visible = on || !this.sirenOn; ud.siren[1].visible = !on || !this.sirenOn; }
    if (ud.turret && ctrl.aimYaw !== undefined) {
      ud.turret.rotation.y = angDiff(this.yaw, ctrl.aimYaw);
      ud.barrel.rotation.x = clamp(-(ctrl.aimPitch ?? 0), -0.5, 0.2);
    }
    this.syncMesh();
  }
  syncMesh() {
    this.mesh.position.copy(this.pos);
    if (this.cat === 'plane' || this.isAir || this.loop) this.mesh.quaternion.copy(this.quat);
    else { _e.set(this.pitch, this.yaw, this.roll, 'YXZ'); this.mesh.quaternion.setFromEuler(_e); this.quat.copy(this.mesh.quaternion); }
  }

  updateCar(dt, c) {
    const world = this.game.world, d = this.def;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    let vf = this.vel.x * fx + this.vel.z * fz, vr = this.vel.x * rx + this.vel.z * rz;
    const boost = c.boost && this.cat !== 'tank' ? 1.25 : 1;
    if (this.onGround) {
      if (c.throttle > 0) { if (vf < -1) vf += d.acc * 2.5 * dt; else if (vf < d.max * boost) vf += d.acc * boost * c.throttle * dt * (1 - Math.max(0, vf) / (d.max * boost * 1.15)); }
      else if (c.throttle < 0) { if (vf > 1) vf -= d.acc * 2.8 * dt; else if (vf > -d.max * 0.3) vf += d.acc * 0.7 * c.throttle * dt; }
      else vf *= Math.exp(-0.35 * dt);
      const drifting = c.drift && Math.abs(vf) > 8;
      const grip = drifting ? 1.1 : (this.cat === 'bike' ? 9 : 7);
      vr *= Math.exp(-grip * dt);
      const sf = clamp(vf / 7, -1, 1) * (1 - Math.min(Math.abs(vf) / (d.max * 2.6), 0.45));
      const yawRate = -c.steer * d.turn * sf * (drifting ? 1.5 : 1);
      this.yaw += yawRate * dt;
      if (drifting) vr += -c.steer * Math.abs(vf) * 0.9 * dt;
      if (drifting && Math.random() < 0.5) this.game.effects.smoke(this.pos.clone().add(new THREE.Vector3(-fx * 2, 0.3, -fz * 2)), 0xcccccc, 0.6);
      this.drifting = drifting;
    }
    this.steerVis = lerp(this.steerVis, c.steer, Math.min(1, dt * 8));
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw), nrx = -Math.cos(this.yaw), nrz = Math.sin(this.yaw);
    this.vel.x = nfx * vf + nrx * vr; this.vel.z = nfz * vf + nrz * vr;
    this.speed = vf;
    const oy = this.pos.y;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    // Gebäude
    const hit = world.collide(this.pos, this.radius * 0.7, this.pos.y + 0.3);
    if (hit) {
      const vn = this.vel.x * hit.x + this.vel.z * hit.z;
      if (vn < 0) { this.vel.x -= 1.4 * vn * hit.x; this.vel.z -= 1.4 * vn * hit.z; this.vel.multiplyScalar(0.6); if (-vn > 12) { this.damage(-vn * 8, 'crash'); this.game.effects.sparks(this.pos.clone().add(new THREE.Vector3(0, 0.8, 0))); this.game.onCrash?.(this, -vn); } }
    }
    // Boden
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 1.2);
    if (this.onGround) {
      if (g < this.pos.y - 0.7 && Math.abs(vf) > 12) { this.onGround = false; this.vy = (this.pos.y - (this._lastY ?? this.pos.y)) / dt * 0.8; }
      else { this.pos.y = lerp(this.pos.y, g, Math.min(1, dt * 18)); if (g > this.pos.y) this.pos.y = g; }
    } else {
      this.vy -= 22 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= g) { if (this.vy < -22) this.damage((-this.vy - 22) * 15, 'fall'); this.pos.y = g; this.vy = 0; this.onGround = true; }
    }
    this._lastY = oy;
    // Neigung
    if (this.onGround) {
      const L = this.size[2] * 0.45, W = this.size[0] * 0.45;
      const hf = world.ground(this.pos.x + nfx * L, this.pos.z + nfz * L, this.pos.y + 2), hb = world.ground(this.pos.x - nfx * L, this.pos.z - nfz * L, this.pos.y + 2);
      const hl = world.ground(this.pos.x - nrx * W, this.pos.z - nrz * W, this.pos.y + 2), hr = world.ground(this.pos.x + nrx * W, this.pos.z + nrz * W, this.pos.y + 2);
      const tp = -Math.atan2(hf - hb, L * 2), tr = Math.atan2(hl - hr, W * 2) * -1;
      this.pitch = lerp(this.pitch, clamp(tp, -0.6, 0.6), Math.min(1, dt * 10));
      let lean = this.cat === 'bike' ? c.steer * Math.min(Math.abs(vf) / 25, 1) * 0.45 : 0;
      this.roll = lerp(this.roll, clamp(tr, -0.5, 0.5) + lean, Math.min(1, dt * 8));
    } else { this.pitch = lerp(this.pitch, -0.15, dt); }
    // Wasser
    if (this.pos.y < -1.2 && world.height(this.pos.x, this.pos.z) < -1) { this.damage(dt * 120, 'water'); this.vel.multiplyScalar(Math.exp(-3 * dt)); this.sinking = true; } else this.sinking = false;
    // Loopings
    if (world.loops && Math.abs(vf) > 18 && this.cat !== 'tank') for (const l of world.loops) {
      if (this.pos.distanceTo(l.entry) < 5 && nfx * l.fwd.x + nfz * l.fwd.z > 0.8) { this.loop = { l, t: 0, v: Math.abs(vf) }; break; }
    }
    // Panzer-Feuer
    if (this.cat === 'tank' && c.fire && this.fireCd <= 0) { this.fireCd = 1.4; this.game.weapons.vehicleFire(this, 'shell', c); }
    if (this.cat === 'flycar' && c.up && Math.abs(vf) > 10) { this.flying = true; this.quat.setFromEuler(new THREE.Euler(0, this.yaw, 0, 'YXZ')); this.hvel = new THREE.Vector3(this.vel.x, 4, this.vel.z); }
  }
  updateLoop(dt) {
    const L = this.loop; const l = L.l;
    L.t += L.v * dt / (Math.PI * 2 * l.R + 2);
    if (L.t >= 1) {
      this.pos.copy(l.point(1)); this.pos.y = this.game.world.ground(this.pos.x, this.pos.z);
      this.yaw = Math.atan2(l.fwd.x, l.fwd.z); this.vel.set(l.fwd.x * L.v, 0, l.fwd.z * L.v); this.loop = null; this.pitch = 0; this.roll = 0;
      this.game.onStunt?.('Looping!', 2500); this.syncMesh(); return;
    }
    const p = l.point(L.t), p2 = l.point(Math.min(1, L.t + 0.01));
    const tan = p2.clone().sub(p).normalize();
    const th = L.t * Math.PI * 2;
    const up = new THREE.Vector3().addScaledVector(l.fwd, -Math.sin(th)).add(new THREE.Vector3(0, Math.cos(th), 0)).normalize();
    const xAxis = new THREE.Vector3().crossVectors(up, tan).normalize();
    const yAxis = new THREE.Vector3().crossVectors(tan, xAxis);
    _m.makeBasis(xAxis, yAxis, tan); this.quat.setFromRotationMatrix(_m);
    this.pos.copy(p); this.speed = L.v;
    const ud = this.mesh.userData; if (ud.wheels) for (const w of ud.wheels) w.spin.rotation.x += this.speed * dt / 0.36;
    this.syncMesh();
  }

  updateBoat(dt, c) {
    const world = this.game.world, d = this.def;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let s = this.speed;
    const boost = c.boost ? 1.3 : 1;
    if (c.throttle > 0) s += d.acc * boost * c.throttle * dt * (1 - Math.max(0, s) / (d.max * boost * 1.1));
    else if (c.throttle < 0) s += d.acc * 0.8 * c.throttle * dt; else s *= Math.exp(-0.4 * dt);
    s = clamp(s, -d.max * 0.3, d.max * boost);
    this.yaw += -c.steer * d.turn * clamp(s / 6, -1, 1) * dt;
    const nx = this.pos.x + Math.sin(this.yaw) * s * dt, nz = this.pos.z + Math.cos(this.yaw) * s * dt;
    const front = world.height(nx + Math.sin(this.yaw) * this.size[2] * 0.5, nz + Math.cos(this.yaw) * this.size[2] * 0.5);
    const deep = this.cat === 'sub' ? -3 - Math.max(0, -this.pos.y) : -0.6;
    if (front > deep && !(this.def.deck && front < 1)) { s = -s * 0.2; if (Math.abs(this.speed) > 8) this.damage(Math.abs(this.speed) * 5, 'crash'); }
    else { this.pos.x = nx; this.pos.z = nz; }
    this.speed = s; this.vel.set(Math.sin(this.yaw) * s, 0, Math.cos(this.yaw) * s);
    const t = this.game.time;
    if (this.cat === 'sub') {
      const floor = world.height(this.pos.x, this.pos.z) + 3;
      if (c.down) this.pos.y -= 6 * dt; if (c.up) this.pos.y += 6 * dt;
      this.pos.y = clamp(this.pos.y, Math.min(floor, 0), 0);
      this.pitch = lerp(this.pitch, (c.down ? 0.25 : c.up ? -0.25 : 0), dt * 2); this.roll = 0;
      if (c.fire && this.fireCd <= 0) { this.fireCd = 1.2; this.game.weapons.vehicleFire(this, 'torpedo', c); }
    } else {
      const big = this.size[2] > 20;
      this.pos.y = Math.sin(t * 1.3 + this.pos.x * 0.05) * (big ? 0.15 : 0.35) + (big ? 0 : Math.min(Math.abs(s) * 0.015, 0.5));
      this.pitch = -Math.min(Math.abs(s) / d.max, 1) * (big ? 0.01 : 0.12) + Math.sin(t * 1.1) * 0.02;
      this.roll = lerp(this.roll, c.steer * Math.min(Math.abs(s) / d.max, 1) * (big ? 0.02 : 0.25), dt * 3);
      if (Math.abs(s) > 6 && Math.random() < 0.6) this.game.effects.splash(this.pos.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * this.size[2] * 0.5, 0.3, -Math.cos(this.yaw) * this.size[2] * 0.5)));
    }
  }

  updatePlane(dt, c) {
    const world = this.game.world, d = this.def;
    if (c.up) this.throttle = Math.min(1, this.throttle + dt * 0.6);
    if (c.down) this.throttle = Math.max(0, this.throttle - dt * 0.6);
    if (d.broom) this.throttle = c.throttle > 0 ? 1 : c.throttle < 0 ? 0.0 : this.throttle;
    const boost = c.boost ? 1.6 : 1;
    const target = this.throttle * d.max * boost;
    this.speed = lerp(this.speed, target, Math.min(1, dt * (target > this.speed ? d.acc / d.max * 1.2 : 0.35)));
    this.rotorSpeed = 10 + this.throttle * 50;
    const fwd = _v.set(0, 0, 1).applyQuaternion(this.quat);
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat);
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.5);
    const onGround = this.pos.y <= g + 0.15;
    const ctrlF = clamp(this.speed / Math.max(d.stall, 15), 0.2, 1) * d.turn;
    const pitchIn = d.broom ? -c.pitch : -c.pitch; // W = Nase runter
    if (!onGround || this.speed > d.stall * 0.9) {
      _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchIn * ctrlF * dt * -1); this.quat.multiply(_q);
      _q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), c.roll * ctrlF * 1.6 * dt); this.quat.multiply(_q);
      // Kurvenflug durch Querlage
      _q.setFromAxisAngle(UP, -left.y * ctrlF * 0.9 * dt); this.quat.premultiply(_q);
    }
    if (onGround) {
      _q.setFromAxisAngle(UP, -c.roll * dt * 1.2 * clamp(this.speed / 10, 0, 1)); this.quat.premultiply(_q);
    }
    this.quat.normalize();
    const f = fwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.vel.copy(f).multiplyScalar(this.speed);
    if (this.speed < d.stall && !onGround) { this.vy = (this.vy ?? 0) - 12 * dt; this.vel.y += this.vy; _q.setFromAxisAngle(left.normalize(), 0.6 * dt); this.quat.premultiply(_q); }
    else this.vy = 0;
    this.pos.addScaledVector(this.vel, dt);
    const g2 = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (this.pos.y < g2) {
      const impact = -this.vel.y;
      if ((impact > 9 || (f.y < -0.35 && this.speed > 25)) && !d.broom) { this.pos.y = g2; this.explode('crash'); return; }
      this.pos.y = g2;
      // ausrichten am Boden
      const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
      e.x = Math.min(e.x, 0); e.z = 0; this.quat.setFromEuler(e);
      if (this.speed < 5 && c.throttle < 0) this.speed = 0;
    }
    if (this.pos.y > 1800) this.pos.y = 1800;
    const hit = world.collide(this.pos, this.radius * 0.4, this.pos.y);
    if (hit && this.speed > 18 && !d.broom) this.explode('crash');
    if (world.isWater(this.pos.x, this.pos.z) && this.pos.y < 0.5) { if (this.speed > 30) this.explode('crash'); else { this.pos.y = 0.3; this.speed *= 0.95; } }
    const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ'); this.yaw = e.y;
    if (c.fire && this.def.weapon && this.fireCd <= 0) { this.fireCd = 0.6; this.game.weapons.vehicleFire(this, this.def.weapon, c); }
    if (c.fire2 && this.cat === 'plane' && this.fireCd <= 0 && this.def.weapon) { this.fireCd = 0.08; this.game.weapons.vehicleFire(this, 'cannon', c); }
  }

  updateHeli(dt, c, flycar) {
    const world = this.game.world, d = this.def;
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.5);
    const onGround = this.pos.y <= g + 0.1;
    this.rotorSpeed = lerp(this.rotorSpeed, d.blimp ? 6 : 28, dt);
    if (!this.hvel) this.hvel = new THREE.Vector3();
    const boost = c.boost ? 1.6 : 1;
    const stunt = c.boost && Math.abs(c.throttle) > 0.5 && !d.blimp && !flycar;
    this.yaw += -c.steer * d.turn * dt;
    if (stunt) { this.hpitch = (this.hpitch ?? 0) + c.throttle * 3.2 * dt; }
    else {
      let hp = this.hpitch ?? 0; hp = ((hp + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      this.hpitch = lerp(hp, c.throttle * (d.blimp ? 0.05 : 0.3), Math.min(1, dt * 3));
    }
    this.hroll = lerp(this.hroll ?? 0, c.steer * 0.25, dt * 3);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const ts = c.throttle * d.max * boost;
    this.hvel.x = lerp(this.hvel.x, fx * ts, Math.min(1, dt * d.acc / d.max * 3));
    this.hvel.z = lerp(this.hvel.z, fz * ts, Math.min(1, dt * d.acc / d.max * 3));
    const vs = (c.up ? 1 : 0) - (c.down ? 1 : 0);
    this.hvel.y = lerp(this.hvel.y, vs * (d.blimp ? 6 : 14) - (flycar && !c.up ? 2 : 0), Math.min(1, dt * 3));
    this.pos.addScaledVector(this.hvel, dt);
    const g2 = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (this.pos.y < g2) {
      if (this.hvel.y < -14 || (stunt && this.pos.y < g2 - 0.5)) { this.pos.y = g2; this.explode('crash'); return; }
      this.pos.y = g2; this.hvel.y = Math.max(0, this.hvel.y);
      if (flycar && !c.up) { this.flying = false; this.vel.set(this.hvel.x, 0, this.hvel.z); this.onGround = true; this.pitch = 0; this.roll = 0; }
    }
    if (this.pos.y > 1500) this.pos.y = 1500;
    const hit = world.collide(this.pos, this.radius * 0.5, this.pos.y);
    if (hit) { const vn = this.hvel.x * hit.x + this.hvel.z * hit.z; if (vn < 0) { this.hvel.x -= 1.5 * vn * hit.x; this.hvel.z -= 1.5 * vn * hit.z; } if (-vn > 15) this.damage(-vn * 10, 'crash'); }
    if (!d.deck && world.isWater(this.pos.x, this.pos.z) && this.pos.y < 0.3) { this.pos.y = 0.3; this.hvel.y = Math.max(0, this.hvel.y); }
    if (d.deck && this.pos.y < 0.2 && world.isWater(this.pos.x, this.pos.z)) this.pos.y = 0.2;
    this.speed = Math.hypot(this.hvel.x, this.hvel.z);
    this.vel.copy(this.hvel);
    _e.set(this.hpitch, this.yaw, -this.hroll, 'YXZ'); this.quat.setFromEuler(_e);
    if (c.fire && this.def.weapon && this.fireCd <= 0) { this.fireCd = 0.07; this.game.weapons.vehicleFire(this, 'heligun', c); }
    if (c.fire2 && this.def.weapon && this.fireCd <= 0) { this.fireCd = 0.8; this.game.weapons.vehicleFire(this, 'missile', c); }
    if (onGround && this.def.weapon === undefined) { /* gelandet */ }
  }

  // Sitz-Position (Welt) für Fahrer/Beifahrer
  seatPos(i = 0, out = new THREE.Vector3()) {
    const s = this.size;
    const x = (i % 2 === 0 ? 0.4 : -0.4) * (this.cat === 'bike' || this.def.broom ? 0 : s[0] * 0.6);
    const z = this.cat === 'bike' ? (i ? -0.5 : 0) : (i < 2 ? 0.2 : -0.9);
    const y = this.def.deck ? this.def.deck : (this.mesh.userData.seatY ?? 0.8);
    return out.set(this.def.deck ? (i % 4 - 1.5) * 1.2 : x, y, this.def.deck ? -2 - Math.floor(i / 4) : z).applyQuaternion(this.mesh.quaternion).add(this.pos);
  }
}
