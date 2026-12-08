// Spiel-Kern: Zustand, Wirtschaft, Fahndung, Marker, NPC-Spawning, Speichern
import * as THREE from 'three';
import { World, BLOCK } from './world.js';
import { CITIES, POI, AIRPORTS, MARINAS, ll, cityByName } from './geo.js';
import { Vehicle, VEHICLES, COLORS } from './vehicles.js';
import { Weapons, Effects, WEAPONS, WEAPON_ORDER } from './weapons.js';
import { Player } from './player.js';
import { Ped, TrafficCar, ChaseAI } from './npc.js';
import { createMarker, createCreature, createTree } from './models.js';
import { PROPERTIES, BUSINESSES, SHOPS, GAS_STATIONS, PACKS, ADVENT, SECRETS, corner, FURNITURE } from './data.js';
import { rnd, pick, clamp, fmtMoney } from './util.js';
import { sfx } from './audio.js';
import { Missions } from './missions.js';
import { Secrets } from './secrets.js';

export const DEFAULT_STATE = () => ({
  v: 1, char: 'jack', money: 5000, health: 100, armor: 0,
  pos: null, weapons: { pistol: { mag: 15, reserve: 45 } }, weapon: 'pistol', locker: {},
  garage: [{ type: 'kleinwagen', color: 0xc0182a }], properties: [], propData: {},
  businesses: {}, story: 0, gnomes: [], secrets: [], packs: [], advent: [], pets: [],
  stats: { kills: 0, deaths: 0, robberies: 0, races: 0, missions: 0, earned: 0 },
  jailUntil: 0, lastSeen: Date.now(), bounty: 0,
});

export class Game {
  constructor({ scene, camera, renderer, opts, settings, input }) {
    this.scene = scene; this.camera = camera; this.renderer = renderer; this.opts = opts; this.settings = settings; this.input = input;
    this.time = 0; this.timeScale = 1;
    this.state = DEFAULT_STATE();
    this.state.wanted = 0;
    this.vehicles = []; this.peds = []; this.traffic = []; this.police = []; this.markers = []; this.wildlife = [];
    this.lastCrimeSeen = 0;
  }

  init(onProgress) {
    this.world = new World(this.scene, this.opts);
    onProgress?.('Erzeuge Griechenland…');
    this.world.build();
    this.effects = new Effects(this);
    this.weapons = new Weapons(this);
    this.player = new Player(this);
    this.missions = new Missions(this);
    this.secrets = new Secrets(this);
    this.setupMarkers();
    this.spawnWorldVehicles();
    this.secrets.init();
  }

  // ---------- Speicherstand ----------
  applySave(s) {
    const st = Object.assign(DEFAULT_STATE(), s || {});
    st.wanted = 0;
    this.state = st;
    this.player.setCharacter(st.char);
    this.player.health = st.health > 0 ? st.health : 100; this.player.armor = st.armor ?? 0; this.player.alive = true;
    const p = st.pos && Number.isFinite(st.pos[0]) && Math.abs(st.pos[0]) < 6000 ? st.pos : null;
    if (p) this.player.teleport(p[0], undefined, p[2]); else this.player.teleport(POI.spawn[0] + 8.5, undefined, POI.spawn[1] + 8.5);
    this.player.equip(st.weapons[st.weapon] || st.weapon === 'fist' ? st.weapon : 'fist');
    this.applyOfflineIncome();
    if (st.jailUntil > Date.now()) this.sendToJail(true);
    (st.pets || []).forEach(k => this.spawnPet(k));
    this.ui?.refresh();
  }
  serialize() {
    const st = this.state, p = this.player;
    st.health = p.health; st.armor = p.armor;
    if (!st.onMoon && !st.inBackrooms && !st.inInterior) st.pos = [p.pos.x, p.pos.y, p.pos.z];
    st.lastSeen = Date.now();
    const { wanted, onMoon, inBackrooms, inInterior, god, ...rest } = st;
    return JSON.parse(JSON.stringify(rest));
  }
  save() {
    const data = this.serialize();
    try { localStorage.setItem('ge_save_' + (this.net?.user ?? 'local'), JSON.stringify(data)); } catch (e) { }
    this.net?.saveCloud(data);
  }
  applyOfflineIncome() {
    const st = this.state; const now = Date.now();
    let total = 0;
    for (const b of BUSINESSES) { const o = st.businesses[b.id]; if (!o) continue; const hours = Math.min(72, (now - (o.last ?? now)) / 3600000); total += b.income * (o.level ?? 1) * hours; o.last = now; }
    if (total > 1) { st.money += Math.floor(total); this.ui?.toast(`Passives Einkommen: ${fmtMoney(total)}`, 5000); }
  }

  addMoney(n, why) {
    this.state.money += n; if (n > 0) this.state.stats.earned += n;
    this.ui?.moneyPop(n, why); if (n > 0) sfx.coin();
  }
  spend(n) { if (this.state.money < n) { this.ui.toast('Nicht genug Geld!'); return false; } this.state.money -= n; this.ui.moneyPop(-n); this.save(); return true; }

  // ---------- Ziele für Waffen ----------
  targets() {
    const out = [];
    for (const p of this.peds) if (p.alive) out.push(p);
    for (const p of this.wildlife) if (p.alive) out.push(p);
    for (const v of this.vehicles) if (!v.destroyed) { v.alive = true; out.push(v); }
    if (!this.player.vehicle && this.player.alive) out.push(this.player);
    if (this.net) for (const r of this.net.targets()) out.push(r);
    return out;
  }
  radiusDamage(pos, r, dmg, src) {
    for (const t of this.targets()) {
      const d = t.pos.distanceTo(pos); if (d > r + (t.radius ?? 0)) continue;
      const f = 1 - Math.max(0, d - (t.radius ?? 0)) / r;
      t.damage(dmg * f, src, false);
      if (!t.isVehicle && t.vy !== undefined) t.vy = 6 * f;
      if (t.isVehicle && !t.isAir && t.vel) { const dir = t.pos.clone().sub(pos).setY(0).normalize(); t.vel.addScaledVector(dir, 12 * f); t.onGround = false; t.vy = 8 * f; }
    }
    if (this.player.alive && !this.player.vehicle && src !== 'player') { }
    if (src === 'player') { this.crime(pos, 1, 'Explosion'); }
  }

