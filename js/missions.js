// Missionen: Story, Jobs, Rennen (gemeinsamer Ziel-Runner)
import * as THREE from 'three';
import { STORY, RACE_TRACKS, corner } from './data.js';
import { ll, POI, AIRPORTS, cityByName } from './geo.js';
import { Ped } from './npc.js';
import { createMarker } from './models.js';
import { rnd, pick, fmtMoney, clamp } from './util.js';
import { BLOCK } from './world.js';
import { sfx } from './audio.js';

export class Missions {
  constructor(game) { this.game = game; this.active = null; this.noCrime = false; }

  // Story-Startmarker anlegen
  refreshStoryMarker() {
    const g = this.game;
    if (this.storyMarker) { g.removeMarker(this.storyMarker); this.storyMarker = null; }
    const m = STORY[g.state.story]; if (!m || this.active) return;
    const [x, z] = corner(...m.start);
    this.storyMarker = g.addMarker({ type: 'story', x, z, color: 0xffee00, h: 12, radius: 3, icon: 'story', label: `Mission: ${m.title} (${g.ui.charName(m.char)})`, inVehicle: true, onInteract: () => this.startStory() });
  }
  startStory() {
    const g = this.game, m = STORY[g.state.story]; if (!m) return;
    if (g.state.char !== m.char) { g.ui.toast(`Diese Mission spielt ${g.ui.charName(m.char)}. Wechsle im Menü (Tab) den Charakter.`, 4000); return; }
    this.begin({ kind: 'story', def: m, title: m.title, steps: m.steps, reward: m.reward, outro: m.outro });
    g.ui.dialog(m.intro);
  }
  begin(a) {
    this.cancel(true);
    this.active = Object.assign({ i: -1, markers: [], enemies: [], t: 0 }, a);
    if (this.storyMarker) { this.game.removeMarker(this.storyMarker); this.storyMarker = null; }
    this.game.ui.missionTitle(a.title);
    this.next();
  }
  cancel(silent) {
    const a = this.active; if (!a) return;
    this.clearStep();
    a.enemies.forEach(e => { e.mission = false; });
    if (a.vehicle && !a.vehicle.destroyed && this.game.player.vehicle !== a.vehicle) a.vehicle.mission = false;
    this.active = null; this.game.ui.objective(null); this.game.ui.missionTitle(null); this.game.ui.timer(null);
    if (!silent) { this.game.ui.toast('Mission abgebrochen'); }
    this.refreshStoryMarker();
  }
  clearStep() {
    const a = this.active; if (!a) return;
    a.markers.forEach(m => this.game.removeMarker(m)); a.markers = [];
    if (a.ring) { this.game.scene.remove(a.ring); a.ring = null; }
  }
  resolvePos(s) {
    if (s.city) return corner(s.city, ...s.at);
    if (s.pos) return ll(s.pos[0], s.pos[1]);
    if (s.poi) { if (s.poi === 'carrier') { const c = this.game.vehicles.find(v => v.type === 'carrier'); if (c) return [c.pos.x, c.pos.z]; } return POI[s.poi]; }
    if (s.airport !== undefined) { const a = AIRPORTS[s.airport]; return [a.x, a.z]; }
    if (s.xz) return s.xz;
    return null;
  }
  next() {
    const a = this.active, g = this.game;
    this.clearStep();
    a.i++;
    if (a.i >= a.steps.length) return this.complete();
    const s = a.step = a.steps[a.i];
    a.t = 0;
    g.ui.objective(s.text);
    const p = this.resolvePos(s);
    if (p && (s.t === 'goto' || s.t === 'kill' || s.t === 'rob' || s.t === 'deliver' || s.t === 'pickup')) {
      a.target = new THREE.Vector3(p[0], g.world.ground(p[0], p[1]), p[1]);
      if (s.t !== 'kill') a.markers.push(g.addMarker({ type: 'mission', x: p[0], z: p[1], color: 0xffee00, radius: s.r ?? 5, h: 30, icon: 'target', label: s.text, inVehicle: true, onInteract: () => { } }));
      else a.markers.push(g.addMarker({ type: 'mission', x: p[0], z: p[1], color: null, radius: 1, icon: 'enemy', label: s.text, hidden: true }));
    } else a.target = null;
    if (s.t === 'wanted') g.addWanted(s.level, 'Mission');
    if (s.t === 'kill') a.spawned = false;
    if (s.t === 'race') this.setupRace(s);
    if (s.t === 'vehicle' && s.spawn) { const pp = g.player.pos; a.vehicle = g.spawnVehicle(s.spawn, pp.x + 6, pp.z + 6, 0); a.vehicle.mission = true; }
  }
  complete() {
    const a = this.active, g = this.game;
    this.clearStep();
    if (a.kind === 'story') { g.state.story++; g.state.stats.missions++; }
    g.ui.bigText('MISSION ERFÜLLT', '#ffd700', `+${fmtMoney(a.reward)}`);
    g.addMoney(a.reward, 'Mission');
    if (a.outro) g.ui.dialog(a.outro);
    if (a.onComplete) a.onComplete();
    g.net?.send({ t: 'jobdone', x: g.player.pos.x, z: g.player.pos.z, reward: Math.floor(a.reward * 0.5), title: a.title });
    this.active = null; g.ui.objective(null); g.ui.missionTitle(null); g.ui.timer(null);
    g.save(); this.refreshStoryMarker();
    if (a.repeat) setTimeout(() => a.repeat(), 1500);
  }
  fail(why) { this.game.ui.bigText('MISSION GESCHEITERT', '#c0182a', why); this.cancel(true); }

