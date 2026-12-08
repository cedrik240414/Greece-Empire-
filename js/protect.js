// Schutz gegen einfaches Kopieren & DevTools (Abschreckung – clientseitiger Code ist nie 100% geschützt)
export function initProtection() {
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || new URLSearchParams(location.search).has('dev')) return;
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('selectstart', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
  document.addEventListener('dragstart', e => e.preventDefault());
  addEventListener('keydown', e => {
    const k = e.key.toUpperCase();
    if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && ['I', 'J', 'C', 'K'].includes(k)) || (e.ctrlKey && ['U', 'S'].includes(k)) || (e.metaKey && e.altKey && ['I', 'J', 'C', 'U'].includes(k))) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  const ov = document.getElementById('devtools');
  const check = () => {
    const open = (outerWidth - innerWidth > 200 || outerHeight - innerHeight > 260) && innerWidth > 800 && !/Mobile|Android|iPhone|iPad/.test(navigator.userAgent);
    if (ov) ov.style.display = open ? 'flex' : 'none';
    window.__gePaused = open;
  };
  setInterval(check, 1500);
  // Konsole leeren
  setInterval(() => { try { console.clear(); } catch (e) { } }, 5000);
}
