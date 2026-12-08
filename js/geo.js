// Geografie von Griechenland: Küstenlinien, Inseln, Städte, Straßen, Orte.
// Maßstab: 1 Einheit = 1 m lokal, Geografie 1:100 (1° Breite = 1110 Einheiten).
export const LON0 = 23.7, LAT0 = 38.3, KX = 874, KZ = 1110;
export function ll(lon, lat) { return [(lon - LON0) * KX, (LAT0 - lat) * KZ]; }
export const WORLD_MIN_X = -4300, WORLD_MAX_X = 4500, WORLD_MIN_Z = -4300, WORLD_MAX_Z = 4300;

// Festland inkl. Peloponnes (lon, lat)
const MAINLAND = [
  [23.65, 37.95], [23.4, 37.98], [23.0, 37.93], [23.1, 37.75], [23.3, 37.5], [23.15, 37.38], [23.0, 37.25],
  [22.85, 36.95], [23.05, 36.45], [22.75, 36.75], [22.62, 36.6], [22.5, 36.4], [22.38, 36.65], [22.3, 36.85],
  [22.12, 36.98], [21.95, 36.95], [21.88, 36.75], [21.7, 36.82], [21.65, 37.3], [21.5, 37.5], [21.3, 37.65],
  [21.1, 37.85], [21.35, 38.2], [21.75, 38.3], [22.3, 38.12], [22.88, 37.95], [22.92, 38.1], [22.4, 38.36],
  [21.8, 38.35], [21.45, 38.3], [21.2, 38.32], [21.05, 38.5], [20.95, 38.7], [20.75, 38.88], [20.72, 38.98],
  [20.5, 39.2], [20.25, 39.45], [20.0, 39.65], [20.3, 40.1], [20.7, 40.4], [20.95, 40.85], [21.5, 41.1],
  [22.3, 41.15], [22.9, 41.35], [23.7, 41.4], [24.5, 41.55], [25.3, 41.25], [26.0, 41.35], [26.3, 41.7],
  [26.6, 41.6], [26.35, 41.0], [26.05, 40.75], [25.5, 40.88], [25.0, 40.98], [24.45, 40.9], [24.0, 40.78],
  [23.75, 40.65], [23.9, 40.4], [24.38, 40.15], [24.0, 40.28], [23.75, 40.2], [23.78, 39.95], [23.55, 40.2],
  [23.35, 40.1], [23.3, 39.95], [23.15, 40.15], [22.95, 40.35], [22.98, 40.58], [22.85, 40.65], [22.65, 40.5],
  [22.6, 40.2], [22.8, 39.9], [22.95, 39.6], [23.25, 39.35], [23.15, 39.12], [22.95, 39.25], [22.85, 39.1],
  [22.6, 38.9], [23.0, 38.75], [23.3, 38.6], [23.62, 38.42], [23.85, 38.25], [24.05, 38.05], [24.05, 37.65],
  [23.85, 37.75], [23.7, 37.88],
];
const CRETE = [
  [23.55, 35.55], [23.55, 35.25], [24.0, 35.2], [24.4, 35.15], [24.75, 34.95], [25.4, 34.98], [26.0, 35.0],
  [26.3, 35.05], [26.32, 35.3], [25.9, 35.2], [25.6, 35.32], [25.2, 35.38], [24.8, 35.42], [24.3, 35.38],
  [24.1, 35.55], [23.8, 35.6],
];
const EUBOEA = [
  [22.85, 38.85], [23.1, 39.02], [23.45, 38.95], [23.8, 38.7], [24.15, 38.55], [24.6, 38.08], [24.5, 37.98],
  [24.1, 38.2], [23.65, 38.42], [23.45, 38.55], [23.1, 38.75],
];
// Inseln als Ellipsen: name, lon, lat, rx km, ry km, Rotation°
const ISLANDS = [
  ['Korfu', 19.88, 39.6, 10, 30, -35], ['Paxos', 20.2, 39.2, 3, 5, 0], ['Lefkada', 20.65, 38.72, 8, 15, 0],
  ['Kefalonia', 20.55, 38.22, 15, 22, -30], ['Ithaka', 20.7, 38.4, 4, 10, 0], ['Zakynthos', 20.82, 37.77, 10, 18, -20],
  ['Kythira', 22.98, 36.25, 8, 14, 0], ['Ägina', 23.48, 37.73, 6, 6, 0], ['Salamis', 23.47, 37.92, 6, 5, 0],
  ['Hydra', 23.47, 37.34, 9, 3, 10], ['Andros', 24.85, 37.85, 10, 20, -40], ['Tinos', 25.15, 37.6, 6, 13, -40],
  ['Syros', 24.92, 37.43, 4, 8, 0], ['Mykonos', 25.37, 37.45, 8, 6, 0], ['Naxos', 25.45, 37.05, 13, 18, 0],
  ['Paros', 25.15, 37.05, 9, 10, 0], ['Ios', 25.32, 36.72, 7, 5, 0], ['Santorini', 25.43, 36.41, 5, 11, 10],
  ['Milos', 24.42, 36.7, 12, 7, 0], ['Rhodos', 28.0, 36.2, 14, 38, -35], ['Kos', 27.15, 36.85, 20, 6, -20],
  ['Karpathos', 27.15, 35.6, 6, 22, 0], ['Samos', 26.8, 37.73, 22, 9, 0], ['Ikaria', 26.15, 37.6, 20, 6, -20],
  ['Chios', 26.0, 38.38, 13, 25, 0], ['Lesbos', 26.25, 39.2, 35, 22, 0], ['Lemnos', 25.25, 39.9, 17, 13, 0],
  ['Thasos', 24.7, 40.68, 11, 10, 0], ['Samothraki', 25.55, 40.47, 9, 6, 0], ['Skiathos', 23.47, 39.16, 5, 3, 0],
  ['Skopelos', 23.7, 39.12, 7, 4, -30], ['Skyros', 24.55, 38.88, 15, 7, -40], ['Kalymnos', 26.98, 36.98, 6, 8, 0],
  ['Amorgos', 25.9, 36.83, 12, 3, 30], ['Sifnos', 24.7, 36.97, 4, 7, 0], ['Kea', 24.33, 37.62, 5, 9, 0],
];

