// Einstieg: Renderer, Login, Hauptschleife, automatische Performance-Anpassung
import * as THREE from 'three';
import { Game } from './game.js';
import { createSky } from './world.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Net, findServer } from './net.js';
import { MQ } from './models.js';
import { initAudio, sfx } from './audio.js';
import { initProtection } from './protect.js';

const $ = id => document.getElementById(id);
const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
const settings = Object.assign({ quality: isMobile ? 'medium' : 'high', autoPerf: true, sens: 1, volume: 0.6, autoChute: true }, JSON.parse(localStorage.getItem('ge_settings') || '{}'));
const params = new URLSearchParams(location.search);
if (params.get('q')) settings.quality = params.get('q');
initProtection();

// Server-Liste: gleicher Ursprung (Worker liefert Spiel + API) + Fallback aus config
const SERVERS = [...new Set([...(window.GE_CONFIG?.servers ?? []), location.origin].filter(u => /^https?:/.test(u)))];
let serverPromise = findServer(SERVERS);

function showLogin() {
  const l = $('login'); l.style.display = 'flex';
  document.querySelectorAll('[data-a=quality]').forEach(b => b.classList.toggle('on', b.dataset.q === settings.quality));
  $('loginstatus').textContent = 'Suche Server…';
  serverPromise.then(s => { $('loginstatus').textContent = s ? `Server: ${s.name}${s.locked ? ' (gesperrt)' : ''}` : 'Kein Server erreichbar – Offline-Modus verfügbar'; if (!s) document.querySelectorAll('.onlinebtn').forEach(b => b.disabled = true); });
  const tok = localStorage.getItem('ge_token');
  if (tok) $('loginname').value = localStorage.getItem('ge_user') ?? '';
}

let game, renderer, camera, scene, ui, input;
async function start(mode) {
  initAudio(); sfx.setVolume(settings.volume);
  let auth = null, server = null, cloudSave = null;
  if (mode !== 'offline') {
    server = await serverPromise;
    if (!server) { $('loginstatus').textContent = 'Kein Server erreichbar.'; return; }
    const name = $('loginname').value.trim(), pass = $('loginpass').value;
    if (!/^[A-Za-z0-9_\-äöüÄÖÜß]{3,16}$/.test(name)) { $('loginstatus').textContent = 'Name: 3–16 Zeichen (Buchstaben, Zahlen, _ -)'; return; }
    if (pass.length < 4) { $('loginstatus').textContent = 'Passwort: mind. 4 Zeichen'; return; }
    try {
      $('loginstatus').textContent = 'Verbinde…';
      const r = await Net.api(server.url, mode === 'register' ? 'register' : 'login', { name, pass });
      auth = { token: r.token, name: r.name, admin: r.admin }; cloudSave = r.save;
      localStorage.setItem('ge_token', r.token); localStorage.setItem('ge_user', r.name);
    } catch (e) { $('loginstatus').textContent = e.message; return; }
  }
  $('login').style.display = 'none'; $('loading').style.display = 'flex';
  localStorage.setItem('ge_settings', JSON.stringify(settings));
  await new Promise(r => setTimeout(r, 30));
  await boot(auth, server, cloudSave);
}

