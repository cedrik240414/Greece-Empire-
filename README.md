# Greece Empire

Open-World-Actionspiel in ganz Griechenland (Three.js, Browser & PWA, Touch + Tastatur/Maus).

## Lokal starten
Beliebigen statischen Webserver im Projektordner starten, z. B. `npx serve .`, dann `index.html` öffnen
(„Offline spielen"). Parameter: `?q=high|medium|low`, `?xmas`, `?dev`.

## Build & Server (Cloudflare Worker)
```
npm install
npm run build      # gebündelt nach dist/
npm run dev        # lokal mit Wrangler (Spiel + API + WebSocket)
npm run deploy     # Worker „greece-empire" deployen (Dateien über [assets])
npm run deploy:embedded  # Alternative: Spieldateien direkt im Worker-Skript
```
Live: https://greece-empire.cedrikve.workers.dev
In `wrangler.toml` unter `[vars]` `ADMINS` (kommagetrennte Spielernamen) setzen – ohne Eintrag wird der erste
registrierte Spieler Admin. Fallback-Server können in `config.js` (`GE_CONFIG.servers`) eingetragen werden.

## Steuerung
WASD bewegen/fahren · Maus zielen · Linksklick schießen · E ein-/aussteigen · Shift Boost · X Drift ·
Leertaste springen/hoch · Strg runter · B Spezialwaffe · G Granate · R nachladen · Q/Mausrad Waffe ·
V Kamera · N Flugmodus · M Karte · Tab Menü · T Chat · K Cheats