function ellipsePoly(lon, lat, rx, ry, rot, seed) {
  const pts = [], n = 22, r = rot * Math.PI / 180;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const k = 1 + 0.18 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 7 + seed * 2);
    const ex = Math.cos(a) * rx * k * 10, ez = Math.sin(a) * ry * k * 10; // km → Einheiten (x10)
    const x = ex * Math.cos(r) - ez * Math.sin(r), z = ex * Math.sin(r) + ez * Math.cos(r);
    const [cx, cz] = ll(lon, lat);
    pts.push([cx + x, cz + z]);
  }
  return pts;
}

export const POLYGONS = [];
POLYGONS.push({ name: 'Festland', pts: MAINLAND.map(p => ll(p[0], p[1])) });
POLYGONS.push({ name: 'Kreta', pts: CRETE.map(p => ll(p[0], p[1])) });
POLYGONS.push({ name: 'Euböa', pts: EUBOEA.map(p => ll(p[0], p[1])) });
ISLANDS.forEach((i, k) => POLYGONS.push({ name: i[0], pts: ellipsePoly(i[1], i[2], i[3], i[4], i[5], k * 1.7) }));
for (const p of POLYGONS) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, z] of p.pts) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }
  p.bbox = [a, b, c, d];
}

export function insideLand(x, z) {
  for (const p of POLYGONS) {
    const [a, b, c, d] = p.bbox;
    if (x < a || x > c || z < b || z > d) continue;
    let ins = false; const pts = p.pts;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) ins = !ins;
    }
    if (ins) return p;
  }
  return null;
}
// Abstand zur nächsten Küste (Einheiten), gedeckelt bei maxD
export function coastDist(x, z, maxD = 400) {
  let best = maxD * maxD;
  for (const p of POLYGONS) {
    const [a, b, c, d] = p.bbox;
    if (x < a - maxD || x > c + maxD || z < b - maxD || z > d + maxD) continue;
    const pts = p.pts;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], az = pts[j][1], bx = pts[i][0], bz = pts[i][1];
      const dx = bx - ax, dz = bz - az;
      let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t - x, ez = az + dz * t - z;
      const dd = ex * ex + ez * ez;
      if (dd < best) best = dd;
    }
  }
  return Math.sqrt(best);
}

// Städte: name, lon, lat, Radius, Stil
export const CITIES = [
  { name: 'Athen', lon: 23.73, lat: 37.99, r: 330, style: 'metro' },
  { name: 'Piräus', lon: 23.64, lat: 37.955, r: 110, style: 'port' },
  { name: 'Thessaloniki', lon: 22.95, lat: 40.66, r: 250, style: 'metro' },
  { name: 'Patras', lon: 21.76, lat: 38.24, r: 160, style: 'city' },
  { name: 'Larisa', lon: 22.42, lat: 39.64, r: 150, style: 'city' },
  { name: 'Volos', lon: 22.94, lat: 39.38, r: 120, style: 'city' },
  { name: 'Ioannina', lon: 20.85, lat: 39.66, r: 130, style: 'city' },
  { name: 'Kalamata', lon: 22.11, lat: 37.06, r: 110, style: 'city' },
  { name: 'Korinth', lon: 22.93, lat: 37.92, r: 80, style: 'town' },
  { name: 'Kavala', lon: 24.41, lat: 40.95, r: 110, style: 'city' },
  { name: 'Alexandroupoli', lon: 25.87, lat: 40.87, r: 100, style: 'town' },
  { name: 'Lamia', lon: 22.43, lat: 38.9, r: 90, style: 'town' },
  { name: 'Chalkida', lon: 23.6, lat: 38.47, r: 70, style: 'town' },
  { name: 'Nafplio', lon: 22.8, lat: 37.58, r: 70, style: 'island' },
  { name: 'Heraklion', lon: 25.13, lat: 35.3, r: 170, style: 'city' },
  { name: 'Chania', lon: 24.02, lat: 35.48, r: 120, style: 'island' },
  { name: 'Rhodos-Stadt', lon: 28.05, lat: 36.3, r: 100, style: 'island' },
  { name: 'Mykonos', lon: 25.36, lat: 37.45, r: 55, style: 'island' },
  { name: 'Fira', lon: 25.43, lat: 36.41, r: 45, style: 'island' },
  { name: 'Korfu-Stadt', lon: 19.9, lat: 39.62, r: 80, style: 'island' },
];
for (const c of CITIES) { [c.x, c.z] = ll(c.lon, c.lat); }
export const cityByName = n => CITIES.find(c => c.name === n);

