// UI: HUD, Minimap, Weltkarte, Menüs, Läden, Dialoge, Chat & Cheats
import * as THREE from 'three';
import { POLYGONS, CITIES, AIRPORTS, MARINAS, POI } from './geo.js';
import { VEHICLES, COLORS } from './vehicles.js';
import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { CHARACTERS } from './models.js';
import { PROPERTIES, BUSINESSES, SHOP_VEHICLES, PACKS, ADVENT, CHEATS, FURNITURE, PAINTS, STORY, RACE_TRACKS, SECRETS } from './data.js';
import { fmtMoney, clamp } from './util.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const hex = c => '#' + c.toString(16).padStart(6, '0');

export class UI {
  constructor(game) {
    this.game = game; game.ui = this;
    this.toasts = $('toasts'); this.mm = $('minimap'); this.mmc = this.mm.getContext('2d');
    this.mapCanvas = $('mapcanvas'); this.mapView = { x: 200, z: 0, s: 0.09 };
    this.dialogQueue = []; this.waypoint = null; this.touchAim = false;
    this.bindGlobal();
    this.drawMapBase();
  }
  charName(id) { return CHARACTERS[id].name; }

  bindGlobal() {
    document.body.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      sfx.ui(); this.action(b.dataset.a, b.dataset, b);
    });
    $('menuclose').onclick = () => this.closeMenu();
    $('modalclose').onclick = () => this.closeModal();
    this.mapCanvas.addEventListener('wheel', e => { this.mapView.s *= e.deltaY < 0 ? 1.2 : 1 / 1.2; this.mapView.s = clamp(this.mapView.s, 0.04, 1.2); this.drawMap(); e.preventDefault(); }, { passive: false });
    let drag = null;
    this.mapCanvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
    addEventListener('pointerup', e => {
      if (drag && drag.moved < 6 && e.target === this.mapCanvas) {
        const r = this.mapCanvas.getBoundingClientRect(); const mx = (e.clientX - r.left) / r.width * this.mapCanvas.width, my = (e.clientY - r.top) / r.height * this.mapCanvas.height;
        const wx = this.mapView.x + (mx - this.mapCanvas.width / 2) / this.mapView.s, wz = this.mapView.z + (my - this.mapCanvas.height / 2) / this.mapView.s;
        this.waypoint = { x: wx, z: wz }; this.toast('Wegpunkt gesetzt'); this.drawMap();
      }
      drag = null;
    });
    addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; const k = this.mapCanvas.width / this.mapCanvas.getBoundingClientRect().width; this.mapView.x -= dx * k / this.mapView.s; this.mapView.z -= dy * k / this.mapView.s; this.drawMap(); });
    $('chatinput').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = e.target.value.trim(); e.target.value = ''; this.closeChat(); if (v) this.submitChat(v); }
      if (e.key === 'Escape') this.closeChat();
    });
  }

  // ---------- HUD ----------
  refresh() {
    const st = this.game.state;
    $('money').textContent = fmtMoney(st.money);
    $('stars').innerHTML = [1, 2, 3, 4, 5].map(i => `<span class="${i <= st.wanted ? 'on' : ''}">★</span>`).join('');
    $('charname').textContent = this.charName(st.char);
    this.updateWeapon();
  }
  setWantedFlash(f) { $('stars').classList.toggle('flash', f); }
  updateWeapon() {
    const st = this.game.state, w = WEAPONS[st.weapon] ?? WEAPONS.fist, inv = st.weapons[st.weapon];
    $('weapon').textContent = w.name;
    $('ammo').textContent = inv && w.mag ? (st.infiniteAmmo ? '∞' : `${inv.mag} / ${inv.reserve}`) : '';
  }
  moneyPop(n, why) {
    $('money').textContent = fmtMoney(this.game.state.money);
    const d = document.createElement('div'); d.className = 'moneypop ' + (n < 0 ? 'neg' : ''); d.textContent = (n < 0 ? '-' : '+') + fmtMoney(Math.abs(n)) + (why ? ' ' + why : '');
    $('hud-top').appendChild(d); setTimeout(() => d.remove(), 2200);
  }
  toast(t, ms = 2500) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; this.toasts.appendChild(d);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), ms); setTimeout(() => d.remove(), ms + 500);
  }
  bigText(t, color = '#fff', sub = '') {
    const b = $('bigtext'); b.innerHTML = `<div style="color:${color}">${t}</div>${sub ? `<small>${sub}</small>` : ''}`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  dialog(lines) { if (!lines?.length) return; this.dialogQueue.push(...lines); if (!this.dialogT) this.nextDialog(); }
  nextDialog() {
    const l = this.dialogQueue.shift(); const el = $('subtitle');
    if (!l) { el.style.display = 'none'; this.dialogT = 0; return; }
    const [who, ...rest] = l.split(':'); el.innerHTML = rest.length ? `<b>${who}:</b>${rest.join(':')}` : l; el.style.display = 'block';
    this.dialogT = 2 + l.length * 0.05;
  }
  objective(t) { const e = $('objective'); e.textContent = t ?? ''; e.style.display = t ? 'block' : 'none'; }
  missionTitle(t) { const e = $('missiontitle'); e.textContent = t ?? ''; e.style.display = t ? 'block' : 'none'; }
  timer(t, up) { const e = $('timer'); if (t === null || t === undefined) { e.style.display = 'none'; return; } e.style.display = 'block'; const m = Math.floor(Math.max(0, t) / 60), s = (Math.max(0, t) % 60).toFixed(up ? 1 : 0).padStart(up ? 4 : 2, '0'); e.textContent = `${m}:${s}`; }
  progress(f, label) { const e = $('progress'); if (f === null || f === undefined) { e.style.display = 'none'; return; } e.style.display = 'block'; e.querySelector('i').style.width = (clamp(f, 0, 1) * 100) + '%'; e.querySelector('span').textContent = label ?? ''; }
  prompt(t) { const e = $('prompt'); if (this._prompt === t) return; this._prompt = t; e.textContent = t ?? ''; e.style.display = t ? 'block' : 'none'; }
  setScope(on) { $('scope').style.display = on ? 'block' : 'none'; $('crosshair').style.display = on ? 'none' : ''; }
  flashDamage() { const e = $('dmgflash'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }

  update(dt) {
    const g = this.game, p = g.player, st = g.state;
    if (this.dialogT) { this.dialogT -= dt; if (this.dialogT <= 0) this.nextDialog(); }
    $('hp').style.width = clamp(p.health, 0, 100) + '%';
    $('armor').style.width = clamp(p.armor, 0, 100) + '%';
    const v = p.vehicle;
    $('speedo').style.display = v ? 'block' : 'none';
    if (v) {
      $('speed').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('vname').textContent = v.def.name + (v.isAir || v.cat === 'plane' ? ` · ${Math.round(v.pos.y)} m` : '') + (v.cat === 'plane' ? ` · Schub ${Math.round(v.throttle * 100)}%` : '');
      $('vhp').style.width = (v.health / v.maxHealth * 100) + '%';
    }
    this.locT = (this.locT ?? 0) - dt;
    if (this.locT <= 0) {
      this.locT = 1;
      let loc = st.onMoon ? 'Mond' : st.inBackrooms ? 'Level 0' : st.inInterior ? (g.secrets.curProp?.name ?? 'Innenraum') : null;
      if (!loc) { const c = g.world.cityAt(p.pos.x, p.pos.z); if (c) loc = c.name; else { const n = g.world.nearestCity(p.pos.x, p.pos.z); const land = POLYGONS.find(pl => pl.name !== 'Festland' && g.world.height(p.pos.x, p.pos.z) > 0 && this.inPoly(pl, p.pos.x, p.pos.z)); loc = land ? land.name : g.world.isWater(p.pos.x, p.pos.z) ? (p.pos.x < -800 ? 'Ionisches Meer' : 'Ägäis') : `bei ${n.city.name}`; } }
      $('location').textContent = loc;
      $('jailtimer').style.display = p.jailed ? 'block' : 'none';
      if (p.jailed) $('jailtimer').textContent = `Gefängnis: ${Math.max(0, Math.ceil((st.jailUntil - Date.now()) / 1000))} s`;
    }
    this.mmT = (this.mmT ?? 0) - dt; if (this.mmT <= 0) { this.mmT = 0.1; this.drawMinimap(); }
    if (this.mapOpen) { this.mapT = (this.mapT ?? 0) - dt; if (this.mapT <= 0) { this.mapT = 0.5; this.drawMap(); } }
  }
  inPoly(pl, x, z) { const [a, b, c, d] = pl.bbox; if (x < a || x > c || z < b || z > d) return false; let ins = false; const pts = pl.pts; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { if (((pts[i][1] > z) !== (pts[j][1] > z)) && (x < (pts[j][0] - pts[i][0]) * (z - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0])) ins = !ins; } return ins; }

  // ---------- Karten ----------
  drawMapBase() {
    // vorgerenderte Karte von Griechenland
    const c = document.createElement('canvas'); c.width = c.height = 1100; const x = c.getContext('2d');
    const S = 1100 / 8800, X0 = -4300;
    x.fillStyle = '#1d5f8a'; x.fillRect(0, 0, 1100, 1100);
    x.fillStyle = '#c8c39a'; x.strokeStyle = '#e8e2c0'; x.lineWidth = 1.2;
    for (const p of POLYGONS) { x.beginPath(); p.pts.forEach(([px, pz], i) => i ? x.lineTo((px - X0) * S, (pz - X0) * S) : x.moveTo((px - X0) * S, (pz - X0) * S)); x.closePath(); x.fill(); x.stroke(); }
    // Höhenschattierung
    const W = this.game.world, img = x.getImageData(0, 0, 1100, 1100);
    for (let j = 0; j < 1100; j += 1) for (let i = 0; i < 1100; i += 1) {
      const wx = X0 + i / S, wz = X0 + j / S; const h = W._bilinear(W.H, wx, wz);
      if (h > 2) { const k = (j * 1100 + i) * 4; const t = Math.min(1, h / 260); img.data[k] = 150 - t * 40 + (h > 200 ? 100 : 0); img.data[k + 1] = 170 - t * 60 + (h > 200 ? 80 : 0); img.data[k + 2] = 100 - t * 30 + (h > 200 ? 130 : 0); }
    }
    x.putImageData(img, 0, 0);
    x.strokeStyle = '#f2c94c'; x.lineWidth = 2;
    for (const r of W.highways) { x.beginPath(); r.samples.forEach((s, i) => i ? x.lineTo((s.x - X0) * S, (s.z - X0) * S) : x.moveTo((s.x - X0) * S, (s.z - X0) * S)); x.stroke(); }
    x.fillStyle = '#ddd';
    for (const c2 of CITIES) { x.beginPath(); x.arc((c2.x - X0) * S, (c2.z - X0) * S, Math.max(2, c2.r * S), 0, 7); x.fill(); }
    this.mapBase = c; this.mapS = S; this.mapX0 = X0;
  }
  mapIcon(type) { return { armeria: ['🔫', '#f44'], cars: ['🚗', '#4af'], air: ['✈', '#4df'], boats: ['⚓', '#26f'], bank: ['$', '#3c6'], hospital: ['✚', '#fff'], garage: ['G', '#a6f'], jobs: ['J', '#fa0'], race: ['🏁', '#f6c'], property: ['🏠', '#6f6'], business: ['💼', '#fd0'], gas: ['⛽', '#f80'], story: ['!', '#ff0'], target: ['◎', '#ff0'], rocket: ['🚀', '#6af'], prison: ['⛓', '#88f'], enemy: ['●', '#f22'] }[type]; }
  drawMap() {
    const cv = this.mapCanvas, x = cv.getContext('2d'), v = this.mapView, g = this.game;
    cv.width = cv.clientWidth * devicePixelRatio; cv.height = cv.clientHeight * devicePixelRatio;
    const W = cv.width, H = cv.height;
    const toS = (wx, wz) => [(wx - v.x) * v.s + W / 2, (wz - v.z) * v.s + H / 2];
    x.fillStyle = g.state.onMoon ? '#111' : '#1d5f8a'; x.fillRect(0, 0, W, H);
    if (g.state.onMoon) {
      x.fillStyle = '#888'; const [cx, cy] = toS(20000, 0); x.beginPath(); x.arc(cx, cy, 1500 * v.s, 0, 7); x.fill();
      x.fillStyle = '#666'; for (let i = 0; i < 20; i++) { x.beginPath(); x.arc(cx + Math.sin(i * 7) * 900 * v.s, cy + Math.cos(i * 3) * 900 * v.s, (30 + i * 5) * v.s, 0, 7); x.fill(); }
    } else {
      const [ox, oy] = toS(this.mapX0, this.mapX0); x.drawImage(this.mapBase, ox, oy, 8800 * v.s, 8800 * v.s);
      x.font = `${Math.round(12 * devicePixelRatio)}px sans-serif`; x.fillStyle = '#fff'; x.textAlign = 'center';
      for (const c of CITIES) { const [sx, sy] = toS(c.x, c.z); if (c.r > 100 || v.s > 0.15) { x.fillText(c.name, sx, sy - c.r * v.s - 4); } }
      x.font = `${Math.round(14 * devicePixelRatio)}px sans-serif`;
      for (const m of g.markers) { if (m.hidden && m.icon !== 'enemy') continue; const ic = this.mapIcon(m.icon ?? m.type); if (!ic || (m.pos.x > 15000 || m.pos.x < -15000 || m.pos.z > 15000)) continue; const [sx, sy] = toS(m.pos.x, m.pos.z); x.fillStyle = ic[1]; x.fillText(ic[0], sx, sy + 5); }
    }
    if (this.waypoint) { const [sx, sy] = toS(this.waypoint.x, this.waypoint.z); x.fillStyle = '#c0f'; x.beginPath(); x.arc(sx, sy, 7, 0, 7); x.fill(); }
    if (g.net) for (const r of g.net.remoteList()) { const [sx, sy] = toS(r.pos.x, r.pos.z); x.fillStyle = '#0ff'; x.beginPath(); x.arc(sx, sy, 5, 0, 7); x.fill(); x.fillText(r.name, sx, sy - 10); }
    const p = g.player; const [px, py] = toS(p.pos.x, p.pos.z);
    x.save(); x.translate(px, py); x.rotate(-p.camYaw + Math.PI); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.fill(); x.stroke(); x.restore();
  }
  drawMinimap() {
    const g = this.game, c = this.mmc, S = this.mm.width, p = g.player.pos, st = g.state;
    const zoom = g.player.vehicle?.isAir || g.player.vehicle?.cat === 'plane' ? 0.25 : g.player.vehicle ? 0.6 : 1.1;
    c.save(); c.clearRect(0, 0, S, S);
    c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 7); c.clip();
    c.translate(S / 2, S / 2); c.rotate(g.player.camYaw - Math.PI);
    if (st.onMoon) { c.fillStyle = '#777'; c.fillRect(-S, -S, S * 2, S * 2); }
    else if (st.inBackrooms) { c.fillStyle = '#c9b458'; c.fillRect(-S, -S, S * 2, S * 2); }
    else {
      const k = zoom / this.mapS; // map px → minimap px
      c.drawImage(this.mapBase, (this.mapX0 - p.x) * zoom, (this.mapX0 - p.z) * zoom, 8800 * zoom, 8800 * zoom);
      // Straßen der Stadt
      if (zoom > 0.5) {
        c.strokeStyle = 'rgba(60,60,60,0.9)'; c.lineWidth = 14 * zoom * 0.7;
        for (const s of g.world.streets) { const cc = s.axis === 0 ? p.x : p.z; if (Math.abs(s.coord - cc) > 160 / zoom) continue; c.beginPath(); if (s.axis === 0) { c.moveTo((s.coord - p.x) * zoom, (s.a - p.z) * zoom); c.lineTo((s.coord - p.x) * zoom, (s.b - p.z) * zoom); } else { c.moveTo((s.a - p.x) * zoom, (s.coord - p.z) * zoom); c.lineTo((s.b - p.x) * zoom, (s.coord - p.z) * zoom); } c.stroke(); }
      }
    }
    const dot = (wx, wz, col, r = 3) => { c.fillStyle = col; c.beginPath(); c.arc((wx - p.x) * zoom, (wz - p.z) * zoom, r, 0, 7); c.fill(); };
    c.font = '13px sans-serif'; c.textAlign = 'center';
    for (const m of g.markers) { const ic = this.mapIcon(m.icon ?? m.type); if (!ic || (m.hidden && m.icon !== 'enemy')) continue; const dx = (m.pos.x - p.x) * zoom, dz = (m.pos.z - p.z) * zoom; if (dx * dx + dz * dz > (S / 2) ** 2 && m.type !== 'mission' && m.type !== 'story' && m.type !== 'cp') continue; const l = Math.hypot(dx, dz), R = S / 2 - 10, f = l > R ? R / l : 1; c.save(); c.translate(dx * f, dz * f); c.rotate(-(g.player.camYaw - Math.PI)); c.fillStyle = ic[1]; c.fillText(ic[0], 0, 5); c.restore(); }
    for (const e of g.peds) if (e.alive && (e.role === 'police' || e.aggro || e.mission)) dot(e.pos.x, e.pos.z, e.role === 'police' ? '#36f' : '#f33');
    for (const pc of g.police) if (pc.v && !pc.v.destroyed) dot(pc.v.pos.x, pc.v.pos.z, Math.floor(g.time * 4) % 2 ? '#f33' : '#36f', 4);
    if (g.net) for (const r of g.net.remoteList()) dot(r.pos.x, r.pos.z, '#0ff', 4);
    if (this.waypoint) { const dx = (this.waypoint.x - p.x) * zoom, dz = (this.waypoint.z - p.z) * zoom, l = Math.hypot(dx, dz), R = S / 2 - 8, f = l > R ? R / l : 1; c.strokeStyle = '#c0f'; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(0, 0); c.lineTo(dx * f, dz * f); c.stroke(); c.setLineDash([]); dot(this.waypoint.x * 0 + p.x + dx * f / zoom, p.z + dz * f / zoom, '#c0f', 6); if (l / zoom < 15) this.waypoint = null; }
    c.restore();
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.beginPath(); c.moveTo(S / 2, S / 2 - 9); c.lineTo(S / 2 + 6, S / 2 + 7); c.lineTo(S / 2, S / 2 + 3); c.lineTo(S / 2 - 6, S / 2 + 7); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 12px sans-serif'; const nA = g.player.camYaw - Math.PI; c.fillText('N', S / 2 + Math.sin(-nA + Math.PI) * (S / 2 - 10) * -1, S / 2 - Math.cos(nA) * (S / 2 - 10) + 4);
  }
  toggleMap() {
    this.mapOpen = !this.mapOpen; $('map').style.display = this.mapOpen ? 'flex' : 'none';
    if (this.mapOpen) { const p = this.game.player.pos; this.mapView.x = p.x; this.mapView.z = p.z; if (this.game.state.onMoon) this.mapView.s = 0.25; this.drawMap(); document.exitPointerLock?.(); }
  }

  // ---------- Menü ----------
  isOpen() { return $('menu').style.display === 'flex' || $('modal').style.display === 'flex' || this.mapOpen || this.chatOpen; }
  openMenu(tab = this.lastTab ?? 'status') {
    this.lastTab = tab; document.exitPointerLock?.();
    const tabs = [['status', 'Status'], ['missions', 'Missionen'], ['garage', 'Garage'], ['owned', 'Besitz'], ['shop', 'Packs'], ['advent', '🎄 Advent'], ['online', 'Online'], ['settings', 'Einstellungen'], ['help', 'Steuerung']];
    if (this.game.net?.admin) tabs.push(['admin', 'Admin']);
    $('menutabs').innerHTML = tabs.map(([k, l]) => `<button data-a="tab" data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('');
    $('menubody').innerHTML = this['tab_' + tab]();
    $('menu').style.display = 'flex'; this.game.paused = true;
  }
  closeMenu() { $('menu').style.display = 'none'; this.game.paused = false; }
  openModal(title, html) { document.exitPointerLock?.(); $('modaltitle').textContent = title; $('modalbody').innerHTML = html; $('modal').style.display = 'flex'; this.game.input.releaseAll(); }
  closeModal() { $('modal').style.display = 'none'; this.modalCtx = null; }

  tab_status() {
    const g = this.game, st = g.state;
    const chars = Object.entries(CHARACTERS).map(([k, c]) => `<button data-a="char" data-c="${k}" class="${st.char === k ? 'on' : ''}">${c.name}</button>`).join('');
    return `<h3>Charakter</h3><div class="row">${chars}</div>
      <p>Geld: <b>${fmtMoney(st.money)}</b> · Story: <b>${st.story}/${STORY.length}</b> · Gartenzwerge: <b>${st.gnomes.length}/30</b> · Geheimnisse: <b>${st.secrets.length}/${Object.keys(SECRETS).length}</b></p>
      <p>Kills: ${st.stats.kills} · Tode: ${st.stats.deaths} · Überfälle: ${st.stats.robberies} · Rennen: ${st.stats.races} · Verdient: ${fmtMoney(st.stats.earned)}</p>
      <p>Immobilien: ${st.properties.length} · Geschäfte: ${Object.keys(st.businesses).length} · Fahrzeuge: ${st.garage.length}</p>
      <h3>Geheimnisse</h3><div class="grid">${Object.entries(SECRETS).map(([k, s]) => `<div class="card ${st.secrets.includes(k) ? 'got' : ''}">${st.secrets.includes(k) ? '✔ ' + s.name : '???'}</div>`).join('')}</div>
      <div class="row"><button data-a="cancelmission">Aktive Mission abbrechen</button><button data-a="save">Speichern</button></div>`;
  }
  tab_missions() {
    const st = this.game.state;
    const story = STORY.map((m, i) => `<div class="card ${i < st.story ? 'got' : i === st.story ? 'cur' : ''}"><b>${i + 1}. ${m.title}</b><br><small>${this.charName(m.char)} · ${fmtMoney(m.reward)}</small>${i === st.story ? `<br><button data-a="gotomission">Auf Karte markieren</button>` : ''}</div>`).join('');
    return `<h3>Story: Vom Kleinkriminellen zum Imperium</h3><div class="grid">${story}</div>
      <h3>Jobs</h3><div class="row"><button data-a="job" data-j="taxi">🚕 Taxi</button><button data-a="job" data-j="kurier">📦 Kurier</button><button data-a="job" data-j="kopfgeld">🎯 Kopfgeld</button></div>
      <p><small>Online: Mitspieler in deiner Nähe erhalten bei Abschluss einen Bonus (gemeinsame Jobs). Überfälle: Tankstellen (⛽) und Banken ($) auf der Karte.</small></p>`;
  }
  tab_garage() {
    const st = this.game.state;
    return `<h3>Deine Fahrzeuge (${st.garage.length})</h3><p><small>Fahrzeuge holst du an einer Garage, deinem Haus, im Hangar (Flughafen) oder am Liegeplatz (Hafen) ab. Dort kannst du auch dein aktuelles Fahrzeug einlagern.</small></p>
      <div class="grid">${st.garage.map((v, i) => `<div class="card"><span class="sw" style="background:${hex(v.color ?? 0xffffff)}"></span> ${VEHICLES[v.type]?.name ?? v.type}<br><button data-a="sellveh" data-i="${i}">Verkaufen (${fmtMoney((VEHICLES[v.type]?.price ?? 0) * 0.5)})</button></div>`).join('')}</div>`;
  }
  tab_owned() {
    const st = this.game.state;
    const props = PROPERTIES.map(p => `<div class="card ${st.properties.includes(p.id) ? 'got' : ''}"><b>${p.name}</b><br><small>${p.type === 'mansion' ? 'Mega-Mansion' : 'Villa'} · ${fmtMoney(p.price)} · Garage ${p.garage}</small><br>${st.properties.includes(p.id) ? '✔ Besitz' : (this.game.net?.owners?.[p.id] ? 'Gehört ' + this.game.net.owners[p.id] : '<button data-a="waypoint" data-x="' + p.x + '" data-z="' + p.z + '">Hinfahren</button>')}</div>`).join('');
    const biz = BUSINESSES.map(b => { const o = st.businesses[b.id]; return `<div class="card ${o ? 'got' : ''}"><b>${b.name}</b><br><small>${fmtMoney(b.price)} · ${fmtMoney(b.income * (o?.level ?? 1))}/h</small><br>${o ? `Stufe ${o.level}` : '<button data-a="buybiz" data-id="' + b.id + '">Kaufen</button>'}</div>`; }).join('');
    return `<h3>Immobilien</h3><div class="grid">${props}</div><h3>Geschäfte (passives Einkommen, auch offline)</h3><div class="grid">${biz}</div>`;
  }
  tab_shop() {
    const st = this.game.state;
    return `<h3>Kauf-Packs (mit Spielgeld)</h3><div class="grid">${PACKS.map(p => `<div class="card ${st.packs.includes(p.id) ? 'got' : ''}"><b>${p.name}</b><br><small>${p.desc}</small><br>${st.packs.includes(p.id) ? '✔ Gekauft' : `<button data-a="buypack" data-id="${p.id}">${fmtMoney(p.price)}</button>`}</div>`).join('')}</div>`;
  }
  tab_advent() {
    const st = this.game.state, d = new Date(); const dec = d.getMonth() === 11 || this.game.opts.forceXmas;
    return `<h3>🎄 Adventskalender ${dec ? '' : '(nur im Dezember)'}</h3><div class="advent">${ADVENT.map((r, i) => `<button data-a="advent" data-d="${i + 1}" class="${st.advent.includes(i + 1) ? 'got' : (dec && i + 1 <= d.getDate() ? 'ready' : '')}">${i + 1}${st.advent.includes(i + 1) ? `<small>${this.game.describeItem(r)}</small>` : ''}</button>`).join('')}</div>`;
  }
  tab_online() {
    const n = this.game.net;
    if (!n?.online) return `<h3>Offline</h3><p>Du spielst offline. Melde dich an, um mit anderen zu spielen (Cloud-Speicherstand, Mitspieler, Rennen, PvP).</p><button data-a="relogin">Anmelden</button>`;
    const list = n.remoteList().map(r => `<div class="card"><b>${r.name}</b> ${r.bounty ? `🎯 ${fmtMoney(r.bounty)}` : ''}<br><button data-a="bounty" data-id="${r.id}">Kopfgeld $10.000 setzen</button></div>`).join('') || '<p>Keine anderen Spieler online.</p>';
    return `<h3>Online als ${n.user} ${n.admin ? '(Admin)' : ''}</h3><p>Server: ${n.serverName} · Spieler online: ${n.remoteList().length + 1}</p>
      <div class="row"><button data-a="onlinerace" data-t="athen">Online-Rennen Athen starten</button><button data-a="onlinerace" data-t="thess">Online-Rennen Thessaloniki</button><button data-a="pvp">PvP: ${n.pvp ? 'AN' : 'AUS'}</button></div>
      <h3>Spieler</h3><div class="grid">${list}</div><p><small>T: Chat · E an einem Fahrzeug eines Mitspielers: Beifahrer</small></p><button data-a="logout">Abmelden</button>`;
  }
  tab_settings() {
    const s = this.game.settings;
    const opt = (k, vals) => vals.map(([v, l]) => `<button data-a="set" data-k="${k}" data-v="${v}" class="${String(s[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('');
    return `<h3>Grafik</h3><div class="row">${opt('quality', [['high', 'Hoch'], ['medium', 'Mittel'], ['low', 'Niedrig']])}</div><p><small>Grafikstufe wird nach Neustart vollständig angewendet.</small></p>
      <h3>Automatische Performance-Anpassung</h3><div class="row">${opt('autoPerf', [[true, 'AN'], [false, 'AUS']])}</div><p><small>Senkt Auflösung & Schatten automatisch bei Rucklern. Aktuell: ${Math.round(this.game.perfScale * 100)}% Auflösung, FPS ${this.game.fps?.toFixed(0)}</small></p>
      <h3>Maus-Empfindlichkeit</h3><div class="row">${opt('sens', [[0.5, 'Niedrig'], [1, 'Normal'], [1.6, 'Hoch']])}</div>
      <h3>Lautstärke</h3><div class="row">${opt('volume', [[0, 'Aus'], [0.3, 'Leise'], [0.6, 'Normal'], [1, 'Laut']])}</div>
      <h3>Fallschirm automatisch öffnen</h3><div class="row">${opt('autoChute', [[true, 'AN'], [false, 'AUS']])}</div>
      <h3>Schneefall</h3><div class="row"><button data-a="togglesnow">${this.game.secrets.snow ? 'AN' : 'AUS'}</button></div>`;
  }
  tab_help() {
    return `<h3>Steuerung</h3><table class="keys">
      <tr><td>W A S D</td><td>Bewegen / Fahren</td></tr><tr><td>Maus</td><td>Umsehen · Linksklick: Schießen · Rechtsklick: Zielen</td></tr>
      <tr><td>Leertaste</td><td>Springen · Im Auto: Drift/Handbremse · Flugzeug: Gas · Heli: Steigen</td></tr>
      <tr><td>Shift</td><td>Sprinten / Boost (Heli + Boost + W/S = Looping)</td></tr><tr><td>C / Strg</td><td>Sinken / Schub verringern</td></tr>
      <tr><td>E / F</td><td>Ein-/Aussteigen, Interagieren (Aussteigen in der Luft = Fallschirmsprung)</td></tr>
      <tr><td>1-9, Q, Z, Mausrad</td><td>Waffe wechseln</td></tr><tr><td>R</td><td>Nachladen</td></tr><tr><td>G</td><td>Granate werfen</td></tr><tr><td>B</td><td>Raketen (Jet/Heli)</td></tr>
      <tr><td>V</td><td>Ego-/Third-Person</td></tr><tr><td>N</td><td>Flugmodus</td></tr><tr><td>M</td><td>Karte (Klick = Wegpunkt)</td></tr><tr><td>Tab / P</td><td>Menü</td></tr>
      <tr><td>T</td><td>Chat</td></tr><tr><td>K</td><td>Cheat-Eingabe</td></tr><tr><td>H</td><td>Hupe / Sirene</td></tr></table>
      <h3>Cheat-Codes</h3><div class="grid">${Object.entries(CHEATS).map(([k, d]) => `<div class="card"><b>${k}</b><br><small>${d}</small></div>`).join('')}</div>
      <p><small>Tipps: Looping-Rampen bei Athen & Thessaloniki. Die Hydra-Rakete bei Thessaloniki fliegt zum Mond. 30 Gartenzwerge sind versteckt. Es heißt, in einer Gasse Athens gibt es eine seltsame gelbe Tür…</small></p>`;
  }
  tab_admin() {
    const n = this.game.net;
    return `<h3>Admin-Panel</h3><div class="row"><input id="adm_target" placeholder="Spielername"><input id="adm_amount" placeholder="Betrag" type="number" value="100000"></div>
      <div class="row"><button data-a="admin" data-x="gift">💰 Geld schenken</button><button data-a="admin" data-x="ban">⛔ Bannen</button><button data-a="admin" data-x="unban">Entbannen</button><button data-a="admin" data-x="kick">Kicken</button><button data-a="admin" data-x="free">Aus Gefängnis befreien</button></div>
      <div class="row"><button data-a="admin" data-x="lock">🔒 Server sperren</button><button data-a="admin" data-x="unlock">🔓 Server öffnen</button><button data-a="admin" data-x="invisible">👻 Unsichtbar: ${n.invisible ? 'AN' : 'AUS'}</button><button data-a="admin" data-x="announce">📢 Ankündigung</button></div>
      <h3>Spieler online</h3><div class="grid">${n.remoteList().map(r => `<div class="card">${r.name}</div>`).join('')}</div><div id="adm_out"></div>`;
  }

  // ---------- Läden ----------
  openArmeria() {
    const st = this.game.state;
    const rows = WEAPON_ORDER.filter(id => id !== 'fist' && !WEAPONS[id].pack).map(id => {
      const w = WEAPONS[id], own = st.weapons[id];
      return `<div class="card ${own ? 'got' : ''}"><b>${w.name}</b><br><small>${w.dmg ? 'Schaden ' + w.dmg + (w.pellets ? '×' + w.pellets : '') : w.proj ? 'Explosiv' : ''}${w.mag ? ' · Magazin ' + w.mag : ''}</small><br>${own ? (w.mag ? `<button data-a="ammo" data-id="${id}">Munition ${fmtMoney(w.ammoPrice)}</button>` : '✔') : `<button data-a="buyweapon" data-id="${id}">${fmtMoney(w.price)}</button>`}</div>`;
    }).join('');
    this.openModal('Armeria – Waffenhandel', `<div class="row"><button data-a="armor">Schutzweste ${fmtMoney(2500)}</button><button data-a="heal">Erste Hilfe ${fmtMoney(300)}</button></div><div class="grid">${rows}</div>`);
  }
  openDealer(kind, marker) {
    const st = this.game.state; this.modalCtx = { marker, kind };
    const list = SHOP_VEHICLES[kind];
    const cols = COLORS.map((c, i) => `<span class="sw pick ${i === (this.colorIdx ?? 0) ? 'on' : ''}" data-a="color" data-i="${i}" style="background:${hex(c)}"></span>`).join('');
    const owned = st.garage.map((v, i) => ({ v, i })).filter(({ v }) => list.includes(v.type) || (kind === 'cars' && ['car', 'bike', 'tank', 'flycar'].includes(VEHICLES[v.type]?.cat)) || (kind === 'air' && ['plane', 'heli'].includes(VEHICLES[v.type]?.cat)) || (kind === 'boats' && ['boat', 'sub'].includes(VEHICLES[v.type]?.cat)));
    this.openModal(kind === 'cars' ? 'Autohaus' : kind === 'air' ? 'Flugzeughändler & Hangar' : 'Bootshändler & Liegeplatz', `
      <h3>Lackfarbe</h3><div class="row">${cols}</div>
      <h3>Kaufen</h3><div class="grid">${list.map(t => `<div class="card"><b>${VEHICLES[t].name}</b><br><small>Max ${Math.round(VEHICLES[t].max * 3.6)} km/h</small><br><button data-a="buyveh" data-t="${t}">${fmtMoney(VEHICLES[t].price)}</button></div>`).join('')}</div>
      ${this.garageHtml(owned)}`);
  }
  garageHtml(owned) {
    const v = this.game.player.vehicle;
    return `<h3>${kindName(this.modalCtx?.kind)}</h3>${v && !v.npcDriven ? `<button data-a="store">Aktuelles Fahrzeug einlagern (${v.def.name})</button>` : ''}
      <div class="grid">${owned.map(({ v, i }) => `<div class="card"><span class="sw" style="background:${hex(v.color ?? 0xffffff)}"></span> ${VEHICLES[v.type]?.name}<br><button data-a="takeout" data-i="${i}">Ausparken</button></div>`).join('') || '<p>Keine passenden Fahrzeuge eingelagert.</p>'}</div>`;
  }
  openGarage(marker, kind = 'cars') {
    const st = this.game.state; this.modalCtx = { marker, kind };
    const owned = st.garage.map((v, i) => ({ v, i })).filter(({ v }) => ['car', 'bike', 'tank', 'flycar'].includes(VEHICLES[v.type]?.cat) || (VEHICLES[v.type]?.cat === 'plane' && VEHICLES[v.type].def?.broom) || v.type === 'broom');
    this.openModal('Garage', this.garageHtml(owned));
  }
  openProperty(prop, marker) {
    const g = this.game, st = g.state, own = st.properties.includes(prop.id);
    const other = g.net?.owners?.[prop.id];
    if (own) {
      this.modalCtx = { marker, kind: 'cars' };
      const owned = st.garage.map((v, i) => ({ v, i })).filter(({ v }) => ['car', 'bike', 'tank', 'flycar'].includes(VEHICLES[v.type]?.cat) || v.type === 'broom');
      this.openModal(prop.name, `<div class="row"><button data-a="enterprop" data-id="${prop.id}">🏠 Betreten</button></div>${this.garageHtml(owned)}`);
    } else if (other && other !== g.net?.user) this.openModal(prop.name, `<p>Diese Immobilie gehört <b>${other}</b>.</p>`);
    else this.openModal(prop.name, `<p>${prop.type === 'mansion' ? 'Mega-Mansion' : 'Villa'} mit Garage für ${prop.garage} Fahrzeuge, Waffenlager, eigene Räume, Möbel & Hausanstrich.</p><p>${g.net?.online ? 'Weltweiter Besitz: Jede Immobilie kann online nur einem Spieler gehören!' : ''}</p><button data-a="buyprop" data-id="${prop.id}">Kaufen für ${fmtMoney(prop.price)}</button>`);
  }
  openBusiness(b) {
    const st = this.game.state, o = st.businesses[b.id];
    if (!o) return this.openModal(b.name, `<p>Einkommen: ${fmtMoney(b.income)}/Stunde (auch offline, max. 72 h).</p><button data-a="buybiz" data-id="${b.id}">Kaufen für ${fmtMoney(b.price)}</button>`);
    const up = Math.floor(b.price * 0.6 * o.level);
    this.openModal(b.name, `<p>Stufe ${o.level} · ${fmtMoney(b.income * o.level)}/h</p>${o.level < 5 ? `<button data-a="upbiz" data-id="${b.id}">Ausbauen (${fmtMoney(up)})</button>` : '<p>Maximal ausgebaut.</p>'}`);
  }
  openJobs() { this.openModal('Jobcenter', `<div class="grid"><div class="card"><b>🚕 Taxi</b><br><small>Fahrgäste durch die Stadt fahren</small><br><button data-a="job" data-j="taxi">Starten</button></div><div class="card"><b>📦 Kurier</b><br><small>3 Pakete ausliefern: $4.500</small><br><button data-a="job" data-j="kurier">Starten</button></div><div class="card"><b>🎯 Kopfgeld</b><br><small>Gesuchte Zielperson erledigen</small><br><button data-a="job" data-j="kopfgeld">Starten</button></div></div>`); }
  openRaces() {
    const n = this.game.net;
    this.openModal('Rennen', `<div class="grid">${Object.entries(RACE_TRACKS).filter(([k]) => k !== 'korinth').map(([k, t]) => `<div class="card"><b>${t.name}</b><br><small>Preisgeld ${fmtMoney(t.prize)}</small><br><button data-a="race" data-t="${k}">Solo</button>${n?.online ? `<button data-a="onlinerace" data-t="${k}">Mehrspieler (Einsatz $5.000)</button>` : ''}</div>`).join('')}</div>`);
  }
  openLocker() {
    const st = this.game.state;
    const inv = Object.keys(st.weapons).map(id => `<div class="card">${WEAPONS[id].name}<br><button data-a="lock_in" data-id="${id}">Einlagern</button></div>`).join('') || '<p>Keine Waffen dabei.</p>';
    const lk = Object.keys(st.locker).map(id => `<div class="card">${WEAPONS[id].name}<br><button data-a="lock_out" data-id="${id}">Nehmen</button></div>`).join('') || '<p>Leer.</p>';
    this.openModal('Waffenlager', `<p><small>Eingelagerte Waffen sind sicher, wenn du verhaftet wirst.</small></p><h3>Dabei</h3><div class="grid">${inv}</div><h3>Im Lager</h3><div class="grid">${lk}</div>`);
  }
  openDecorate(prop) {
    const st = this.game.state, d = st.propData[prop.id];
    this.modalCtx = { prop };
    this.openModal('Einrichten', `<h3>Hausanstrich</h3><div class="row">${PAINTS.map(([n, c]) => `<button data-a="paint" data-c="${c}"><span class="sw" style="background:${hex(c)}"></span> ${n}</button>`).join('')}</div>
      <h3>Möbel (${d.furniture.length}/12)</h3><div class="grid">${FURNITURE.map(f => `<div class="card"><b>${f.name}</b><br><button data-a="furn" data-id="${f.id}">${fmtMoney(f.price)}</button></div>`).join('')}</div><button data-a="clearfurn">Alle Möbel entfernen</button>`);
  }
  openPrison() {
    const n = this.game.net;
    const jailed = n.remoteList().filter(r => r.jailed);
    this.openModal('Gefängnis', jailed.length ? `<div class="grid">${jailed.map(r => `<div class="card">${r.name}<br><button data-a="freeplayer" data-id="${r.id}">Befreien</button></div>`).join('')}</div>` : '<p>Kein Mitspieler sitzt gerade ein.</p>');
  }

  // ---------- Aktionen ----------
  action(a, d, el) {
    const g = this.game, st = g.state;
    switch (a) {
      case 'tab': this.openMenu(d.t); break;
      case 'char': if (g.player.vehicle) g.player.exit(); st.char = d.c; const pos = g.player.pos.clone(); g.player.setCharacter(d.c); g.player.pos.copy(pos); g.player.equip(st.weapon); this.refresh(); this.openMenu('status'); this.toast(`Du spielst jetzt ${this.charName(d.c)}`); g.net?.sendState(true); break;
      case 'cancelmission': g.missions.cancel(); this.closeMenu(); break;
      case 'save': g.save(); this.toast('Gespeichert'); break;
      case 'gotomission': { const m = g.missions.storyMarker; if (m) this.waypoint = { x: m.pos.x, z: m.pos.z }; this.toast('Wegpunkt gesetzt'); break; }
      case 'job': this.closeMenu(); this.closeModal(); g.missions.startJob(d.j); break;
      case 'race': this.closeModal(); g.missions.startRace(d.t); break;
      case 'onlinerace': this.closeModal(); this.closeMenu(); if (!g.player.vehicle) { this.toast('Steig zuerst in ein Fahrzeug!'); break; } g.net?.createRace(d.t); break;
      case 'waypoint': this.waypoint = { x: +d.x, z: +d.z }; this.toast('Wegpunkt gesetzt'); break;
      case 'buyweapon': { const w = WEAPONS[d.id]; if (g.spend(w.price)) { st.weapons[d.id] = { mag: w.mag ?? 1, reserve: (w.mag ?? 1) * 3 }; g.player.equip(d.id); this.openArmeria(); } break; }
      case 'ammo': { const w = WEAPONS[d.id]; if (g.spend(w.ammoPrice)) { st.weapons[d.id].reserve += w.mag * (w.cat === 'throw' ? 5 : 2); this.updateWeapon(); this.openArmeria(); } break; }
      case 'armor': if (g.spend(2500)) { g.player.armor = 100; } break;
      case 'heal': if (g.spend(300)) { g.player.health = 100; } break;
      case 'color': this.colorIdx = +d.i; el.parentElement.querySelectorAll('.sw').forEach(s => s.classList.remove('on')); el.classList.add('on'); break;
      case 'buyveh': { const def = VEHICLES[d.t]; if (g.spend(def.price)) { const e = { type: d.t, color: COLORS[this.colorIdx ?? 0] }; st.garage.push(e); this.toast(`${def.name} gekauft!`); this.spawnFromGarage(st.garage.length - 1); this.closeModal(); } break; }
      case 'takeout': this.spawnFromGarage(+d.i); this.closeModal(); break;
      case 'store': { const v = g.player.vehicle; if (!v) break; const cap = 10 + st.properties.reduce((s, id) => s + (PROPERTIES.find(p => p.id === id)?.garage ?? 0), 0); if (st.garage.length >= cap) { this.toast(`Garage voll (${cap})! Kaufe Immobilien für mehr Platz.`); break; } g.player.exit(); st.garage.push({ type: v.type, color: v.color }); v.remove(); g.vehicles = g.vehicles.filter(x => x !== v); this.toast('Fahrzeug eingelagert'); g.save(); this.closeModal(); break; }
      case 'sellveh': { const v = st.garage[+d.i]; st.garage.splice(+d.i, 1); g.addMoney(Math.floor((VEHICLES[v.type]?.price ?? 0) * 0.5), 'Verkauf'); this.openMenu('garage'); break; }
      case 'buyprop': { const p = PROPERTIES.find(x => x.id === d.id); const finish = () => { st.properties.push(p.id); st.propData[p.id] = { paint: 0xf4f2ec, furniture: [] }; this.bigText('IMMOBILIE GEKAUFT', '#6f6', p.name); g.save(); this.closeModal(); };
        if (st.money < p.price) { this.toast('Nicht genug Geld!'); break; }
        if (g.net?.online) g.net.buyProperty(p.id).then(ok => { if (ok) { st.money -= p.price; finish(); } else this.toast('Diese Immobilie gehört bereits jemandem!'); });
        else if (g.spend(p.price)) finish(); break; }
      case 'enterprop': this.closeModal(); g.secrets.enterProperty(PROPERTIES.find(p => p.id === d.id)); break;
      case 'buybiz': { const b = BUSINESSES.find(x => x.id === d.id); if (g.spend(b.price)) { st.businesses[b.id] = { level: 1, last: Date.now() }; this.bigText('GESCHÄFT GEKAUFT', '#fd0', b.name); this.closeModal(); if ($('menu').style.display === 'flex') this.openMenu('owned'); } break; }
      case 'upbiz': { const b = BUSINESSES.find(x => x.id === d.id), o = st.businesses[b.id]; g.applyOfflineIncome(); if (g.spend(Math.floor(b.price * 0.6 * o.level))) { o.level++; this.openBusiness(b); } break; }
      case 'buypack': { const p = PACKS.find(x => x.id === d.id); if (g.spend(p.price)) { st.packs.push(p.id); p.items.forEach(i => g.grantItem(i)); this.bigText('PACK GEKAUFT', '#b06bff', p.name); this.openMenu('shop'); g.save(); } break; }
      case 'advent': g.secrets.claimAdvent(+d.d); this.openMenu('advent'); break;
      case 'lock_in': st.locker[d.id] = st.weapons[d.id]; delete st.weapons[d.id]; if (st.weapon === d.id) g.player.equip('fist'); this.openLocker(); g.save(); break;
      case 'lock_out': st.weapons[d.id] = st.locker[d.id]; delete st.locker[d.id]; this.openLocker(); g.save(); break;
      case 'paint': { const p = this.modalCtx.prop; if (g.spend(5000)) { st.propData[p.id].paint = +d.c; g.secrets.enterProperty(p); this.openDecorate(p); } break; }
      case 'furn': { const p = this.modalCtx.prop, f = FURNITURE.find(x => x.id === d.id); if (st.propData[p.id].furniture.length >= 12) { this.toast('Kein Platz mehr'); break; } if (g.spend(f.price)) { st.propData[p.id].furniture.push(f.id); g.secrets.enterProperty(p); this.openDecorate(p); } break; }
      case 'clearfurn': { const p = this.modalCtx.prop; st.propData[p.id].furniture = []; g.secrets.enterProperty(p); this.openDecorate(p); break; }
      case 'set': { let v = d.v; if (v === 'true') v = true; else if (v === 'false') v = false; else if (!isNaN(+v)) v = +v; g.settings[d.k] = v; localStorage.setItem('ge_settings', JSON.stringify(g.settings)); if (d.k === 'volume') sfx.setVolume(v); if (d.k === 'quality') this.toast('Wird beim nächsten Start angewendet (Seite neu laden).'); this.openMenu('settings'); break; }
      case 'togglesnow': g.secrets.snow = !g.secrets.snow; this.openMenu('settings'); break;
      case 'relogin': location.reload(); break;
      case 'logout': localStorage.removeItem('ge_token'); location.reload(); break;
      case 'pvp': g.net.pvp = !g.net.pvp; g.net.sendState(true); this.openMenu('online'); break;
      case 'bounty': if (g.spend(10000)) g.net.send({ t: 'bounty', id: d.id, amount: 10000 }); break;
      case 'freeplayer': g.net.send({ t: 'free', id: d.id }); this.closeModal(); this.toast('Befreiung gesendet!'); break;
      case 'admin': g.net.adminAction(d.x, $('adm_target')?.value, +$('adm_amount')?.value).then(r => { const o = $('adm_out'); if (o) o.textContent = r; this.toast(r); if (d.x === 'invisible') this.openMenu('admin'); }); break;
      case 'login': case 'register': case 'offline': this.onLogin?.(a); break;
      case 'quality': document.querySelectorAll('[data-a=quality]').forEach(b => b.classList.toggle('on', b === el)); g.settings.quality = d.q; localStorage.setItem('ge_settings', JSON.stringify(g.settings)); break;
    }
  }
  spawnFromGarage(i) {
    const g = this.game, st = g.state, e = st.garage[i]; if (!e) return;
    const def = VEHICLES[e.type]; const m = this.modalCtx?.marker;
    let x = g.player.pos.x + 6, z = g.player.pos.z + 6;
    if (['boat', 'sub'].includes(def.cat)) { const sp = m?.spawn ?? g.world.findSea(g.player.pos.x, g.player.pos.z); x = sp.x; z = sp.z; }
    else if (['plane'].includes(def.cat) && !def.broom) { const a = AIRPORTS.reduce((b, a) => Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) < Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z) ? a : b); x = a.spawn.x; z = a.spawn.z; }
    else if (def.cat === 'heli' && def.deck) { const sp = g.world.findSea(g.player.pos.x, g.player.pos.z); x = sp.x; z = sp.z; }
    else if (m) { const s = g.nearestStreetPoint(m.pos.x, m.pos.z); if (s && Math.hypot(s[0] - m.pos.x, s[1] - m.pos.z) < 40) { x = s[0] + 3; z = s[1] + 3; } else { x = m.pos.x + 6; z = m.pos.z + 6; } }
    st.garage.splice(i, 1);
    if (g.player.vehicle) g.player.exit();
    const v = g.spawnOwned(e, x, z, 0);
    v.owned = true; v.storeEntry = e;
    if (def.cat === 'heli' && def.deck) v.pos.y = 2;
    g.player.teleport(v.pos.x, undefined, v.pos.z); g.player.enter(v);
    this.toast(`${def.name} ausgeparkt`); g.save();
  }

  // ---------- Chat & Cheats ----------
  openChat(cheat) {
    this.chatOpen = true; this.cheatMode = cheat; const i = $('chatinput'); $('chatbox').style.display = 'block';
    i.placeholder = cheat ? 'Cheat-Code eingeben…' : 'Nachricht (Enter senden)'; this.game.input.typing = true; this.game.input.releaseAll(); document.exitPointerLock?.(); setTimeout(() => i.focus(), 10);
  }
  closeChat() { this.chatOpen = false; this.game.input.typing = false; $('chatinput').blur(); if (!this.chatLog?.length) $('chatbox').style.display = 'none'; else $('chatinput').style.display = 'block'; }
  submitChat(v) { if (v === '/join') { if (this.game.net?.pendingRace) this.game.net.send({ t: 'race_join', raceId: this.game.net.pendingRace }); return; } if (this.cheatMode || v.startsWith('/')) this.game.cheat(v.replace(/^\//, '')); else if (this.game.net?.online) this.game.net.send({ t: 'chat', msg: v.slice(0, 200) }); else this.chatMsg('Du', v); }
  chatMsg(who, msg) {
    this.chatLog = this.chatLog ?? []; this.chatLog.push(`<b>${escapeHtml(who)}:</b> ${escapeHtml(msg)}`); if (this.chatLog.length > 8) this.chatLog.shift();
    $('chatlog').innerHTML = this.chatLog.join('<br>'); $('chatbox').style.display = 'block';
    clearTimeout(this.chatHide); this.chatHide = setTimeout(() => { if (!this.chatOpen) $('chatbox').style.display = 'none'; }, 10000);
  }
}
function kindName(k) { return k === 'air' ? 'Hangar' : k === 'boats' ? 'Liegeplatz' : 'Garage'; }
export function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