  onKill(ped) { }
  onWantedCleared() { }

  update(dt) {
    const a = this.active, g = this.game; if (!a) { if (!this.storyMarker && STORY[g.state.story] && !this._init) { this._init = true; this.refreshStoryMarker(); } return; }
    const s = a.step, p = g.player.pos;
    a.t += dt;
    if (a.limit) { a.limit -= dt; g.ui.timer(a.limit); if (a.limit <= 0) return this.fail('Zeit abgelaufen'); }
    if (!g.player.alive && !a.dying) { a.dying = true; setTimeout(() => { if (this.active === a) this.fail('Du bist gestorben'); }, 500); return; }
    switch (s.t) {
      case 'vehicle': {
        const v = g.player.vehicle;
        if (v && (!s.type || v.type === s.type) && (!s.cat || v.cat === s.cat)) { a.vehicle = v; this.next(); }
        break;
      }
      case 'goto': if (a.target && Math.hypot(p.x - a.target.x, p.z - a.target.z) < (s.r ?? 6) + (g.player.vehicle ? 4 : 0)) { sfx.coin(); this.next(); } break;
      case 'kill': {
        if (!a.spawned && Math.hypot(p.x - a.target.x, p.z - a.target.z) < 220) {
          a.spawned = true; a.enemies = [];
          for (let i = 0; i < s.n; i++) {
            const ang = i / s.n * Math.PI * 2, r = rnd(6, 18);
            let x = a.target.x + Math.cos(ang) * r, z = a.target.z + Math.sin(ang) * r;
            const e = new Ped(g, x, z, s.role ?? 'enemy', { color: 0x5a0d0d, health: s.role === 'fib' ? 140 : 110 });
            if (s.poi === 'acropolis') e.pos.y = g.world.ground(x, z, 200);
            e.mission = true; e.aggro = false; e.hostile = true; g.peds.push(e); a.enemies.push(e);
          }
        }
        if (a.spawned) {
          for (const e of a.enemies) if (e.alive && e.pos.distanceTo(p) < 70) e.aggro = true;
          const left = a.enemies.filter(e => e.alive).length;
          g.ui.objective(`${s.text} (${s.n - left}/${s.n})`);
          if (left === 0) this.next();
        }
        break;
      }
      case 'wanted': if (g.state.wanted >= s.level) this.next(); break;
      case 'lose': if (g.state.wanted === 0) this.next(); break;
      case 'rob': {
        if (Math.hypot(p.x - a.target.x, p.z - a.target.z) < 8) {
          a.robT = (a.robT ?? 0) + dt; g.ui.progress(a.robT / s.time, 'Tresor wird geknackt…');
          if (a.robT >= s.time) { g.ui.progress(null); g.addWanted(4, 'Banküberfall'); this.next(); }
        } else if (a.robT) { a.robT = Math.max(0, a.robT - dt); g.ui.progress(a.robT / s.time, 'Zurück in den Tresor!'); }
        break;
      }
      case 'race': this.updateRace(dt); break;
      case 'pickup': case 'deliver': {
        const v = g.player.vehicle;
        if (a.target && Math.hypot(p.x - a.target.x, p.z - a.target.z) < 8 && (!s.needVehicle || (v && v.type === s.needVehicle)) && (!v || Math.abs(v.speed) < 6)) { s.done?.(); this.next(); }
        break;
      }
      case 'hunt': if (a.enemies.length && a.enemies.every(e => !e.alive)) this.next(); else if (a.enemies[0]) g.ui.objective(`${s.text} (${Math.round(a.enemies[0].pos.distanceTo(p))} m)`); break;
    }
  }

