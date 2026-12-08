// Spieler: Bewegung zu Fuß, Schwimmen, Fallschirm, Flugmodus, Ein-/Aussteigen, Kamera, Waffen
import * as THREE from 'three';
import { createHuman, animateHuman, createWeapon, CHARACTERS } from './models.js';
import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { clamp, lerp, angDiff } from './util.js';
import { sfx } from './audio.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.camYaw = 0; this.camPitch = 0.25; this.camDist = 5;
    this.health = 100; this.armor = 0; this.alive = true;
    this.vehicle = null; this.seat = 0; this.onGround = true; this.swimming = false;
    this.parachute = null; this.flyMode = false; this.firstPerson = false; this.aiming = false;
    this.fireCd = 0; this.reloadT = 0; this.spin = 0; this.t = 0; this.meleeT = 0;
    this.isPlayerSrc = true; this.scale = 1; this.radius = 0.4;
    this.setCharacter('jack');
    this.chute = new THREE.Mesh(new THREE.SphereGeometry(3.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshStandardMaterial({ color: 0xe23a2a, side: THREE.DoubleSide }));
    this.chute.visible = false; game.scene.add(this.chute);
  }
  setCharacter(id) {
    if (this.mesh) this.game.scene.remove(this.mesh);
    this.char = id; this.mesh = createHuman(CHARACTERS[id]);
    this.mesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.game.scene.add(this.mesh); this.weaponMesh = null; this.weaponId = null;
  }
  get weapon() { return this.game.state.weapon ?? 'fist'; }
  equip(id) {
    const st = this.game.state;
    if (id !== 'fist' && !st.weapons[id]) return;
    st.weapon = id; this.reloadT = 0;
    if (this.weaponMesh) this.weaponMesh.parent?.remove(this.weaponMesh);
    this.weaponMesh = createWeapon(id); this.weaponId = id;
    this.weaponMesh.rotation.x = Math.PI / 2;
    this.mesh.userData.parts.ra.hand.add(this.weaponMesh);
    this.game.ui?.updateWeapon();
  }
  cycleWeapon(d) {
    const owned = WEAPON_ORDER.filter(w => w === 'fist' || this.game.state.weapons[w]);
    const i = owned.indexOf(this.weapon); this.equip(owned[(i + d + owned.length) % owned.length]);
  }
  teleport(x, y, z) { this.pos.set(x, y ?? this.game.world.ground(x, z) + 0.1, z); this.vel.set(0, 0, 0); this.parachute = null; }
  get alivePed() { return this.alive; }
  damage(n, src) {
    if (!this.alive || this.game.state.god || this.jailed) return;
    if (this.vehicle && !this.vehicle.def.broom && this.vehicle.cat !== 'bike') { this.vehicle.damage(n * 3, src); return; }
    if (this.armor > 0) { const a = Math.min(this.armor, n * 0.7); this.armor -= a; n -= a; }
    this.health -= n; this.game.ui?.flashDamage();
    if (this.health <= 0) { this.health = 0; this.alive = false; this.game.onPlayerDeath(src); }
  }

  update(dt) {
    const game = this.game, input = game.input, world = game.world, st = game.state;
    this.t += dt;
    const m = input.consumeMouse();
    const sens = (this.aiming && WEAPONS[this.weapon]?.scope ? 0.0006 : 0.0025) * (game.settings.sens ?? 1);
    this.camYaw -= m.x * sens; this.camPitch = clamp(this.camPitch + m.y * sens, -1.2, 1.35);
    if (input.wheel && !this.vehicle) this.cycleWeapon(input.wheel);
    if (input.pressed('camera')) this.firstPerson = !this.firstPerson;
    if (!this.alive) { this.mesh.position.copy(this.pos); animateHuman(this.mesh, { dead: true }); this.updateCamera(dt); return; }
    if (this.passengerOf) {
      if (input.pressed('interact')) { this.passengerOf = null; this.mesh.visible = true; this.pos.x += 3; this.pos.y = world.ground(this.pos.x, this.pos.z, this.pos.y + 50); if (this.pos.y - world.ground(this.pos.x, this.pos.z) > 15) this.parachute = { open: false }; }
      this.updateCamera(dt); return;
    }
    if (this.vehicle) this.updateVehicle(dt); else this.updateFoot(dt);
    this.updateCamera(dt);
  }

  updateFoot(dt) {
    const game = this.game, input = game.input, world = game.world, st = game.state;
    const ax = input.axis();
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = -Math.cos(this.camYaw), rz = Math.sin(this.camYaw);
    let mx = fx * ax.y + rx * ax.x, mz = fz * ax.y + rz * ax.x; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const grav = st.onMoon ? 3.5 : 20;
    if (input.digit >= 0) { const owned = WEAPON_ORDER.filter(w => w === 'fist' || st.weapons[w]); const w = owned[input.digit === 0 ? 9 : input.digit - 1]; if (w) this.equip(w); }
    if (input.pressed('nextWeapon')) this.cycleWeapon(1);
    if (input.pressed('prevWeapon')) this.cycleWeapon(-1);
    if (input.pressed('flymode') && (st.flyUnlocked || st.cheatsUsed || true)) { this.flyMode = !this.flyMode; game.ui.toast(this.flyMode ? 'Flugmodus AN (Leertaste/C: hoch/runter)' : 'Flugmodus AUS'); }
    this.aiming = input.down('aim') || (game.ui.touchAim && input.isTouch);
    let speed = 0;
    if (this.flyMode) {
      const sp = input.down('boost') ? 70 : 22;
      const dirY = -Math.sin(this.camPitch) * ax.y;
      this.vel.set(mx * sp, ((input.down('up') ? 1 : 0) - (input.down('down') ? 1 : 0)) * sp * 0.7 + dirY * sp, mz * sp);
      this.pos.addScaledVector(this.vel, dt);
      const g = world.ground(this.pos.x, this.pos.z, this.pos.y); if (this.pos.y < g) this.pos.y = g;
      speed = 0; this.parachute = null;
      if (ml > 0.1) this.yaw = Math.atan2(mx, mz);
      this.mesh.position.copy(this.pos); this.mesh.rotation.set(ml > 0.1 ? 0.9 : 0, this.yaw, 0);
      animateHuman(this.mesh, { fall: true, t: this.t });
      this.chute.visible = false;
      this.handleInteract(); this.handleWeapon(dt, ml > 0.1); return;
    }
    this.mesh.rotation.x = 0;
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6);
    const waterDepth = -world.height(this.pos.x, this.pos.z);
    this.swimming = !st.onMoon && waterDepth > 1.3 && this.pos.y < 0.2 && g < -1.2 && !this.parachute;
    if (this.parachute) {
      const p = this.parachute;
      if (p.open) {
        this.vel.x = lerp(this.vel.x, mx * 10 + Math.sin(this.yaw) * 4, dt); this.vel.z = lerp(this.vel.z, mz * 10 + Math.cos(this.yaw) * 4, dt); this.vel.y = lerp(this.vel.y, -5, dt * 3);
        if (ml > 0.1) this.yaw += clamp(angDiff(this.yaw, Math.atan2(mx, mz)), -dt, dt);
      } else {
        this.vel.y -= grav * dt; this.vel.x = lerp(this.vel.x, mx * 18, dt * 0.5); this.vel.z = lerp(this.vel.z, mz * 18, dt * 0.5);
        if (input.pressed('up') || input.pressed('interact') || (this.pos.y - g < 40 && game.settings.autoChute)) { p.open = true; game.ui.toast('Fallschirm geöffnet'); }
      }
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y <= g || (this.pos.y < 0 && g < 0)) {
        if (!p.open && this.vel.y < -20) this.damage(1000, 'fall');
        this.parachute = null; this.pos.y = Math.max(g, -1.1); this.vel.set(0, 0, 0);
      }
      this.chute.visible = !!(this.parachute && this.parachute.open);
      this.chute.position.copy(this.pos).add(new THREE.Vector3(0, 6, 0));
      this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
      animateHuman(this.mesh, { fall: !(this.parachute?.open), t: this.t });
      return;
    }
    this.chute.visible = false;
    if (this.swimming) {
      speed = input.down('boost') ? 4.5 : 2.8;
      this.vel.x = mx * speed; this.vel.z = mz * speed; this.vel.y = 0;
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y = lerp(this.pos.y, -1.1, dt * 4);
      if (ml > 0.1) this.yaw += clamp(angDiff(this.yaw, Math.atan2(mx, mz)), -dt * 5, dt * 5);
      this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
      animateHuman(this.mesh, { swim: true, t: this.t });
      this.handleInteract();
      return;
    }
    const sprint = input.down('boost') && !this.aiming;
    speed = (sprint ? 8.5 : 4.6) * ml;
    if (st.superSpeed) speed *= 3;
    const accel = this.onGround ? 12 : 2;
    this.vel.x = lerp(this.vel.x, mx * (sprint ? 8.5 : 4.6) * (st.superSpeed ? 3 : 1), Math.min(1, dt * accel));
    this.vel.z = lerp(this.vel.z, mz * (sprint ? 8.5 : 4.6) * (st.superSpeed ? 3 : 1), Math.min(1, dt * accel));
    if (this.onGround && input.pressed('up')) { this.vel.y = st.superJump ? 22 : 7; this.onGround = false; }
    this.vel.y -= grav * dt;
    // Plattform mitnehmen (Schiffsdeck)
    if (this.onGround && this.platformOwner && !this.platformOwner.removed) { this.pos.addScaledVector(this.platformOwner.vel, dt); }
    this.pos.addScaledVector(this.vel, dt);
    world.collide(this.pos, this.radius, this.pos.y + 0.3);
    for (const v of game.vehicles) if (!v.destroyed && v !== this.vehicle && !v.def.deck) { const d = _v.subVectors(this.pos, v.pos); d.y = 0; const r = v.radius * 0.7; if (d.length() < r && this.pos.y < v.pos.y + v.size[1]) { d.normalize(); this.pos.x = v.pos.x + d.x * r; this.pos.z = v.pos.z + d.z * r; } }
    const g2 = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6);
    if (this.pos.y <= g2) {
      if (this.vel.y < -16 && !st.onMoon) this.damage((-this.vel.y - 16) * 9, 'fall');
      this.pos.y = g2; this.vel.y = 0; this.onGround = true;
      this.platformOwner = null; for (const p of world.platforms) if (p.owner && p.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5) >= g2 - 0.05) this.platformOwner = p.owner;
    } else if (this.pos.y > g2 + 0.3) {
      this.onGround = false;
      if (this.vel.y < -14 && this.pos.y - g2 > 25) { this.parachute = { open: false }; game.ui.toast('LEERTASTE/E: Fallschirm öffnen!'); }
    }
    if (this.aiming) this.yaw = this.camYaw;
    else if (ml > 0.1) this.yaw += clamp(angDiff(this.yaw, Math.atan2(mx, mz)), -dt * 10, dt * 10);
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
    this.mesh.visible = !(this.firstPerson);
    animateHuman(this.mesh, { speed: this.onGround ? speed : 0, t: this.t, aim: this.aiming && WEAPONS[this.weapon].cat !== 'melee', aimPitch: -this.camPitch * 0.8, melee: this.meleeT > 0 ? this.meleeT / 0.25 : 0, fall: !this.onGround && this.vel.y < -8 });
    this.handleInteract();
    this.handleWeapon(dt, ml > 0.1);
  }

  aimRay() {
    const cam = this.game.camera;
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const origin = cam.position.clone();
    return { origin, dir };
  }
  handleWeapon(dt, moving) {
    const game = this.game, input = game.input, st = game.state;
    const id = this.weapon, w = WEAPONS[id];
    this.fireCd -= dt; this.meleeT -= dt;
    if (this.weaponId !== id) this.equip(id);
    const inv = st.weapons[id];
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0 && inv) { const need = w.mag - inv.mag; const take = st.infiniteAmmo ? need : Math.min(need, inv.reserve); inv.mag += take; if (!st.infiniteAmmo) inv.reserve -= take; game.ui.updateWeapon(); } return; }
    if (input.pressed('reload') && inv && w.mag && inv.mag < w.mag && (inv.reserve > 0 || st.infiniteAmmo)) { this.reloadT = w.reload; game.ui.toast('Nachladen…'); return; }
    if (input.pressed('grenade') && st.weapons.grenade?.mag + st.weapons.grenade?.reserve > 0 && this.fireCd <= 0) { this.throwItem('grenade'); return; }
    const want = w.auto ? input.down('fire') : input.pressed('fire');
    if (w.spinup) { this.spin = input.down('fire') ? Math.min(1, this.spin + dt / w.spinup) : Math.max(0, this.spin - dt); if (this.weaponMesh?.userData.spin) this.weaponMesh.userData.spin.rotation.z += this.spin * dt * 40; }
    if (!want || this.fireCd > 0) return;
    if (w.spinup && this.spin < 1) return;
    if (w.cat === 'melee') {
      this.fireCd = 1 / w.rate; this.meleeT = 0.25;
      const o = this.pos.clone().add(new THREE.Vector3(0, 1.2, 0)); const d = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (!this.aiming) { const ray = this.aimRay(); d.copy(ray.dir).setY(0).normalize(); this.yaw = Math.atan2(d.x, d.z); }
      game.weapons.fire({ src: 'player', isPlayer: true, pos: this.pos }, id, o, d);
      return;
    }
    if (!inv) return;
    if (inv.mag <= 0) { if (inv.reserve > 0 || st.infiniteAmmo) this.reloadT = w.reload; else game.ui.toast('Keine Munition!'); return; }
    if (w.cat === 'throw') { this.throwItem(id); return; }
    this.fireCd = 1 / w.rate;
    if (!st.infiniteAmmo) inv.mag--;
    const ray = this.aimRay();
    const hit = game.weapons.hitTest(ray.origin, ray.dir, w.range ?? 300, this);
    const muzzle = new THREE.Vector3();
    if (this.weaponMesh && !this.firstPerson) { this.weaponMesh.getWorldPosition(muzzle); muzzle.add(_v2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(0.5)); }
    else muzzle.copy(ray.origin).addScaledVector(ray.dir, 1).add(new THREE.Vector3(0, -0.2, 0));
    const dir = hit.point.clone().sub(muzzle).normalize();
    this.yaw = this.camYaw;
    game.weapons.fire({ src: 'player', isPlayer: true, pos: this.pos }, id, muzzle, dir, { aiming: this.aiming, moving });
    this.camPitch -= (w.cat === 'sniper' ? 0.03 : w.cat === 'pistol' ? 0.012 : 0.006);
    game.ui.updateWeapon();
  }
  throwItem(id) {
    const st = this.game.state, inv = st.weapons[id]; if (!inv) return;
    if (inv.mag <= 0) { if (inv.reserve > 0) { inv.reserve--; inv.mag = 1; } else return; }
    if (!st.infiniteAmmo) inv.mag--;
    this.fireCd = 1 / WEAPONS[id].rate;
    const ray = this.aimRay(); const d = ray.dir.clone(); d.y += 0.25; d.normalize();
    this.game.weapons.fire({ src: 'player', isPlayer: true, pos: this.pos }, id, this.pos.clone().add(new THREE.Vector3(0, 1.7, 0)).addScaledVector(d, 0.8), d);
    this.meleeT = 0.25; this.game.ui.updateWeapon();
  }

  handleInteract() {
    const game = this.game, input = game.input;
    if (!input.pressed('interact')) return;
    if (game.tryInteract()) return;
    // nächstes Fahrzeug
    let best = null, bd = Infinity;
    for (const v of game.vehicles) {
      if (v.destroyed || v.driver === 'player') continue;
      const d = v.pos.distanceTo(this.pos) - v.radius;
      const lim = v.def.deck ? 6 : 2.8;
      if (d < lim && d < bd) { bd = d; best = v; }
    }
    if (best) { this.enter(best); return; }
    const remote = game.net?.nearestRemoteVehicle(this.pos);
    if (remote) game.net.requestSeat(remote);
  }

  enter(v) {
    const game = this.game;
    if (v.ai && v.ai.ejectDriver) {
      v.ai.ejectDriver(); v.ai.detached = true; game.traffic = game.traffic.filter(t => t !== v.ai); v.ai = null; v.npcDriven = false;
      v.vel.set(0, 0, 0); v.speed = 0;
      if (game.witnesses(v.pos, 40)) game.addWanted(1, 'Fahrzeugdiebstahl');
    } else if (v.ai) { // Polizei-/Gegnerfahrzeug
      v.ai = null; if (v.type === 'police' || v.type === 'policeheli') game.addWanted(2, 'Polizeifahrzeug gestohlen');
    }
    this.vehicle = v; v.driver = 'player'; this.seat = 0;
    this.flyMode = false; this.parachute = null; this.chute.visible = false;
    if (v.type === 'police') v.sirenOn = false;
    const showDriver = v.cat === 'bike' || v.def.broom || v.type === 'cabrio' || v.cat === 'car' || v.cat === 'flycar' || v.type === 'speedboat';
    this.mesh.visible = showDriver;
    if (showDriver) {
      v.mesh.add(this.mesh);
      const sy = v.mesh.userData.seatY ?? 0.8;
      this.mesh.position.set(v.cat === 'bike' || v.def.broom ? 0 : v.size[0] * 0.22, sy - (v.cat === 'bike' || v.def.broom ? 0.6 : 0.55), v.cat === 'bike' ? -0.2 : 0.1);
      this.mesh.rotation.set(0, 0, 0);
      animateHuman(this.mesh, { sit: true });
    }
    if (this.weaponMesh) this.weaponMesh.visible = false;
    if (v.isAir && v.cat !== 'flycar') v.throttle = Math.max(v.throttle, 0);
    game.ui.toast(`${v.def.name}` + (v.isAir || v.cat === 'plane' ? ' – Leertaste: Gas, C: weniger, W/S: Nase, A/D: Rollen' : v.cat === 'heli' ? ' – Leertaste/C: hoch/runter' : ''));
    game.onEnterVehicle?.(v);
    sfx.door();
  }
  exit() {
    const game = this.game, v = this.vehicle; if (!v) return;
    v.driver = null; this.vehicle = null;
    if (this.mesh.parent !== game.scene) { game.scene.add(this.mesh); }
    this.mesh.visible = true; this.mesh.rotation.set(0, 0, 0);
    if (this.weaponMesh) this.weaponMesh.visible = true;
    const right = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    let p = v.pos.clone().addScaledVector(right, v.size[0] * 0.5 + 0.8);
    if (v.def.deck) p = v.seatPos(0);
    const g = game.world.ground(p.x, p.z, p.y + 1);
    this.pos.copy(p); this.pos.y = Math.max(this.pos.y, g);
    const height = v.pos.y - game.world.ground(v.pos.x, v.pos.z, v.pos.y - 1);
    if ((v.isAir && height > 12) || (v.cat !== 'boat' && !v.def.deck && Math.abs(v.speed) > 25 && height > 3)) {
      this.vel.copy(v.vel).multiplyScalar(0.5); this.pos.copy(v.pos).addScaledVector(right, v.size[0] * 0.6 + 1); this.pos.y -= 2;
      this.parachute = { open: false }; game.ui.toast('Fallschirmsprung! LEERTASTE/E zum Öffnen');
    } else this.vel.set(0, 0, 0);
    this.yaw = v.yaw; sfx.engine(false); sfx.door();
    game.onExitVehicle?.(v);
  }

  updateVehicle(dt) {
    const game = this.game, input = game.input, v = this.vehicle;
    if (v.destroyed) { this.exit(); this.damage(1000, 'explosion'); return; }
    if (this.passengerOf) return;
    const ax = input.axis();
    const camF = new THREE.Vector3(); game.camera.getWorldDirection(camF);
    const c = { throttle: ax.y, steer: ax.x, up: input.down('up'), down: input.down('down'), boost: input.down('boost'), drift: input.down('up') || input.down('drift'), pitch: ax.y, roll: ax.x, aimYaw: this.camYaw, aimPitch: this.camPitch, aimDir: camF };
    if (v.cat === 'plane') { c.fire = input.down('special'); c.fire2 = input.down('fire'); c.throttle = 0; if (v.def.broom) c.throttle = input.down('up') ? 1 : input.down('down') ? -1 : 0; }
    else if (v.cat === 'heli' || v.cat === 'flycar') { c.fire = input.down('fire'); c.fire2 = input.down('special'); if (v.cat === 'flycar') c.drift = input.down('drift'); }
    else if (v.cat === 'tank' || v.cat === 'sub') c.fire = input.down('fire');
    if (input.pressed('horn')) { sfx.horn(); if (v.type === 'police') v.sirenOn = !v.sirenOn; }
    if (input.pressed('interact')) { if (!game.tryInteract(true)) { this.exit(); return; } }
    v.update(dt, c);
    this.pos.copy(v.pos); this.yaw = v.yaw;
    if (this.mesh.parent === v.mesh) animateHuman(this.mesh, { sit: true });
    sfx.engine(true, Math.min(1, Math.abs(v.speed) / v.def.max));
    if (v.sinking && v.pos.y < -2) { this.exit(); game.ui.toast('Fahrzeug versinkt!'); }
  }

  updateCamera(dt) {
    const game = this.game, cam = game.camera, world = game.world, v = this.vehicle;
    const w = WEAPONS[this.weapon];
    const scoped = !v && this.aiming && w?.scope;
    game.ui.setScope(scoped);
    const targetFov = scoped ? 14 : this.aiming && !v ? 55 : (v && Math.abs(v.speed) > 40 ? 80 : 70);
    cam.fov = lerp(cam.fov, targetFov, Math.min(1, dt * 8)); cam.updateProjectionMatrix();
    const dirH = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    let target, dist;
    if (v) {
      if (this.firstPerson) {
        const sp = v.seatPos(0); sp.y += 1.0;
        cam.position.copy(sp);
        if (v.isAir || v.cat === 'plane' || v.loop) { cam.quaternion.copy(v.mesh.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)); }
        else cam.lookAt(sp.clone().add(dirH));
        return;
      }
      dist = v.radius * 2.2 + 4;
      target = v.pos.clone(); target.y += v.size[1] * 0.8 + 0.5;
      if (v.cat === 'plane' || v.loop) {
        // Verfolgerkamera
        const back = new THREE.Vector3(0, 0, -1).applyQuaternion(v.mesh.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.mesh.quaternion);
        const want = v.pos.clone().addScaledVector(back, dist).addScaledVector(up, v.size[1] * 0.8 + 1.5);
        cam.position.lerp(want, Math.min(1, dt * 6)); cam.up.lerp(up, Math.min(1, dt * 3)); cam.lookAt(v.pos.clone().addScaledVector(up, 1.5));
        this.applyShake(); return;
      }
      cam.up.set(0, 1, 0);
      // Kamera folgt langsam der Fahrtrichtung
      const ms = Math.abs(game.input.mdx) + Math.abs(game.input.mdy);
      this.idleCam = ms > 0 ? 0 : (this.idleCam ?? 0) + dt;
      if (this.idleCam > 1.5 && Math.abs(v.speed) > 3) {
        const vy = v.cat === 'plane' ? new THREE.Euler().setFromQuaternion(v.mesh.quaternion, 'YXZ').y : v.yaw;
        this.camYaw += angDiff(this.camYaw, vy + (v.speed < -1 ? Math.PI : 0)) * Math.min(1, dt * 2);
        this.camPitch = lerp(this.camPitch, 0.2, dt);
      }
    } else {
      cam.up.set(0, 1, 0);
      if (this.firstPerson || (this.aiming && w?.scope)) {
        cam.position.copy(this.pos).add(new THREE.Vector3(Math.sin(this.yaw) * 0.25, 1.72, Math.cos(this.yaw) * 0.25));
        cam.lookAt(cam.position.clone().add(dirH)); this.applyShake(); return;
      }
      target = this.pos.clone(); target.y += 1.6;
      dist = this.aiming ? 2.4 : this.parachute ? 8 : 4.6;
      if (this.aiming) target.add(new THREE.Vector3(-Math.cos(this.camYaw) * 0.7, 0, Math.sin(this.camYaw) * 0.7));
    }
    // Kollision der Kamera
    const back = dirH.clone().negate();
    const hit = world.raycast(target, back, dist + 0.5);
    const d = hit ? Math.max(0.6, hit.dist - 0.4) : dist;
    this.camDist = lerp(this.camDist, d, Math.min(1, dt * (d < this.camDist ? 20 : 4)));
    cam.position.copy(target).addScaledVector(back, this.camDist);
    const gy = world.ground(cam.position.x, cam.position.z, cam.position.y);
    if (cam.position.y < gy + 0.4) cam.position.y = gy + 0.4;
    cam.lookAt(target.clone().addScaledVector(dirH, 10));
    this.applyShake();
  }
  applyShake() {
    const s = this.game.effects.shake; if (s <= 0) return;
    this.game.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
  }
}
