// Build: bündelt & minifiziert den Spielcode nach dist/ (erschwert Code-Kopieren), kopiert statische Dateien.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/js', { recursive: true });
await build({
  entryPoints: ['js/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2020',
  outfile: 'dist/js/game.js', alias: { three: './vendor/three.module.js' }, legalComments: 'none',
  mangleProps: undefined, drop: ['debugger'], charset: 'utf8',
});
let html = readFileSync('index.html', 'utf8')
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  .replace('<script type="module" src="js/main.js"></script>', '<script type="module" src="js/game.js"></script>');
writeFileSync('dist/index.html', html);
for (const f of ['style.css', 'config.js', 'manifest.webmanifest']) cpSync(f, 'dist/' + f);
cpSync('icons', 'dist/icons', { recursive: true });
const sw = readFileSync('sw.js', 'utf8').replace(/const ASSETS = \[[\s\S]*?\];/, "const ASSETS = ['./', './index.html', './style.css', './config.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './js/game.js'];")
  .replace(/greece-empire-v\d+/, 'greece-empire-' + Date.now());
writeFileSync('dist/sw.js', sw);
console.log('Build fertig → dist/');

// Alternative zum [assets]-Upload: Spieldateien direkt in den Worker einbetten (wrangler.embedded.toml)
import { readdirSync, statSync } from 'fs';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const files = {};
(function walk(d) { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else { const ext = f.split('.').pop(), bin = ext === 'png'; files[p.slice(4)] = { type: TYPES[ext] ?? 'application/octet-stream', bin, body: readFileSync(p, bin ? 'base64' : 'utf8') }; } } })('dist');
mkdirSync('.build', { recursive: true });
writeFileSync('.build/assets.js', 'export default ' + JSON.stringify(files) + ';\n');
