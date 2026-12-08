// Online-Multiplayer: Konten, Cloud-Speicher, Mitspieler, Chat, PvP, Rennen, Admin. Server = Cloudflare Worker (mit Fallback)
import * as THREE from 'three';
import { createHuman, animateHuman, CHARACTERS } from './models.js';
import { VEHICLES } from './vehicles.js';
import { fmtMoney } from './util.js';

function nameSprite(text, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 10, 256, 44); g.fillStyle = color; g.fillText(text, 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  s.scale.set(2.6, 0.65, 1); s.renderOrder = 999; return s;
}

export async function findServer(urls) {
  for (const u of urls) {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 3000);
      const r = await fetch(u.replace(/\/$/, '') + '/api/ping', { signal: ctl.signal }); clearTimeout(to);
      if (r.ok) { const j = await r.json(); if (j.ok) return { url: u.replace(/\/$/, ''), name: j.name ?? u, locked: j.locked }; }
    } catch (e) { }
  }
  return null;
}

export class Net {
  constructor(game, server, auth) {
    this.game = game; game.net = this;
    this.base = server.url; this.serverName = server.name;
    this.token = auth.token; this.user = auth.name; this.admin = !!auth.admin;
    this.remotes = new Map(); this.owners = {}; this.online = false; this.pvp = true; this.invisible = false;
    this.sendT = 0; this.saveT = 0;
    this.connect();
    this.fetchOwners();
  }
  static async api(base, path, body, token, method) {
    const r = await fetch(base + '/api/' + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({ error: 'Serverfehler' }));
    if (!r.ok) throw new Error(j.error ?? 'Fehler ' + r.status);
    return j;
  }
  api(path, body, method) { return Net.api(this.base, path, body, this.token, method); }
  connect() {
    const wsUrl = this.base.replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(this.token);
    try { this.ws = new WebSocket(wsUrl); } catch (e) { this.retry(); return; }
    this.ws.onopen = () => { this.online = true; this.game.ui.toast('Online verbunden: ' + this.serverName); this.sendState(true); };
    this.ws.onclose = (e) => { this.online = false; if (e.code === 4001 || e.code === 4003) { this.game.ui.bigText(e.code === 4003 ? 'GEBANNT' : 'SERVER GESPERRT', '#c0182a', e.reason); return; } this.retry(); };
    this.ws.onerror = () => { };
    this.ws.onmessage = e => { try { this.onMsg(JSON.parse(e.data)); } catch (err) { console.warn(err); } };
  }
  retry() { if (this.retrying) return; this.retrying = true; setTimeout(() => { this.retrying = false; this.connect(); }, 4000); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  async fetchOwners() { try { this.owners = (await this.api('owners')).owners ?? {}; } catch (e) { } }
  async buyProperty(id) { try { const r = await this.api('property', { id }); if (r.ok) this.owners[id] = this.user; return r.ok; } catch (e) { this.game.ui.toast(e.message); return false; } }
  saveCloud(data) { if (!this.token) return; this.api('save', data, 'PUT').catch(() => { }); }
  async adminAction(action, target, amount) {
    if (action === 'invisible') { this.invisible = !this.invisible; this.sendState(true); return 'Unsichtbar: ' + (this.invisible ? 'AN' : 'AUS'); }
    if (action === 'announce') { const msg = prompt('Ankündigung:'); if (!msg) return 'Abgebrochen'; target = msg; }
    try { return (await this.api('admin', { action, target, amount })).msg; } catch (e) { return e.message; }
  }
  createRace(track) { this.send({ t: 'race_create', track, fee: 5000 }); this.game.ui.toast('Online-Rennen erstellt – Mitspieler haben 20 s zum Beitreten'); }
  finishRace(id, time) { this.send({ t: 'race_finish', raceId: id, time }); }
  reportKill(id) { this.send({ t: 'kill', id }); }

  sendState(force) {
    const g = this.game, p = g.player, v = p.vehicle;
    this.send({
      t: 'state', p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], yaw: +p.yaw.toFixed(3), char: g.state.char,
      veh: v ? { type: v.type, color: v.color, q: v.mesh.quaternion.toArray().map(n => +n.toFixed(3)), p: [v.pos.x, v.pos.y, v.pos.z].map(n => +n.toFixed(2)), id: v.id } : null,
      speed: +(p.vel?.length() ?? 0).toFixed(1), aim: p.aiming, pvp: this.pvp, jailed: !!p.jailed, inv: this.invisible, alive: p.alive,
      zone: g.state.onMoon ? 'moon' : g.state.inBackrooms ? 'br' : g.state.inInterior ? 'int' : 'earth', weapon: g.state.weapon,
    });
  }
  onMsg(m) {
    const g = this.game, ui = g.ui;
    switch (m.t) {
      case 'welcome': this.myId = m.id; (m.players ?? []).forEach(s => this.updateRemote(s)); if (m.owners) this.owners = m.owners; break;
      case 'state': this.updateRemote(m); break;
      case 'leave': this.removeRemote(m.id); break;
      case 'chat': ui.chatMsg(m.from, m.msg); break;
      case 'announce': ui.bigText('📢 ' + m.msg, '#ffd700'); ui.chatMsg('SERVER', m.msg); break;
      case 'hit': if (this.pvp && g.player.alive) { g.player.damage(m.dmg, { remoteId: m.from }); } break;
      case 'gift': g.addMoney(m.amount, 'Geschenk vom Admin'); g.save(); break;
      case 'bountyreward': g.addMoney(m.amount, 'Kopfgeld'); break;
      case 'bounty': { const r = this.remotes.get(m.id); if (r) r.bounty = m.total; if (m.id === this.myId) ui.toast(`Auf dich ist ein Kopfgeld von ${fmtMoney(m.total)} ausgesetzt!`, 4000); break; }
      case 'freed': if (g.player.jailed) g.releaseFromJail(m.by); break;
      case 'kicked': ui.bigText('GETRENNT', '#c0182a', m.reason); this.ws.close(); break;
      case 'owners': this.owners = m.owners; break;
      case 'jobbonus': { const d = Math.hypot(g.player.pos.x - m.x, g.player.pos.z - m.z); if (d < 150 && m.from !== this.user) { g.addMoney(m.reward, `Gemeinsamer Job mit ${m.from}`); } break; }
      case 'race_invite': if (m.from !== this.user) { ui.toast(`${m.from} startet ein Online-Rennen (${m.trackName}) – Menü ▸ Online oder Chat /join`, 6000); this.pendingRace = m.raceId; ui.chatMsg('Rennen', `Tippe /join um ${m.from}s Rennen beizutreten (Einsatz ${fmtMoney(m.fee)})`); } break;
      case 'race_start': if (!g.player.vehicle) { ui.toast('Kein Fahrzeug – Rennen verpasst'); break; } if (g.state.money >= m.fee) g.state.money -= m.fee; g.missions.startRace(m.track, { online: true, raceId: m.raceId }); break;
      case 'race_result': ui.bigText('🏁 ' + m.winner + ' gewinnt!', '#ffd700', fmtMoney(m.prize)); if (m.winner === this.user) g.addMoney(m.prize, 'Rennsieg'); break;
      case 'seat_req': this.send({ t: 'seat_ok', to: m.from }); ui.toast(`${m.name} steigt bei dir ein`); break;
      case 'seat_ok': { g.player.passengerOf = m.from; ui.toast('Du fährst als Beifahrer mit (E: Aussteigen)'); break; }
      case 'error': ui.toast(m.msg); break;
    }
  }
  updateRemote(s) {
    if (s.id === this.myId) return;
    let r = this.remotes.get(s.id);
    if (!r) {
      r = { id: s.id, name: s.name, pos: new THREE.Vector3(...s.p), target: new THREE.Vector3(...s.p), yaw: s.yaw, char: null, t: 0, alive: true, remoteId: s.id, scale: 1, bodyR: 0.5 };
      r.damage = (n) => { if (this.pvp && r.pvp && !r.jailed) this.send({ t: 'hit', id: r.id, dmg: Math.round(n) }); };
      r.tag = nameSprite(s.name, s.admin ? '#ffd700' : '#7ff'); this.game.scene.add(r.tag);
      this.remotes.set(s.id, r);
    }
    r.name = s.name; r.target.set(...s.p); r.yaw = s.yaw; r.speed = s.speed; r.aim = s.aim; r.pvp = s.pvp; r.jailed = s.jailed; r.alive = s.alive !== false; r.zone = s.zone; r.bounty = s.bounty ?? r.bounty;
    r.hidden = s.inv;
    if (r.char !== s.char) { if (r.mesh) this.game.scene.remove(r.mesh); r.char = s.char; r.mesh = createHuman(CHARACTERS[s.char] ?? CHARACTERS.jack); this.game.scene.add(r.mesh); }
    const vk = s.veh ? s.veh.type + ':' + s.veh.color : null;
    if (r.vehKey !== vk) {
      if (r.vehMesh) this.game.scene.remove(r.vehMesh);
      r.vehMesh = null; r.vehKey = vk;
      if (s.veh && VEHICLES[s.veh.type]) { r.vehMesh = VEHICLES[s.veh.type].model(s.veh.color); this.game.scene.add(r.vehMesh); r.vehSize = r.vehMesh.userData.size ?? [2, 1.5, 4]; }
    }
    if (s.veh && r.vehMesh) { r.vehTarget = new THREE.Vector3(...s.veh.p); r.vehQ = new THREE.Quaternion(...s.veh.q); }
  }
  removeRemote(id) { const r = this.remotes.get(id); if (!r) return; for (const o of [r.mesh, r.vehMesh, r.tag]) if (o) this.game.scene.remove(o); this.remotes.delete(id); }
  remoteList() { return [...this.remotes.values()].filter(r => !r.hidden); }
  targets() {
    const out = [];
    for (const r of this.remotes.values()) {
      if (r.hidden || !r.alive || !r.pvp || !this.pvp) continue;
      if (r.vehMesh) out.push({ isVehicle: true, pos: r.vehMesh.position, mesh: r.vehMesh, size: r.vehSize, radius: Math.max(r.vehSize[0], r.vehSize[2]) / 2, alive: true, damage: r.damage });
      else out.push(r);
    }
    return out;
  }
  nearestRemoteVehicle(pos) {
    for (const r of this.remotes.values()) if (r.vehMesh && r.vehMesh.position.distanceTo(pos) < Math.max(...r.vehSize) * 0.6 + 2.5) return r;
    return null;
  }
  requestSeat(r) { this.send({ t: 'seat_req', to: r.id }); this.game.ui.toast(`Frage ${r.name} nach einem Beifahrersitz…`); }
  update(dt) {
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.1; this.sendState(); }
    const myZone = this.game.state.onMoon ? 'moon' : this.game.state.inBackrooms ? 'br' : this.game.state.inInterior ? 'int' : 'earth';
    for (const r of this.remotes.values()) {
      r.t += dt;
      const vis = !r.hidden && r.zone === myZone;
      r.pos.lerp(r.target, Math.min(1, dt * 10));
      if (r.vehMesh) { r.vehMesh.visible = vis; if (r.vehTarget) { r.vehMesh.position.lerp(r.vehTarget, Math.min(1, dt * 10)); r.vehMesh.quaternion.slerp(r.vehQ, Math.min(1, dt * 10)); } }
      if (r.mesh) {
        r.mesh.visible = vis && !r.vehMesh; r.mesh.position.copy(r.pos); r.mesh.rotation.y = r.yaw;
        animateHuman(r.mesh, { speed: r.speed, t: r.t, aim: r.aim, dead: !r.alive });
      }
      r.tag.visible = vis; r.tag.position.copy(r.vehMesh ? r.vehMesh.position : r.pos).add(new THREE.Vector3(0, r.vehMesh ? r.vehSize[1] + 1.5 : 2.4, 0));
    }
    // Beifahrer
    const p = this.game.player;
    if (p.passengerOf) {
      const r = this.remotes.get(p.passengerOf);
      if (!r || !r.vehMesh) { p.passengerOf = null; p.mesh.visible = true; }
      else { p.pos.copy(r.vehMesh.position).add(new THREE.Vector3(0, 1, 0)); p.vel.set(0, 0, 0); p.mesh.visible = false; }
    }
  }
}
