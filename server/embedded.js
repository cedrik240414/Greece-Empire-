// Einstiegspunkt mit eingebetteten Spieldateien (ohne [assets]-Binding). Wird von build.mjs befüllt.
import worker, { GameRoom } from './worker.js';
import FILES from '../.build/assets.js';
export { GameRoom };

const cache = {};
function asset(path) {
  if (path.endsWith('/')) path += 'index.html';
  const f = FILES[path] ?? (path.includes('.') ? null : FILES['/index.html']);
  if (!f) return new Response('Nicht gefunden', { status: 404 });
  const body = f.bin ? (cache[path] ??= Uint8Array.from(atob(f.body), c => c.charCodeAt(0))) : f.body;
  const noCache = path.endsWith('.html') || path.endsWith('sw.js') || path.endsWith('config.js');
  return new Response(body, { headers: { 'content-type': f.type, 'cache-control': noCache ? 'no-cache' : 'public, max-age=3600' } });
}

export default {
  fetch(req, env, ctx) {
    return worker.fetch(req, { ...env, ASSETS: { fetch: r => asset(new URL(r.url).pathname) } }, ctx);
  },
};
