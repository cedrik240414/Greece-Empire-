// Greece Empire – Spielserver (Cloudflare Worker + Durable Object)
// Konten, Cloud-Speicherstände, Echtzeit-Mehrspieler (WebSocket), weltweiter Immobilienbesitz,
// Rennen, Kopfgeld, Gefängnis-Befreiung, Admin-Panel (Bann, Geschenke, Server-Sperre).
// Statische Spieldateien werden über das ASSETS-Binding ausgeliefert.

const JSONH = { 'content-type': 'application/json; charset=utf-8' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...JSONH, ...CORS } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname.startsWith('/api/') || url.pathname === '/ws') {
      const id = env.ROOM.idFromName('main');
      return env.ROOM.get(id).fetch(req);
    }
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response('Greece Empire Server', { headers: CORS });
  },
};

const enc = new TextEncoder();
const hexOf = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hashPass(pass, saltHex) {
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hexOf(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
}
const randHex = n => hexOf(crypto.getRandomValues(new Uint8Array(n)));
const NAME_RE = /^[A-Za-z0-9_\-äöüÄÖÜß]{3,16}$/;
const TRACKS = { athen: 'Athen Stadtrennen', thess: 'Thessaloniki Hafenrunde' };

export class GameRoom {
  constructor(state, env) {
    this.state = state; this.env = env; this.storage = state.storage;
    this.sessions = new Map(); // id -> {ws, name, lname, admin, st}
    this.races = new Map(); this.nextId = 1;
    this.ready = state.blockConcurrencyWhile(async () => {
      this.config = (await this.storage.get('config')) ?? { locked: false };
      this.owners = (await this.storage.get('owners')) ?? {};
    });
  }
  admins() { return (this.env.ADMINS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean); }
  async user(lname) { return this.storage.get('user:' + lname); }
  async auth(req, url) {
    const h = req.headers.get('authorization') ?? '';
    const tok = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
    if (!tok || tok.length > 100) return null;
    const lname = await this.storage.get('token:' + tok); if (!lname) return null;
    const u = await this.user(lname); if (!u) return null;
    return { u, lname, tok };
  }

  async fetch(req) {
    await this.ready;
    const url = new URL(req.url), path = url.pathname;
    try {
      if (path === '/ws') return this.ws(req, url);
      if (path === '/api/ping') return json({ ok: true, name: this.env.SERVER_NAME ?? 'Greece Empire Server', locked: this.config.locked, players: this.sessions.size });
      if (path === '/api/register' || path === '/api/login') return this.login(req, path.endsWith('register'));
      if (path === '/api/owners') return json({ owners: this.owners });
      const a = await this.auth(req, url);
      if (!a) return json({ error: 'Nicht angemeldet' }, 401);
      if (a.u.banned) return json({ error: 'Gebannt' }, 403);
      if (path === '/api/me') return json({ name: a.u.name, admin: a.u.admin, save: a.u.save ?? null });
      if (path === '/api/save' && req.method === 'PUT') {
        const txt = await req.text(); if (txt.length > 300000) return json({ error: 'Zu groß' }, 413);
        const save = JSON.parse(txt);
        a.u.save = save; a.u.lastSave = Date.now();
        await this.storage.put('user:' + a.lname, a.u); return json({ ok: true });
      }
      if (path === '/api/property' && req.method === 'POST') {
        const { id } = await req.json(); if (typeof id !== 'string' || id.length > 40) return json({ error: 'Ungültig' }, 400);
        if (this.owners[id] && this.owners[id] !== a.u.name) return json({ ok: false, owner: this.owners[id] });
        this.owners[id] = a.u.name; await this.storage.put('owners', this.owners);
        this.broadcast({ t: 'owners', owners: this.owners }); return json({ ok: true });
      }
      if (path === '/api/admin' && req.method === 'POST') return this.adminAction(a, await req.json());
      return json({ error: 'Unbekannt' }, 404);
    } catch (e) { return json({ error: 'Serverfehler: ' + e.message }, 500); }
  }

  async login(req, register) {
    const { name, pass } = await req.json();
    if (typeof name !== 'string' || !NAME_RE.test(name)) return json({ error: 'Ungültiger Name (3–16 Zeichen)' }, 400);
    if (typeof pass !== 'string' || pass.length < 4 || pass.length > 100) return json({ error: 'Ungültiges Passwort' }, 400);
    const lname = name.toLowerCase();
    let u = await this.user(lname);
    if (register) {
      if (u) return json({ error: 'Name bereits vergeben' }, 409);
      const salt = randHex(16);
      const first = !(await this.storage.get('anyuser'));
      u = { name, salt, hash: await hashPass(pass, salt), admin: this.admins().includes(lname) || (first && !this.admins().length), created: Date.now(), save: null };
      await this.storage.put('user:' + lname, u); await this.storage.put('anyuser', true);
    } else {
      if (!u || (await hashPass(pass, u.salt)) !== u.hash) return json({ error: 'Name oder Passwort falsch' }, 401);
    }
    if (this.admins().includes(lname) && !u.admin) { u.admin = true; await this.storage.put('user:' + lname, u); }
    if (u.banned) return json({ error: 'Dieses Konto ist gebannt.' }, 403);
    if (this.config.locked && !u.admin) return json({ error: 'Der Server ist gerade gesperrt (Wartung).' }, 423);
    const token = randHex(24);
    await this.storage.put('token:' + token, lname);
    if (u.pendingGift && u.save) { u.save.money = (u.save.money ?? 0) + u.pendingGift; u.pendingGift = 0; await this.storage.put('user:' + lname, u); }
    return json({ token, name: u.name, admin: !!u.admin, save: u.save ?? null });
  }

  async ws(req, url) {
    if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'WebSocket erwartet' }, 426);
    const a = await this.auth(req, url);
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept();
    if (!a) { server.close(4002, 'Nicht angemeldet'); return new Response(null, { status: 101, webSocket: client }); }
    if (a.u.banned) { server.close(4003, 'Du bist gebannt'); return new Response(null, { status: 101, webSocket: client }); }
    if (this.config.locked && !a.u.admin) { server.close(4001, 'Server gesperrt'); return new Response(null, { status: 101, webSocket: client }); }
    // alte Sitzung desselben Kontos schließen
    const old = this.sessionOf(a.lname); if (old) { try { old.ws.close(1000, 'Neue Anmeldung'); } catch (e) { } this.drop(old.id); }
    const id = 'p' + (this.nextId++);
    const s = { id, ws: server, name: a.u.name, lname: a.lname, admin: !!a.u.admin, st: null, bounty: 0, last: 0, msgs: 0, msgT: Date.now() };
    this.sessions.set(id, s);
    server.addEventListener('message', e => this.onMsg(s, e.data));
    const close = () => { this.drop(id); };
    server.addEventListener('close', close); server.addEventListener('error', close);
    const players = [...this.sessions.values()].filter(o => o !== s && o.st && !o.st.inv).map(o => ({ ...o.st, id: o.id, name: o.name, admin: o.admin, bounty: o.bounty }));
    this.send(s, { t: 'welcome', id, players, owners: this.owners });
    return new Response(null, { status: 101, webSocket: client });
  }
  sessionOf(lname) { for (const s of this.sessions.values()) if (s.lname === lname) return s; return null; }
  drop(id) { if (!this.sessions.delete(id)) return; this.broadcast({ t: 'leave', id }); }
  send(s, m) { if (!s) return; try { s.ws.send(JSON.stringify(m)); } catch (e) { } }
  broadcast(m, except) { const d = JSON.stringify(m); for (const s of this.sessions.values()) if (s !== except) { try { s.ws.send(d); } catch (e) { } } }

  onMsg(s, data) {
    if (typeof data !== 'string' || data.length > 8000) return;
    // einfache Flood-Begrenzung
    const now = Date.now(); if (now - s.msgT > 1000) { s.msgT = now; s.msgs = 0; } if (++s.msgs > 60) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    switch (m.t) {
      case 'state': {
        if (!Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) return;
        s.st = { t: 'state', p: m.p, yaw: +m.yaw || 0, char: String(m.char ?? 'jack').slice(0, 10), veh: m.veh && typeof m.veh.type === 'string' ? { type: m.veh.type.slice(0, 20), color: +m.veh.color || 0, q: (m.veh.q ?? []).slice(0, 4).map(Number), p: (m.veh.p ?? m.p).slice(0, 3).map(Number) } : null, speed: +m.speed || 0, aim: !!m.aim, pvp: !!m.pvp, jailed: !!m.jailed, inv: !!m.inv && s.admin, alive: m.alive !== false, zone: String(m.zone ?? 'earth').slice(0, 8), weapon: String(m.weapon ?? '').slice(0, 20) };
        const out = { ...s.st, id: s.id, name: s.name, admin: s.admin, bounty: s.bounty };
        if (out.inv) { for (const o of this.sessions.values()) if (o !== s && o.admin) this.send(o, out); this.broadcast({ t: 'leave', id: s.id }, s); return; }
        this.broadcast(out, s); break;
      }
      case 'chat': { const msg = String(m.msg ?? '').slice(0, 200).trim(); if (msg) this.broadcast({ t: 'chat', from: s.name, msg }); break; }
      case 'hit': { const o = this.sessions.get(m.id); const dmg = Math.min(500, Math.max(0, +m.dmg || 0)); if (o && o.st?.pvp && s.st?.pvp && !o.st?.jailed) this.send(o, { t: 'hit', from: s.id, dmg }); break; }
      case 'kill': { // s wurde von m.id getötet
        const killer = this.sessions.get(m.id);
        if (killer && s.bounty > 0) { this.send(killer, { t: 'bountyreward', amount: s.bounty }); this.broadcast({ t: 'chat', from: 'SERVER', msg: `${killer.name} hat das Kopfgeld auf ${s.name} kassiert!` }); s.bounty = 0; this.broadcast({ t: 'bounty', id: s.id, total: 0 }); }
        break;
      }
      case 'bounty': { const o = this.sessions.get(m.id); const amt = Math.min(1e7, Math.max(0, +m.amount || 0)); if (o && amt) { o.bounty += amt; this.broadcast({ t: 'bounty', id: o.id, total: o.bounty }); this.broadcast({ t: 'chat', from: 'SERVER', msg: `${s.name} setzt ${amt}$ Kopfgeld auf ${o.name} aus!` }); } break; }
      case 'free': { const o = this.sessions.get(m.id); if (o && o.st?.jailed) this.send(o, { t: 'freed', by: s.name }); break; }
      case 'jail': break;
      case 'jobdone': { const r = Math.min(500000, Math.max(0, +m.reward || 0)); this.broadcast({ t: 'jobbonus', x: +m.x || 0, z: +m.z || 0, reward: r, from: s.name, title: String(m.title ?? '').slice(0, 60) }, s); break; }
      case 'seat_req': { const o = this.sessions.get(m.to); if (o) this.send(o, { t: 'seat_req', from: s.id, name: s.name }); break; }
      case 'seat_ok': { const o = this.sessions.get(m.to); if (o) this.send(o, { t: 'seat_ok', from: s.id }); break; }
      case 'race_create': {
        if (!TRACKS[m.track]) return;
        const id = 'r' + (this.nextId++); const fee = Math.min(100000, Math.max(0, +m.fee || 0));
        const race = { id, track: m.track, fee, players: new Set([s.id]), done: false, started: false };
        this.races.set(id, race);
        this.broadcast({ t: 'race_invite', raceId: id, track: m.track, trackName: TRACKS[m.track], from: s.name, fee });
        setTimeout(() => this.startRace(id), 20000);
        break;
      }
      case 'race_join': { const r = this.races.get(m.raceId); if (r && !r.started) { r.players.add(s.id); this.send(s, { t: 'chat', from: 'SERVER', msg: 'Du bist dem Rennen beigetreten. Start in Kürze!' }); } break; }
      case 'race_finish': {
        const r = this.races.get(m.raceId); if (!r || r.done || !r.players.has(s.id)) return;
        r.done = true; const prize = r.fee * r.players.size;
        for (const pid of r.players) this.send(this.sessions.get(pid), { t: 'race_result', raceId: r.id, winner: s.name, prize, time: +m.time || 0 });
        this.races.delete(r.id); break;
      }
    }
  }
  startRace(id) {
    const r = this.races.get(id); if (!r) return; r.started = true;
    for (const pid of r.players) this.send(this.sessions.get(pid), { t: 'race_start', raceId: id, track: r.track, fee: r.fee });
    setTimeout(() => this.races.delete(id), 10 * 60 * 1000);
  }

  async adminAction(a, { action, target, amount }) {
    if (!a.u.admin) return json({ error: 'Keine Admin-Rechte' }, 403);
    const tl = String(target ?? '').toLowerCase();
    const needUser = ['gift', 'ban', 'unban', 'kick', 'free'].includes(action);
    let u = null;
    if (needUser) { u = await this.user(tl); if (!u) return json({ msg: 'Spieler nicht gefunden' }); }
    const s = needUser ? this.sessionOf(tl) : null;
    switch (action) {
      case 'gift': {
        const amt = Math.min(1e9, Math.max(1, Math.floor(+amount || 0)));
        if (s) this.send(s, { t: 'gift', amount: amt });
        else { u.pendingGift = (u.pendingGift ?? 0) + amt; await this.storage.put('user:' + tl, u); }
        return json({ msg: `${amt}$ an ${u.name} geschenkt` });
      }
      case 'ban': u.banned = true; await this.storage.put('user:' + tl, u); if (s) { this.send(s, { t: 'kicked', reason: 'Du wurdest gebannt' }); try { s.ws.close(4003, 'Gebannt'); } catch (e) { } this.drop(s.id); } return json({ msg: `${u.name} gebannt` });
      case 'unban': u.banned = false; await this.storage.put('user:' + tl, u); return json({ msg: `${u.name} entbannt` });
      case 'kick': if (s) { this.send(s, { t: 'kicked', reason: 'Vom Admin gekickt' }); try { s.ws.close(1000, 'Kick'); } catch (e) { } this.drop(s.id); } return json({ msg: `${u.name} gekickt` });
      case 'free': if (s) this.send(s, { t: 'freed', by: 'Admin' }); return json({ msg: `${u.name} befreit` });
      case 'lock': this.config.locked = true; await this.storage.put('config', this.config); for (const o of [...this.sessions.values()]) if (!o.admin) { this.send(o, { t: 'kicked', reason: 'Server gesperrt (Wartung)' }); try { o.ws.close(4001, 'Server gesperrt'); } catch (e) { } this.drop(o.id); } return json({ msg: 'Server gesperrt' });
      case 'unlock': this.config.locked = false; await this.storage.put('config', this.config); return json({ msg: 'Server geöffnet' });
      case 'announce': this.broadcast({ t: 'announce', msg: String(target ?? '').slice(0, 200) }); return json({ msg: 'Ankündigung gesendet' });
    }
    return json({ msg: 'Unbekannte Aktion' });
  }
}