const W = (lon, lat) => ({ lon, lat });
// Autobahnen / Landstraßen als Wegpunkt-Listen
export const ROADS_DEF = [
  ['A1', ['Athen', W(23.45, 38.2), W(23.0, 38.55), 'Lamia', W(22.55, 39.15), 'Larisa', W(22.55, 39.95), W(22.5, 40.3), 'Thessaloniki']],
  ['Egnatia', ['Ioannina', W(21.3, 40.0), W(21.85, 40.3), W(22.35, 40.5), 'Thessaloniki', W(23.4, 40.75), W(23.9, 40.92), 'Kavala', W(24.9, 41.08), W(25.4, 41.1), 'Alexandroupoli']],
  ['Volos', ['Larisa', W(22.7, 39.5), 'Volos']],
  ['Olympia', ['Athen', W(23.4, 38.02), 'Korinth', W(22.4, 38.08), W(22.05, 38.18), 'Patras']],
  ['Moreas', ['Korinth', W(22.6, 37.75), W(22.37, 37.5), W(22.2, 37.25), 'Kalamata']],
  ['Argolis', ['Korinth', W(22.8, 37.75), 'Nafplio']],
  ['Ionia', ['Patras', W(21.78, 38.32), W(21.5, 38.45), W(21.15, 38.75), W(21.0, 39.15), 'Ioannina']],
  ['Euböa', [W(23.45, 38.2), W(23.55, 38.35), 'Chalkida']],
  ['Kreta', ['Chania', W(24.47, 35.36), W(24.8, 35.38), 'Heraklion']],
];

// Berge: lon, lat, Höhe (Einheiten), Radius
export const PEAKS = [
  ['Olymp', 22.35, 40.08, 330, 140], ['Pindos', 21.2, 39.7, 210, 260], ['Pindos Süd', 21.55, 39.2, 190, 220],
  ['Parnass', 22.55, 38.53, 230, 120], ['Taygetos', 22.35, 36.95, 220, 110], ['Psiloritis', 24.77, 35.23, 230, 100],
  ['Lefka Ori', 23.98, 35.3, 210, 100], ['Rhodopen', 24.6, 41.35, 200, 200], ['Kyllini', 22.4, 37.95, 200, 90],
  ['Athos', 24.3, 40.18, 180, 40], ['Ossa', 22.68, 39.8, 170, 70], ['Pilion', 23.05, 39.42, 150, 70],
];

export const AIRPORTS = [
  { name: 'Flughafen Athen', lon: 23.95, lat: 37.94, rot: 0.15 },
  { name: 'Flughafen Thessaloniki', lon: 23.2, lat: 40.87, rot: 0.6 },
  { name: 'Flughafen Heraklion', lon: 25.18, lat: 35.33, rot: 1.45 },
];
for (const a of AIRPORTS) { [a.x, a.z] = ll(a.lon, a.lat); }

export const MARINAS = [
  { name: 'Marina Piräus', lon: 23.6, lat: 37.935 },
  { name: 'Hafen Thessaloniki', lon: 22.9, lat: 40.62 },
  { name: 'Hafen Mykonos', lon: 25.3, lat: 37.455 },
  { name: 'Hafen Heraklion', lon: 25.14, lat: 35.36 },
  { name: 'Hafen Patras', lon: 21.71, lat: 38.26 },
];
for (const m of MARINAS) { [m.x, m.z] = ll(m.lon, m.lat); }

// Besondere Orte
export const POI = {
  spawn: ll(23.75, 37.985),
  rocket: ll(23.15, 40.5),
  olympus: ll(22.35, 40.08),
  hauntedHouse: ll(20.95, 39.55),
  cemetery: ll(21.85, 38.17),
  ghostShip: ll(20.6, 37.85),
  lagoon: ll(21.42, 38.38),
  swamp: ll(22.95, 41.18),
  prison: ll(23.48, 38.07),
  backroomsDoor: ll(23.79, 38.02),
  acropolis: ll(23.726, 37.972),
  whiteTower: ll(22.948, 40.628),
  loop1: ll(23.25, 38.12),
  loop2: ll(22.62, 40.7),
  carrier: ll(24.05, 37.4),
  cruise: ll(23.55, 37.85),
};