async function boot(auth, server, cloudSave) {
  const q = settings.quality; MQ.quality = q;
  renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  const basePR = Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1);
  renderer.setPixelRatio(basePR);
  renderer.shadowMap.enabled = q !== 'low';
  renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('game').appendChild(renderer.domElement);
  scene = new THREE.Scene();
  const fogFar = q === 'high' ? 2600 : q === 'medium' ? 1800 : 1100;
  const fogColor = new THREE.Color(0xcfe6f7);
  scene.fog = new THREE.Fog(fogColor, 250, fogFar);
  camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 12000);
  const hemi = new THREE.HemisphereLight(0xdcefff, 0x8a7a5a, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  const sunDir = new THREE.Vector3(0.45, 0.75, 0.3).normalize();
  sun.castShadow = q !== 'low';
  sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -110; sc.right = sc.top = 110; sc.near = 1; sc.far = 700; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4;
  scene.add(sun); scene.add(sun.target);
  const sky = createSky(scene); sky.material.uniforms.sunDir.value.copy(sunDir);
  // Umgebungs-Map für glänzenden Lack
  const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene();
  const envSky = createSky(envScene); envSky.material.uniforms.sunDir.value.copy(sunDir); envSky.scale.setScalar(0.01);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(80, 16), new THREE.MeshBasicMaterial({ color: 0x6a6a5a })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -5; envScene.add(gnd);
  scene.environment = pm.fromScene(envScene, 0.02).texture; scene.environmentIntensity = 0.8;

  input = new Input(renderer.domElement);
  const opts = { quality: q, snow: new Date().getMonth() === 11 || params.has('xmas'), forceXmas: params.has('xmas') };
  game = new Game({ scene, camera, renderer, opts, settings, input });
  game.env = { sky, sun, hemi, fogColor, fogNear: 250, fogFar, sunI: 2.6, hemiI: 1.1 };
  $('loadtext').textContent = 'Erzeuge Griechenland (Terrain, Städte, Straßen)…';
  await new Promise(r => setTimeout(r, 20));
  game.init();
  ui = new UI(game);
  game.perfScale = 1;
  if (params.has('dev')) window.__game = game;
  if (auth) new Net(game, server, auth);
  // Speicherstand: Cloud > lokal
  let save = cloudSave;
  if (!save) { try { save = JSON.parse(localStorage.getItem('ge_save_' + (auth?.name ?? 'local'))); } catch (e) { } }
  game.applySave(save);
  game.save();
  ui.refresh();
  $('loading').style.display = 'none'; $('hud').style.display = 'block';
  ui.toast('Willkommen in Greece Empire! Tab = Menü, M = Karte', 5000);
  if (!save) ui.dialog(['Jack: Athen… Hier fängt alles an.', 'Tipp: Jobs (J), Rennen (🏁) und Überfälle (⛽ / $) findest du auf der Karte (M).']);
  addEventListener('resize', onResize); onResize();
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
  addEventListener('beforeunload', () => game.save());
  game.basePR = basePR;
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(); let dt = Math.min(0.05, (now - last) / 1000); last = now;
    handleUIKeys();
    if (!game.paused) game.update(dt); else { input.consumeMouse(); }
    // Sonne & Schatten folgen dem Spieler
    const pp = game.player.pos;
    sun.position.copy(pp).addScaledVector(sunDir, 350); sun.target.position.copy(pp);
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
    input.endFrame();
    // Auto-Performance
    fpsAcc += dt; fpsN++; fpsT += dt;
    if (fpsT > 2) {
      game.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0;
      if (settings.autoPerf) {
        if (game.fps < 38 && game.perfScale > 0.5) { game.perfScale = Math.max(0.5, game.perfScale - 0.1); applyPerf(); }
        else if (game.fps > 57 && game.perfScale < 1) { game.perfScale = Math.min(1, game.perfScale + 0.05); applyPerf(); }
      }
      $('fps').textContent = `${game.fps.toFixed(0)} FPS${game.perfScale < 1 ? ' · ' + Math.round(game.perfScale * 100) + '%' : ''}${game.net ? (game.net.online ? ' · 🟢 online' : ' · 🔴 getrennt') : ' · offline'}`;
    }
  });
  function applyPerf() {
    renderer.setPixelRatio(game.basePR * game.perfScale);
    const sh = game.perfScale > 0.65 && q !== 'low';
    if (sun.castShadow !== sh) { sun.castShadow = sh; renderer.shadowMap.needsUpdate = true; scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } }); }
    scene.fog.far = fogFar * (0.6 + 0.4 * game.perfScale); game.env.fogFar = scene.fog.far;
  }
}
function onResize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

function handleUIKeys() {
  if (input.typing) return;
  if (input.pressed('menu')) { if ($('menu').style.display === 'flex') ui.closeMenu(); else { ui.closeModal(); ui.openMenu(); } }
  if (input.pressed('map')) ui.toggleMap();
  if (input.pressed('chat')) ui.openChat(false);
  if (input.pressed('cheat')) ui.openChat(true);
  if (input.pressed('escape')) { ui.closeMenu(); ui.closeModal(); if (ui.mapOpen) ui.toggleMap(); }
  if (input.pressed('aim') && input.isTouch) ui.touchAim = !ui.touchAim;
  const blocking = $('modal').style.display === 'flex' || $('menu').style.display === 'flex' || ui.mapOpen;
  input.enabled = !blocking;
  game.paused = $('menu').style.display === 'flex';
}

// Login-Buttons
document.body.addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  if (b.dataset.l === 'quality') { settings.quality = b.dataset.q; document.querySelectorAll('[data-l=quality]').forEach(x => x.classList.toggle('on', x === b)); return; }
  start(b.dataset.l);
});
$('loginpass').addEventListener('keydown', e => { if (e.key === 'Enter') start('login'); });
showLogin();
if (params.has('autostart')) start('offline');

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