  // ---------- Jobs ----------
  startJob(kind) {
    const g = this.game, p = g.player.pos;
    const near = g.world.nearestCity(p.x, p.z).city;
    const randStreet = (city, minD, maxD) => {
      const sts = g.world.streets.filter(s => s.city === city);
      for (let k = 0; k < 40; k++) { const s = pick(sts); const al = rnd(s.a, s.b); const x = s.axis === 0 ? s.coord + 8 : al, z = s.axis === 0 ? al : s.coord + 8; const d = Math.hypot(x - p.x, z - p.z); if (d > minD && d < maxD) return [x, z]; }
      return [city.x + 20, city.z + 20];
    };
    if (kind === 'taxi') {
      const v = g.spawnVehicle('taxi', p.x + 5, p.z + 5, 0); v.mission = true;
      const loop = () => {
        const a = randStreet(near, 80, 300), b = randStreet(Math.random() < 0.15 ? pick([cityByName('Piräus'), near]) : near, 150, 600);
        const pay = Math.floor(80 + Math.hypot(a[0] - b[0], a[1] - b[1]) * 2.2);
        this.begin({ kind: 'job', title: 'Taxi-Job', reward: pay, steps: [{ t: 'vehicle', type: 'taxi', text: 'Steig ins Taxi' }, { t: 'pickup', xz: a, needVehicle: 'taxi', text: 'Hole den Fahrgast ab' }, { t: 'deliver', xz: b, needVehicle: 'taxi', text: 'Bring den Fahrgast ans Ziel' }], repeat: loop });
      };
      loop();
    } else if (kind === 'kurier') {
      const v = g.spawnVehicle('van', p.x + 5, p.z + 5, 0); v.mission = true;
      const steps = [{ t: 'vehicle', type: 'van', text: 'Steig in den Lieferwagen' }];
      for (let i = 0; i < 3; i++) steps.push({ t: 'deliver', xz: randStreet(near, 100, 500), needVehicle: 'van', text: `Liefere Paket ${i + 1}/3 aus` });
      this.begin({ kind: 'job', title: 'Kurier-Job', reward: 4500, steps });
    } else if (kind === 'kopfgeld') {
      const pos = randStreet(near, 150, 400);
      const steps = [{ t: 'hunt', text: 'Finde und erledige die Zielperson' }];
      this.begin({ kind: 'job', title: 'Kopfgeldjagd', reward: Math.floor(rnd(8000, 20000)), steps });
      const e = new Ped(g, pos[0], pos[1], 'enemy', { weapon: 'smg', health: 300, color: 0xaa8800 }); e.mission = true; g.peds.push(e); this.active.enemies = [e];
      this.active.markers.push(g.addMarker({ type: 'mission', x: pos[0], z: pos[1], color: null, label: 'Ziel', hidden: true, icon: 'enemy' }));
      this.active.track = e;
    }
  }