  // ---------- Kriminalität & Fahndung ----------
  witnesses(pos, r) {
    if (this.state.onMoon || this.state.inBackrooms) return false;
    for (const p of this.peds) if (p.alive && p.role === 'civ' && p.pos.distanceTo(pos) < r) return true;
    for (const p of this.police) if (p.v && p.v.pos.distanceTo(pos) < r * 2) return true;
    return !!this.world.cityAt(pos.x, pos.z) && Math.random() < 0.6;
  }
  crime(pos, lvl, why) {
    if (this.missions.noCrime) return;
    if (this.witnesses(pos, 60)) this.addWanted(lvl, why);
    for (const p of this.peds) if (p.role === 'civ' && p.pos.distanceTo(pos) < 50) p.state = 'flee';
  }
  addWanted(n, why) {
    const st = this.state; if (this.player.jailed) return;
    const old = st.wanted;
    st.wanted = clamp(Math.max(st.wanted, 0) + n, 0, 5);
    this.lastCrimeSeen = this.time;
    if (st.wanted > old) { this.ui.toast(`Fahndungslevel ${st.wanted}★ ${why ? '– ' + why : ''}`); sfx.alarm(); }
    this.ui.refresh();
  }
  clearWanted() {
    this.state.wanted = 0;
    for (const p of this.police) { p.v && (p.v.ai = null, p.v.sirenOn = false); p.crew?.forEach(c => c.aggro = false); }
    this.ui.refresh();
  }
  onPlayerShot(origin) {
    if (this.state.wanted === 0 && Math.random() < 0.25) this.crime(origin, 1, 'Schüsse');
    else for (const p of this.peds) if (p.role === 'civ' && p.pos.distanceTo(origin) < 40) p.state = 'flee';
  }
  onPedKilled(ped, src, head) {
    if (src !== 'player') return;
    const st = this.state; st.stats.kills++;
    if (ped.role === 'police' && !st.onMoon) this.addWanted(st.wanted < 2 ? 2 - st.wanted : 1, 'Polizist getötet');
    else if (ped.role === 'civ' && ped.kind === 'human') this.crime(ped.pos, 1, 'Mord');
    if (ped.kind === 'human' && ped.role !== 'civ') this.addMoney(Math.floor(rnd(40, 200)));
    else if (ped.kind === 'human') this.addMoney(ped.money);
    if (ped.kind === 'alien') this.addMoney(5000, 'Alien');
    if (head) this.ui.toast('Kopfschuss!', 900);
    this.missions.onKill(ped);
    this.secrets.onKill(ped);
  }
  onVehicleDestroyed(v, src) {
    if (src === 'player') { if (v.type === 'police' || v.type === 'policeheli') this.addWanted(1, 'Polizeifahrzeug zerstört'); else this.crime(v.pos, 1, 'Fahrzeug gesprengt'); }
    if (v.ai instanceof TrafficCar) { v.ai.detached = true; v.ai.ejectDriver(); }
  }
  onCrash(v, s) { if (v.driver === 'player' && s > 20) this.effects.shake = Math.max(this.effects.shake, 0.4); }
  onStunt(t, ms) { this.ui.toast('🏆 ' + t + ' +$500', ms); this.addMoney(500, 'Stunt'); }

  onPlayerDeath(src) {
    const st = this.state; st.stats.deaths++;
    const busted = st.wanted > 0 && !st.onMoon;
    this.ui.bigText(busted ? 'VERHAFTET' : 'WASTED', busted ? '#3a7bd5' : '#c0182a');
    if (this.net && src?.remoteId) this.net.reportKill(src.remoteId);
    setTimeout(() => {
      if (this.player.vehicle) this.player.exit();
      if (busted) { this.sendToJail(); }
      else {
        const fee = Math.min(5000, Math.floor(st.money * 0.05)); st.money -= fee;
        const h = this.nearestHospital();
        this.player.teleport(h[0], undefined, h[1]); this.ui.toast(`Krankenhausrechnung: ${fmtMoney(fee)}`);
        if (st.onMoon) this.secrets.leaveMoon(true);
        if (st.inBackrooms) this.secrets.leaveBackrooms(true);
      }
      this.player.alive = true; this.player.health = 100; this.clearWanted(); this.save();
    }, 3500);
  }
  nearestHospital() {
    let best = null, bd = Infinity;
    for (const m of this.markers) if (m.type === 'hospital') { const d = m.pos.distanceTo(this.player.pos); if (d < bd) { bd = d; best = m; } }
    return best ? [best.pos.x, best.pos.z] : [POI.spawn[0], POI.spawn[1]];
  }
  sendToJail(resume) {
    const st = this.state, pr = this.world.prison;
    if (!resume) {
      st.jailUntil = Date.now() + 5 * 60 * 1000;
      // Waffen außerhalb des Waffenlagers werden beschlagnahmt
      const kept = {}; st.weapons = kept; st.weapon = 'fist'; this.player.equip('fist');
      this.ui.toast('5 Minuten Gefängnis! Waffen beschlagnahmt (Waffenlager zu Hause ist sicher). Mitspieler können dich befreien.', 6000);
    }
    this.player.jailed = true; this.clearWanted();
    this.player.teleport(pr.x, undefined, pr.z + 10);
    this.net?.send({ t: 'jail', until: st.jailUntil });
  }
  releaseFromJail(by) {
    const st = this.state, pr = this.world.prison;
    st.jailUntil = 0; this.player.jailed = false;
    this.player.teleport(pr.gate.x, undefined, pr.gate.z + 6);
    this.ui.toast(by ? `${by} hat dich befreit!` : 'Du bist frei!', 4000);
    this.net?.send({ t: 'jail', until: 0 }); this.save();
  }

