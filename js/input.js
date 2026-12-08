// Eingabe: Tastatur, Maus (Pointer Lock), Touch (virtueller Joystick + Buttons)
const KEYMAP = {
  KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'up', ShiftLeft: 'boost', ShiftRight: 'boost', ControlLeft: 'down', KeyC: 'down', KeyE: 'interact', KeyF: 'interact',
  KeyR: 'reload', KeyQ: 'nextWeapon', KeyV: 'camera', KeyM: 'map', Tab: 'menu', KeyP: 'menu', KeyT: 'chat', KeyK: 'cheat',
  KeyH: 'horn', KeyN: 'flymode', KeyG: 'grenade', KeyX: 'drift', KeyB: 'special', KeyL: 'lights', Escape: 'escape', KeyZ: 'prevWeapon',
};
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set(); this.edge = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.touch = { mx: 0, my: 0 };
    this.locked = false; this.enabled = true; this.typing = false;
    this.isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.digit = -1;
    addEventListener('keydown', e => {
      if (this.typing) return;
      const a = KEYMAP[e.code];
      if (e.code === 'Tab') e.preventDefault();
      if (e.code.startsWith('Digit')) this.digit = parseInt(e.code.slice(5));
      if (a) { if (!this.held.has(a)) this.edge.add(a); this.held.add(a); if (a === 'up') e.preventDefault(); }
    });
    addEventListener('keyup', e => { const a = KEYMAP[e.code]; if (a) this.held.delete(a); });
    addEventListener('blur', () => this.held.clear());
    canvas.addEventListener('mousedown', e => {
      if (this.isTouch && e.sourceCapabilities?.firesTouchEvents) return;
      if (!this.locked && !this.isTouch) { canvas.requestPointerLock?.(); }
      if (e.button === 0) { this.held.add('fire'); this.edge.add('fire'); }
      if (e.button === 2) { this.held.add('aim'); this.edge.add('aim'); }
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.held.delete('fire'); if (e.button === 2) this.held.delete('aim'); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.locked) { this.mdx += e.movementX; this.mdy += e.movementY; } });
    addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    if (this.isTouch) this.setupTouch();
  }
  setupTouch() {
    const root = document.getElementById('touch'); root.style.display = 'block';
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0;
    const R = 55;
    root.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) {
        const btn = t.target.closest?.('[data-act]');
        if (btn) { const a = btn.dataset.act; this.held.add(a); this.edge.add(a); btn.classList.add('on'); btn._tid = t.identifier; continue; }
        if (t.clientX < innerWidth * 0.4 && stickId === null) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          stick.style.left = (sx - 65) + 'px'; stick.style.top = (sy - 65) + 'px'; stick.style.opacity = 1;
        } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    root.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
          knob.style.transform = `translate(${dx}px,${dy}px)`; this.touch.mx = dx / R; this.touch.my = -dy / R;
        } else if (t.identifier === lookId) { this.mdx += (t.clientX - lx) * 1.6; this.mdy += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.touch.mx = this.touch.my = 0; knob.style.transform = ''; stick.style.opacity = 0.5; }
        if (t.identifier === lookId) lookId = null;
        root.querySelectorAll('[data-act]').forEach(b => { if (b._tid === t.identifier) { this.held.delete(b.dataset.act); b.classList.remove('on'); b._tid = null; } });
      }
    };
    root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
  }
  axis() {
    let x = 0, y = 0;
    if (this.held.has('left')) x -= 1; if (this.held.has('right')) x += 1;
    if (this.held.has('fwd')) y += 1; if (this.held.has('back')) y -= 1;
    x += this.touch.mx; y += this.touch.my;
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }
  down(a) { return this.enabled && this.held.has(a); }
  pressed(a) { return this.enabled && this.edge.has(a); }
  consumeMouse() { const r = { x: this.mdx, y: this.mdy }; this.mdx = this.mdy = 0; return r; }
  endFrame() { this.edge.clear(); this.wheel = 0; this.digit = -1; }
  releaseAll() { this.held.clear(); this.edge.clear(); }
}