  // ---------- Rennen ----------
  trackPoints(id) {
    const tr = RACE_TRACKS[id], g = this.game;
    if (tr.highway) {
      const h = g.world.highways.find(x => x.name === tr.highway);
      const out = []; for (let i = 0; i <= tr.n; i++) { const s = h.samples[Math.floor(h.samples.length * (tr.from + (tr.to - tr.from) * i / tr.n))]; out.push([s.x, s.z]); }
      return out;
    }
    return tr.pts.map(a => corner(tr.city, ...a));
  }
  startRace(id, opts = {}) {
    const g = this.game, tr = RACE_TRACKS[id];
    if (!g.player.vehicle) { g.ui.toast('Du brauchst ein Fahrzeug für das Rennen!'); return; }
    const pts = this.trackPoints(id);
    let dist = 0; for (let i = 1; i < pts.length; i++) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const par = dist / 24 + 15;
    this.begin({ kind: 'race', title: tr.name, reward: opts.online ? 0 : tr.prize, steps: [{ t: 'race', pts, par, online: opts.online, raceId: opts.raceId, text: 'Rennen' }], onComplete: () => { g.state.stats.races++; } });
    this.active.limit = opts.limit ?? (id === 'korinth' ? par * 1.6 : null);
  }
  setupRace(s) {
    const a = this.active; a.cp = 0; a.countdown = 3; a.raceT = 0;
    if (!s.pts) { s.pts = this.trackPoints(s.track); s.par = 999; a.limit = 170; if (!this.game.player.vehicle) { const p = this.game.player.pos; const v = this.game.spawnVehicle('sport', p.x + 4, p.z + 4, 0); v.mission = true; } }
    this.placeCheckpoint();
  }
  placeCheckpoint() {
    const a = this.active, g = this.game, s = a.step;
    a.markers.forEach(m => g.removeMarker(m)); a.markers = [];
    if (a.ring) g.scene.remove(a.ring);
    const [x, z] = s.pts[a.cp];
    a.markers.push(g.addMarker({ type: 'cp', x, z, color: a.cp === s.pts.length - 1 ? 0x00ff66 : 0xff66cc, radius: 9, h: 14, icon: 'target', label: 'Checkpoint', inVehicle: true, onInteract: () => { } }));
  }
  updateRace(dt) {
    const a = this.active, g = this.game, s = a.step;
    if (a.countdown > 0) {
      const before = Math.ceil(a.countdown); a.countdown -= dt; const after = Math.ceil(a.countdown);
      if (after !== before) { g.ui.bigText(after > 0 ? String(after) : 'LOS!', '#ffffff'); sfx.ui(); }
      if (g.player.vehicle) { g.player.vehicle.vel.multiplyScalar(0.5); g.player.vehicle.speed *= 0.5; }
      return;
    }
    a.raceT += dt; g.ui.timer(a.raceT, true);
    g.ui.objective(`Checkpoint ${a.cp + 1}/${s.pts.length}`);
    const [x, z] = s.pts[a.cp]; const p = g.player.pos;
    if (Math.hypot(p.x - x, p.z - z) < 13) {
      sfx.coin(); a.cp++;
      if (a.cp >= s.pts.length) {
        g.ui.timer(null);
        if (s.online) { g.net?.finishRace(s.raceId, a.raceT); a.reward = 0; }
        else if (a.reward) { if (a.raceT > s.par) { a.reward = Math.floor(a.reward * 0.3); g.ui.toast(`Zeit ${a.raceT.toFixed(1)}s – über Bestzeit (${s.par.toFixed(0)}s), Trostpreis`); } else g.ui.toast(`Bestzeit! ${a.raceT.toFixed(1)}s`); }
        this.next(); return;
      }
      this.placeCheckpoint();
    }
  }
}