  // ---------- Marker ----------
  addMarker(m) {
    m.pos = new THREE.Vector3(m.x, m.y ?? this.world.ground(m.x, m.z), m.z);
    m.radius = m.radius ?? 2.5;
    if (m.color !== null) { m.mesh = createMarker(m.color ?? 0xffcc00, m.radius * 0.7, m.h ?? 5); m.mesh.position.copy(m.pos); this.scene.add(m.mesh); }
    this.markers.push(m); return m;
  }
  removeMarker(m) { if (m.mesh) this.scene.remove(m.mesh); this.markers = this.markers.filter(x => x !== m); }
  setupMarkers() {
    const shopColors = { armeria: 0xff4444, cars: 0x44aaff, bank: 0x33cc66, hospital: 0xffffff, garage: 0xaa66ff, jobs: 0xffaa00, race: 0xff66cc };
    const labels = { armeria: 'Armeria (Waffen kaufen)', cars: 'Autohaus', bank: 'Bank (überfallen)', hospital: 'Krankenhaus (heilen $500)', garage: 'Garage', jobs: 'Jobcenter', race: 'Rennen starten' };
    for (const s of SHOPS) {
      const [x, z] = corner(s.city, ...s.at);
      this.addMarker({ type: s.type, x, z, label: `${s.name}: ${labels[s.type]}`, color: shopColors[s.type], inVehicle: s.type === 'garage' || s.type === 'race', icon: s.type, name: s.name, city: s.city });
    }
    for (const a of AIRPORTS) {
      this.addMarker({ type: 'air', x: a.hangar.x, z: a.hangar.z, label: `${a.name}: Flugzeughändler & Hangar`, color: 0x44ddff, inVehicle: true, icon: 'air' });
    }
    for (const m of MARINAS) {
      this.addMarker({ type: 'boats', x: m.land.x, z: m.land.z, label: `${m.name}: Bootshändler & Liegeplatz`, color: 0x2266ff, inVehicle: true, icon: 'boats', spawn: m.spawn });
    }
    for (const p of PROPERTIES) {
      const l = this.world.findLand(p.pos[0], p.pos[1]); p.x = l.x; p.z = l.z; p.y = this.world.height(l.x, l.z);
      this.buildHouse(p);
      this.addMarker({ type: 'property', x: p.x, z: p.z + (p.type === 'mansion' ? 16 : 10), label: p.name, color: 0x66ff66, prop: p, icon: 'property', inVehicle: true });
    }
    for (const b of BUSINESSES) {
      const [x, z] = corner(b.city, ...b.at);
      this.addMarker({ type: 'business', x: x - 17, z, label: b.name, color: 0xffd700, biz: b, icon: 'business' });
    }
    // Tankstellen
    for (const [road, f] of GAS_STATIONS) {
      const r = this.world.highways.find(h => h.name === road); if (!r) continue;
      const i = Math.floor(r.samples.length * f), a = r.samples[i], b = r.samples[Math.min(i + 1, r.samples.length - 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const x = a.x - dz / l * 22, z = a.z + dx / l * 22;
      if (this.world.height(x, z) < 1) continue;
      this.buildGasStation(x, z, Math.atan2(dx, dz));
      this.addMarker({ type: 'gas', x, z, label: 'Tankstelle (E: überfallen mit Waffe)', color: 0xff8800, icon: 'gas', cooldown: 0 });
    }
    // Gefängnistor
    const pr = this.world.prison;
    this.addMarker({ type: 'prisongate', x: pr.gate.x, z: pr.gate.z, label: 'Gefängnistor: Mitspieler befreien', color: 0x8888ff, icon: 'prison' });
  }
  buildHouse(p) {
    const g = new THREE.Group(); const big = p.type === 'mansion';
    const wall = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.6 });
    const W = big ? 30 : 16, D = big ? 22 : 12, H = big ? 9 : 6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wall); body.position.y = H / 2; body.castShadow = body.receiveShadow = true; g.add(body);
    if (big) { const b2 = new THREE.Mesh(new THREE.BoxGeometry(W * 0.6, H * 0.7, D * 0.7), wall); b2.position.set(-W * 0.15, H + H * 0.35, 0); b2.castShadow = true; g.add(b2); }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, H * 0.5, 0.2), new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.9, roughness: 0.05 })); glass.position.set(0, H * 0.5, D / 2 + 0.05); g.add(glass);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.3, 5), new THREE.MeshStandardMaterial({ color: 0x33aadd, roughness: 0.05, metalness: 0.2 })); pool.position.set(0, 0.15, D / 2 + 5); g.add(pool);
    g.position.set(p.x, p.y, p.z - 4); this.scene.add(g);
    this.world.addBox(p.x - W / 2, p.z - 4 - D / 2, p.x + W / 2, p.z - 4 + D / 2, p.y + H * (big ? 1.7 : 1));
    p.mesh = g;
  }
  buildGasStation(x, z, yaw) {
    const g = new THREE.Group(); const y = this.world.height(x, z);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 9), new THREE.MeshStandardMaterial({ color: 0xd8262e })); roof.position.y = 5; g.add(roof);
    for (const [px, pz] of [[-6, -4], [6, -4], [-6, 4], [6, 4]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 0.4), new THREE.MeshStandardMaterial({ color: 0xeeeeee })); c.position.set(px, 2.5, pz); g.add(c); }
    for (const px of [-3, 3]) { const pm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x2255aa })); pm.position.set(px, 0.8, 0); g.add(pm); }
    const shop = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 6), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })); shop.position.set(0, 2, -9); shop.castShadow = true; g.add(shop);
    g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    const sx = x - Math.sin(yaw) * 9, sz = z - Math.cos(yaw) * 9;
    this.world.addBox(sx - 4.5, sz - 4.5, sx + 4.5, sz + 4.5, y + 4);
  }

  tryInteract(inVehicle) {
    const p = this.player.pos; let best = null, bd = Infinity;
    for (const m of this.markers) {
      if (m.hidden || (inVehicle && !m.inVehicle)) continue;
      const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z);
      if (d < m.radius + (inVehicle ? 4 : 0.5) && Math.abs(m.pos.y - p.y) < 8 && d < bd) { bd = d; best = m; }
    }
    if (!best) return false;
    this.interact(best); return true;
  }
  nearestMarker() {
    const p = this.player.pos; let best = null, bd = Infinity;
    for (const m of this.markers) {
      if (m.hidden || (this.player.vehicle && !m.inVehicle)) continue;
      const d = Math.hypot(m.pos.x - p.x, m.pos.z - p.z);
      if (d < m.radius + (this.player.vehicle ? 4 : 0.5) && Math.abs(m.pos.y - p.y) < 8 && d < bd) { bd = d; best = m; }
    }
    return best;
  }
  interact(m) {
    const ui = this.ui, st = this.state;
    if (m.onInteract) return m.onInteract(m);
    switch (m.type) {
      case 'armeria': ui.openArmeria(); break;
      case 'cars': ui.openDealer('cars', m); break;
      case 'air': ui.openDealer('air', m); break;
      case 'boats': ui.openDealer('boats', m); break;
      case 'garage': ui.openGarage(m); break;
      case 'hospital': if (this.spend(500)) { this.player.health = 100; ui.toast('Geheilt!'); } break;
      case 'jobs': ui.openJobs(m); break;
      case 'race': ui.openRaces(m); break;
      case 'property': ui.openProperty(m.prop, m); break;
      case 'business': ui.openBusiness(m.biz); break;
      case 'bank': case 'gas': this.startRobbery(m); break;
      case 'prisongate': this.net?.online ? ui.openPrison() : ui.toast('Nur online: Mitspieler befreien'); break;
      default: ui.toast(m.label);
    }
  }
  startRobbery(m) {
    const w = WEAPONS[this.state.weapon];
    if (!w || w.cat === 'melee') { this.ui.toast('Du brauchst eine Schusswaffe für einen Überfall!'); return; }
    if (m.cooldownUntil > this.time) { this.ui.toast('Hier wurde gerade erst überfallen. Komm später wieder.'); return; }
    const bank = m.type === 'bank';
    if (this.missions.active?.step?.t === 'rob') { this.missions.robTick?.(); }
    this.robbery = { m, t: 0, need: bank ? 30 : 10, reward: bank ? Math.floor(rnd(80000, 200000)) : Math.floor(rnd(4000, 15000)) };
    this.addWanted(bank ? 3 : 1, 'Überfall');
    this.ui.toast(bank ? 'Banküberfall! Bleib im Tresorraum bis der Balken voll ist!' : 'Überfall! Bleib im Kassenbereich!', 3000);
  }
  updateRobbery(dt) {
    const r = this.robbery; if (!r) return;
    if (this.player.pos.distanceTo(r.m.pos) > 9 || !this.player.alive) { this.ui.toast('Überfall abgebrochen'); this.robbery = null; this.ui.progress(null); return; }
    r.t += dt; this.ui.progress(r.t / r.need, r.m.type === 'bank' ? 'Tresor knacken…' : 'Kasse leeren…');
    if (r.t >= r.need) {
      this.addMoney(r.reward, 'Beute'); this.state.stats.robberies++;
      this.addWanted(r.m.type === 'bank' ? 2 : 1, 'Überfall');
      r.m.cooldownUntil = this.time + 300; this.robbery = null; this.ui.progress(null); this.save();
    }
  }

  // ---------- Fahrzeuge in der Welt ----------
  spawnVehicle(type, x, z, yaw = 0, color) {
    const v = new Vehicle(this, type, x, z, yaw, color);
    this.vehicles.push(v); return v;
  }
  spawnWorldVehicles() {
    const W = this.world;
    for (const a of AIRPORTS) {
      const fx = Math.cos(a.rot), fz = Math.sin(a.rot), sx = -fz, sz = fx;
      const s = a.spawn;
      this.spawnVehicle('prop', s.x + sx * 40, s.z + sz * 40, s.yaw, 0xffffff).world = true;
      this.spawnVehicle('jet', s.x + sx * 40 + fx * 40, s.z + sz * 40 + fz * 40, s.yaw, 0xf2f2f2).world = true;
      this.spawnVehicle('heli', a.heliPad.x, a.heliPad.z, s.yaw, 0x1b3fa6).world = true;
    }
    const ta = AIRPORTS[1]; this.spawnVehicle('blimp', ta.heliPad.x + 60, ta.heliPad.z, 0).world = true;
    for (const m of MARINAS) {
      this.spawnVehicle('speedboat', m.spawn.x, m.spawn.z, rnd(0, 6), pick(COLORS)).world = true;
      const s2 = W.findSea(m.spawn.x + 40, m.spawn.z + 40); this.spawnVehicle('speedboat', s2.x, s2.z, 1).world = true;
    }
    const yp = W.findSea(MARINAS[0].spawn.x - 120, MARINAS[0].spawn.z + 60); this.spawnVehicle('yacht', yp.x, yp.z, 0.5).world = true;
    const sp = W.findSea(...POI.cruise); this.spawnVehicle('cruise', sp.x, sp.z, 1.2).world = true;
    const cp = W.findSea(...POI.carrier); const car = this.spawnVehicle('carrier', cp.x, cp.z, 0.3); car.world = true;
    // Jets & Heli auf dem Träger
    car.syncMesh();
    for (const [i, t] of [[0, 'fighter'], [1, 'fighter'], [2, 'attackheli']]) {
      const lp = new THREE.Vector3(i === 2 ? 10 : -2 + i * 12 - 6, 0, i === 2 ? -40 : 30 - i * 25).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.yaw).add(car.pos);
      const v = this.spawnVehicle(t, lp.x, lp.z, car.yaw); v.pos.y = car.pos.y + car.def.deck + 0.1; v.world = true; v.syncMesh();
    }
    const subp = W.findSea(cp.x + 200, cp.z - 100); this.spawnVehicle('sub', subp.x, subp.z, 0).world = true;
    // Militärbasis mit Panzer beim Gefängnis
    const pr = W.prison; this.spawnVehicle('tank', pr.x + 80, pr.z, 0).world = true;
    // Autos beim Spawn
    const [sx, sz] = POI.spawn;
    const types = ['sport', 'motorrad', 'cabrio', 'suv', 'retro'];
    types.forEach((t, i) => { const v = this.spawnVehicle(t, Math.round(sx / BLOCK) * BLOCK + 3.5, Math.round(sz / BLOCK) * BLOCK + 20 + i * 7, Math.PI); v.world = true; });
  }
  spawnOwned(entry, x, z, yaw) {
    const v = this.spawnVehicle(entry.type, x, z, yaw, entry.color);
    v.owned = true; return v;
  }
  spawnPet(kind) {
    const p = this.player.pos;
    const pet = new Ped(this, p.x + 2, p.z + 2, 'pet', { kind });
    pet.follow = this.player; pet.hostile = false; pet.ignoreHits = true; this.wildlife.push(pet);
  }

  // ---------- NPC-Spawning ----------
  manageSpawns() {
    const p = this.player.pos, q = this.opts.quality, st = this.state;
    const maxPeds = q === 'high' ? 26 : q === 'medium' ? 18 : 10, maxTraffic = q === 'high' ? 16 : q === 'medium' ? 11 : 6;
    // Entfernen
    for (const ped of this.peds) if ((ped.pos.distanceTo(p) > 200 && !ped.mission) || (ped.dead > 25)) ped.remove();
    this.peds = this.peds.filter(x => !x.removed);
    for (const t of this.traffic) if (t.v.pos.distanceTo(p) > 380) { t.v.remove(); t.removed = true; }
    this.traffic = this.traffic.filter(t => !t.removed);
    for (const v of this.vehicles) {
      const far = v.pos.distanceTo(p) > 450;
      if (v.removed || v.world || v.driver === 'player' || v.mission) { if (v.destroyed && v.world && v.wreckTime > 60 && far) { v.remove(); this.respawnWorld(v); } continue; }
      if ((far && !v.ai) || (v.destroyed && v.wreckTime > 40)) v.remove();
    }
    this.vehicles = this.vehicles.filter(v => !v.removed);
    if (st.onMoon || st.inBackrooms || st.inInterior) return;
    // Fußgänger
    const city = this.world.cityAt(p.x, p.z) ?? (this.world.nearestCity(p.x, p.z).dist < 260 ? this.world.nearestCity(p.x, p.z).city : null);
    const civ = this.peds.filter(x => x.role === 'civ').length;
    if (city && civ < maxPeds) {
      const streets = this.world.streets.filter(s => s.city === city && Math.abs(s.coord - (s.axis === 0 ? p.x : p.z)) < 150);
      for (let i = 0; i < 3 && streets.length; i++) {
        const s = pick(streets); const side = Math.random() < 0.5 ? -1 : 1;
        const along = clamp((s.axis === 0 ? p.z : p.x) + rnd(-120, 120), s.a, s.b);
        const x = s.axis === 0 ? s.coord + side * 8.5 : along, z = s.axis === 0 ? along : s.coord + side * 8.5;
        if (Math.hypot(x - p.x, z - p.z) < 30) continue;
        const ped = new Ped(this, x, z, 'civ'); ped.street = s; ped.dir = Math.random() < 0.5 ? 1 : -1; this.peds.push(ped);
      }
    }
    // Verkehr
    if (this.traffic.length < maxTraffic) {
      const roll = Math.random();
      const near = this.world.streets.filter(s => { const c = s.axis === 0 ? p.x : p.z; const al = s.axis === 0 ? p.z : p.x; return Math.abs(s.coord - c) < 220 && al > s.a - 200 && al < s.b + 200; });
      if (near.length && roll < 0.7) {
        const s = pick(near); const along = clamp((s.axis === 0 ? p.z : p.x) + rnd(-180, 180), s.a + 5, s.b - 5);
        const pos = s.axis === 0 ? [s.coord, along] : [along, s.coord];
        if (Math.hypot(pos[0] - p.x, pos[1] - p.z) > 60) this.addTraffic(s, along);
      } else {
        for (const h of this.world.highways) {
          const i = Math.floor(rnd(0, h.samples.length - 1)); const s = h.samples[i];
          if (Math.hypot(s.x - p.x, s.z - p.z) < 300 && Math.hypot(s.x - p.x, s.z - p.z) > 80) { this.addTraffic({ highway: true, samples: h.samples }, i); break; }
        }
      }
    }
    // Geparkte Autos
    const parked = this.vehicles.filter(v => !v.world && !v.ai && !v.owned && !v.mission && v.driver !== 'player').length;
    if (city && parked < 6) {
      const s = pick(this.world.streets.filter(s => s.city === city));
      if (s) { const along = rnd(s.a + 10, s.b - 10); const x = s.axis === 0 ? s.coord + 6 : along, z = s.axis === 0 ? along : s.coord - 6; if (Math.hypot(x - p.x, z - p.z) > 50) this.spawnVehicle(pick(['kleinwagen', 'limousine', 'kombi', 'suv', 'van', 'pickup', 'retro', 'motorrad', 'sport', 'taxi']), x, z, s.axis === 0 ? 0 : Math.PI / 2); }
    }
    this.secrets.manageWildlife();
  }
  addTraffic(street, along) {
    const type = pick(['kleinwagen', 'kleinwagen', 'limousine', 'limousine', 'kombi', 'suv', 'van', 'pickup', 'taxi', 'taxi', 'retro', 'sport', 'motorrad']);
    const t = new TrafficCar(this, street, along, Math.random() < 0.5 ? 1 : -1, type);
    this.traffic.push(t); this.vehicles.push(t.v);
  }
  respawnWorld(v) { const nv = this.spawnVehicle(v.type, v.spawnX ?? v.pos.x, v.spawnZ ?? v.pos.z, v.yaw, v.color); nv.world = true; }

  managePolice(dt) {
    const st = this.state, p = this.player.pos;
    this.police = this.police.filter(c => !(c.v?.removed) && (c.v ? !c.v.destroyed || c.crew.some(x => x.alive) : c.crew.some(x => x.alive && !x.removed)));
    if (st.wanted === 0) {
      for (const c of this.police) if (c.v && c.v.pos.distanceTo(p) > 150) { c.v.remove(); c.crew.forEach(x => x.remove()); c.gone = true; }
      this.police = this.police.filter(c => !c.gone);
      return;
    }
    // Fahndung abbauen
    let seen = false;
    for (const c of this.police) { const pos = c.v ? c.v.pos : c.crew[0]?.pos; if (pos && pos.distanceTo(p) < 70 + st.wanted * 10) seen = true; for (const x of c.crew) if (x.alive && x.pos.distanceTo(p) < 50) seen = true; }
    if (seen) this.lastCrimeSeen = this.time;
    const lose = 10 + st.wanted * 5;
    this.ui.setWantedFlash(this.time - this.lastCrimeSeen > 3);
    if (this.time - this.lastCrimeSeen > lose) { st.wanted--; this.lastCrimeSeen = this.time; this.ui.refresh(); if (st.wanted === 0) { this.ui.toast('Fahndung beendet'); this.missions.onWantedCleared(); } }
    // Verstärkung
    this.policeTimer = (this.policeTimer ?? 0) - dt; if (this.policeTimer > 0) return; this.policeTimer = 4;
    const wantCars = Math.ceil(st.wanted * 1.3);
    const cars = this.police.filter(c => c.v && c.v.cat === 'car').length;
    if (st.onMoon) { if (this.peds.filter(x => x.kind === 'alien').length < st.wanted * 3) for (let i = 0; i < 2; i++) { const a = rnd(0, 6.28); const al = new Ped(this, p.x + Math.cos(a) * 60, p.z + Math.sin(a) * 60, 'police', { kind: 'alien', weapon: 'laser' }); al.aggro = true; this.peds.push(al); this.police.push({ crew: [al] }); } return; }
    if (cars < wantCars) {
      const a = rnd(0, Math.PI * 2), d = 140;
      let x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const s = this.world.streets.length ? this.nearestStreetPoint(x, z) : null; if (s) { x = s[0]; z = s[1]; }
      if (this.world.height(x, z) > 0.5) {
        const v = this.spawnVehicle(st.wanted >= 5 && Math.random() < 0.3 ? 'tank' : 'police', x, z, Math.atan2(p.x - x, p.z - z));
        const ai = new ChaseAI(this, v); const crew = [];
        this.police.push({ v, ai, crew });
      }
    }
    if (st.wanted >= 3 && !this.police.some(c => c.v?.type === 'policeheli' && !c.v.destroyed)) {
      const v = this.spawnVehicle('policeheli', p.x + 150, p.z + 150, 0); v.pos.y = this.world.ground(p.x, p.z) + 60; v.flying = true;
      this.police.push({ v, ai: new ChaseAI(this, v), crew: [] });
    }
  }
  nearestStreetPoint(x, z) {
    let best = null, bd = Infinity;
    for (const s of this.world.streets) {
      const c = s.axis === 0 ? x : z; if (Math.abs(s.coord - c) > bd) continue;
      const al = clamp(s.axis === 0 ? z : x, s.a, s.b);
      const px = s.axis === 0 ? s.coord : al, pz = s.axis === 0 ? al : s.coord, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = [px, pz]; }
    }
    return bd < 200 ? best : null;
  }
  updatePolice(dt) {
    for (const c of this.police) {
      if (!c.v || c.v.destroyed) continue;
      const v = c.v;
      if (v.driver === 'player' || !c.ai || v.ai !== c.ai) continue;
      const ctrl = c.ai.control(dt);
      v.update(dt, ctrl);
      // Polizisten steigen aus
      if (c.ai.stopped && c.crew.length === 0 && v.cat === 'car' && !this.state.onMoon) {
        for (const s of [-1, 1]) {
          const rx = Math.cos(v.yaw) * s * 2.2, rz = -Math.sin(v.yaw) * s * 2.2;
          const cop = new Ped(this, v.pos.x + rx, v.pos.z + rz, 'police', { weapon: this.state.wanted >= 3 ? 'rifle' : 'pistol' }); cop.aggro = true; cop.policeCar = v;
          this.peds.push(cop); c.crew.push(cop);
        }
      }
      if (v.type === 'policeheli' && Math.random() < dt * 0.6 && v.pos.distanceTo(this.player.pos) < 120) {
        const o = v.pos.clone().add(new THREE.Vector3(0, -1, 0)); const dir = this.player.pos.clone().add(new THREE.Vector3(0, 1, 0)).sub(o).normalize();
        this.weapons.fire({ src: v, pos: v.pos }, 'rifle', o, dir);
      }
      // Busted: zu Fuß, Fahndung ≤ 2, Polizist direkt daneben
    }
    if (this.state.wanted > 0 && this.state.wanted <= 2 && !this.player.vehicle && this.player.alive) {
      const cop = this.peds.find(x => x.role === 'police' && x.alive && x.pos.distanceTo(this.player.pos) < 2.2);
      this.bustT = cop && this.player.vel.length() < 1.5 ? (this.bustT ?? 0) + dt : 0;
      if (this.bustT > 2.5) { this.bustT = 0; this.player.alive = false; this.onPlayerDeath('police'); }
    }
  }

  // Fahrzeug-Fahrzeug-Kollision (Spielerfahrzeug)
  vehicleCollisions() {
    const pv = this.player.vehicle; if (!pv || pv.isAir || pv.loop) return;
    for (const o of this.vehicles) {
      if (o === pv || o.destroyed || o.isAir) continue;
      if (o.def.deck && pv.isWater === false) continue;
      const dx = pv.pos.x - o.pos.x, dz = pv.pos.z - o.pos.z, d = Math.hypot(dx, dz), r = (pv.radius + o.radius) * 0.62;
      if (d < r && d > 0.01 && Math.abs(pv.pos.y - o.pos.y) < 3) {
        const nx = dx / d, nz = dz / d, push = r - d;
        const heavy = o.def.deck || o.cat === 'tank';
        pv.pos.x += nx * push * (heavy ? 1 : 0.6); pv.pos.z += nz * push * (heavy ? 1 : 0.6);
        if (!heavy) { o.pos.x -= nx * push * 0.4; o.pos.z -= nz * push * 0.4; }
        const rel = (pv.vel.x - o.vel.x) * -nx + (pv.vel.z - o.vel.z) * -nz;
        if (rel > 0) {
          pv.vel.x += nx * rel * 0.6; pv.vel.z += nz * rel * 0.6;
          if (!heavy) { o.vel.x -= nx * rel * 0.5; o.vel.z -= nz * rel * 0.5; }
          if (rel > 8) { pv.damage(rel * 6, 'crash'); o.damage(rel * 8, 'player'); this.effects.sparks(o.pos.clone().add(new THREE.Vector3(nx, 1, nz)), 6); }
          if (o.ai instanceof TrafficCar) { o.ai.detached = true; this.traffic = this.traffic.filter(t => t !== o.ai); o.npcDriven = false; o.ai.ejectDriver(); o.ai = null; }
        }
        o.syncMesh();
      }
    }
  }

  // ---------- Items (Packs, Advent, Admin-Geschenke) ----------
  grantItem(r) {
    const st = this.state;
    if (r[0] === 'money') this.addMoney(r[1], 'Geschenk');
    else if (r[0] === 'vehicle') { st.garage.push({ type: r[1], color: r[2] ?? 0xc0182a }); this.ui.toast(`${VEHICLES[r[1]].name} in deiner Garage!`); }
    else if (r[0] === 'weapon') { const w = WEAPONS[r[1]]; const inv = st.weapons[r[1]] ?? (st.weapons[r[1]] = { mag: w.mag ?? 0, reserve: 0 }); inv.reserve += (r[2] ?? (w.mag ?? 0) * 3); if (!w.mag) inv.mag = 0; this.ui.updateWeapon(); }
    else if (r[0] === 'pet') { if (!st.pets.includes(r[1])) { st.pets.push(r[1]); this.spawnPet(r[1]); } }
  }
  describeItem(r) {
    if (r[0] === 'money') return fmtMoney(r[1]);
    if (r[0] === 'vehicle') return VEHICLES[r[1]].name;
    if (r[0] === 'weapon') return WEAPONS[r[1]].name;
    if (r[0] === 'pet') return 'Haustier: ' + r[1];
    return '';
  }
  setSkyMode(mode) {
    const e = this.env; if (!e) return;
    this.skyMode = mode;
    const fog = this.scene.fog;
    e.sky.visible = mode === 'day';
    this.world.water.visible = mode === 'day';
    if (mode === 'day') { this.scene.background = null; fog.color.copy(e.fogColor); fog.near = e.fogNear; fog.far = e.fogFar; e.hemi.intensity = e.hemiI; e.sun.intensity = e.sunI; }
    else if (mode === 'moon') { this.scene.background = new THREE.Color(0x000004); fog.color.set(0x000004); fog.near = 800; fog.far = 3500; e.hemi.intensity = 0.25; e.sun.intensity = e.sunI * 1.2; }
    else if (mode === 'backrooms') { this.scene.background = new THREE.Color(0xc9b458); fog.color.set(0xb8a85a); fog.near = 5; fog.far = 45; e.hemi.intensity = 0.9; }
    else if (mode === 'interior') { this.scene.background = new THREE.Color(0x222222); fog.color.set(0x222222); fog.near = 60; fog.far = 120; e.hemi.intensity = 0.8; }
  }
  setWeather(storm) {
    const e = this.env; if (!e || this.skyMode !== 'day') return;
    const fog = this.scene.fog;
    if (storm) { fog.color.set(0x7a7f86); fog.far = e.fogFar * 0.35; e.sun.intensity = e.sunI * 0.4; e.sky.material.uniforms.top.value.set(0x55606c); e.sky.material.uniforms.horizon.value.set(0x8a9098); }
    else { fog.color.copy(e.fogColor); fog.far = e.fogFar; e.sun.intensity = e.sunI; e.sky.material.uniforms.top.value.set(0x2f7fd8); e.sky.material.uniforms.horizon.value.set(0xcfe6f7); }
  }

  // ---------- Cheats (auch online) ----------
  cheat(code) {
    const c = code.toUpperCase().replace(/[^A-Z0-9]/g, ''), st = this.state, p = this.player, pp = p.pos;
    const sp = t => { const v = this.spawnVehicle(t, pp.x + Math.sin(p.camYaw) * 10, pp.z + Math.cos(p.camYaw) * 10, p.camYaw); return v; };
    const tog = (k, n) => { st[k] = !st[k]; this.ui.toast(`${n}: ${st[k] ? 'AN' : 'AUS'}`); };
    switch (c) {
      case 'GELDREGEN': this.addMoney(1000000, 'Cheat'); break;
      case 'UNSTERBLICH': tog('god', 'Unverwundbar'); break;
      case 'WAFFEN': for (const id of WEAPON_ORDER) { const w = WEAPONS[id]; if (id !== 'fist' && !w.pack) st.weapons[id] = { mag: w.mag ?? 1, reserve: (w.mag ?? 1) * 5 }; } this.ui.toast('Alle Waffen!'); this.ui.updateWeapon(); break;
      case 'MUNITION': tog('infiniteAmmo', 'Unendlich Munition'); this.ui.updateWeapon(); break;
      case 'POLIZEIWEG': this.clearWanted(); this.ui.toast('Fahndung gelöscht'); break;
      case 'FAHNDUNG': this.addWanted(5, 'Cheat'); break;
      case 'PANZER': sp('tank'); break;
      case 'KAMPFJET': sp('fighter'); break;
      case 'KAMPFHELI': sp('attackheli'); break;
      case 'FLIEGENDEYACHT': sp('flyyacht'); break;
      case 'BESEN': sp('broom'); break;
      case 'SPORTWAGEN': sp('super'); break;
      case 'SUPERSPRUNG': tog('superJump', 'Supersprung'); break;
      case 'RENNER': tog('superSpeed', 'Supertempo'); break;
      case 'MONDFAHRT': if (!st.onMoon) this.secrets.enterMoon(); break;
      case 'ERDE': if (st.onMoon) this.secrets.leaveMoon(); if (st.inBackrooms) this.secrets.leaveBackrooms(); break;
      case 'BACKROOMS': if (!st.inBackrooms) this.secrets.enterBackrooms(); break;
      case 'TORNADO': this.secrets.startTornado('Tornado'); break;
      case 'SCHNEE': this.secrets.snow = !this.secrets.snow; break;
      case 'GESUND': p.health = 100; p.armor = 100; if (p.vehicle) p.vehicle.health = p.vehicle.maxHealth; this.ui.toast('Geheilt'); break;
      case 'ZEITLUPE': this.timeScale = this.timeScale < 1 ? 1 : 0.35; this.ui.toast('Zeitlupe ' + (this.timeScale < 1 ? 'AN' : 'AUS')); break;
      case 'FLIEGEN': p.flyMode = !p.flyMode; break;
      default: this.ui.toast('Unbekannter Cheat'); return;
    }
    this.ui.toast('Cheat aktiviert: ' + c); st.cheatsUsed = true; this.ui.refresh();
  }

  // ---------- Hauptschleife ----------
  update(dt) {
    dt *= this.timeScale;
    this.time += dt;
    const st = this.state;
    this.player.update(dt);
    for (const t of this.traffic) t.update(dt);
    this.traffic = this.traffic.filter(t => !t.detached);
    const pp = this.player.pos;
    for (const v of this.vehicles) {
      if (v.removed || v.driver === 'player' || v.npcDriven) continue;
      if (v.ai instanceof ChaseAI) continue;
      if (v.remoteDriven) continue;
      const near = v.pos.distanceTo(pp) < 350;
      if (near || v.destroyed) v.update(dt, null);
    }
    this.updatePolice(dt);
    this.vehicleCollisions();
    for (const p of this.peds) if (!p.removed) p.update(dt);
    for (const p of this.wildlife) if (!p.removed && p.pos.distanceTo(pp) < 300) p.update(dt);
    this.weapons.update(dt);
    this.effects.update(dt);
    this.world.update(dt, this.time);
    this.updateRobbery(dt);
    this.missions.update(dt);
    this.secrets.update(dt);
    this.net?.update(dt);
    // Marker animieren
    for (const m of this.markers) if (m.mesh) { m.mesh.visible = !m.hidden && m.pos.distanceTo(pp) < 400; if (m.mesh.visible) m.mesh.userData.ring.rotation.z += dt; }
    // periodisch
    this.spawnT = (this.spawnT ?? 0) - dt; if (this.spawnT <= 0) { this.spawnT = 0.5; this.manageSpawns(); this.managePolice(0.5); }
    this.saveT = (this.saveT ?? 30) - dt; if (this.saveT <= 0) { this.saveT = 30; this.save(); }
    this.incomeT = (this.incomeT ?? 60) - dt; if (this.incomeT <= 0) { this.incomeT = 60; this.applyOfflineIncome(); }
    // Gefängnis
    if (this.player.jailed) {
      const pr = this.world.prison;
      if (Math.abs(pp.x - pr.x) > 46 || Math.abs(pp.z - pr.z) > 46 || this.player.vehicle) { if (this.player.vehicle) this.player.exit(); this.player.flyMode = false; this.player.teleport(pr.x, undefined, pr.z + 10); }
      if (Date.now() > st.jailUntil) this.releaseFromJail();
    }
    // Hinweis
    const m = this.nearestMarker();
    this.ui.prompt(m ? (this.input.isTouch ? 'E: ' : '[E] ') + m.label : (this.player.vehicle ? null : this.vehiclePrompt()));
    this.ui.update(dt);
  }
  vehiclePrompt() {
    for (const v of this.vehicles) if (!v.destroyed && v.pos.distanceTo(this.player.pos) - v.radius < (v.def.deck ? 6 : 2.8)) return `[E] Einsteigen: ${v.def.name}`;
    return null;
  }
}
