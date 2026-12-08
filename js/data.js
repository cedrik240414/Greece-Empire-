// Spieldaten: Immobilien, Geschäfte, Läden, Jobs, Rennen, Packs, Adventskalender, Cheats
import { ll, cityByName, POI } from './geo.js';
import { BLOCK } from './world.js';

// Position an einer Straßenecke nahe dem Stadtzentrum (Gehweg)
export function corner(cityName, bx, bz) {
  const c = cityByName(cityName);
  return [Math.round(c.x / BLOCK + bx) * BLOCK + 8.5, Math.round(c.z / BLOCK + bz) * BLOCK + 8.5];
}

export const PROPERTIES = [
  { id: 'v_glyfada', name: 'Villa Glyfada', type: 'villa', pos: ll(23.76, 37.86), price: 450000, garage: 4 },
  { id: 'v_kifisia', name: 'Villa Kifisia', type: 'villa', pos: ll(23.81, 38.08), price: 600000, garage: 4 },
  { id: 'v_chalkidiki', name: 'Strandvilla Chalkidiki', type: 'villa', pos: ll(23.45, 40.25), price: 750000, garage: 6 },
  { id: 'v_corfu', name: 'Villa Korfu', type: 'villa', pos: ll(19.95, 39.7), price: 900000, garage: 4 },
  { id: 'v_mykonos', name: 'Villa Mykonos', type: 'villa', pos: ll(25.4, 37.42), price: 1500000, garage: 4 },
  { id: 'v_crete', name: 'Finca Kreta', type: 'villa', pos: ll(24.5, 35.38), price: 550000, garage: 4 },
  { id: 'v_nafplio', name: 'Stadthaus Nafplio', type: 'villa', pos: ll(22.82, 37.6), price: 350000, garage: 2 },
  { id: 'm_vouliagmeni', name: 'Mega-Mansion Vouliagmeni', type: 'mansion', pos: ll(23.82, 37.8), price: 8500000, garage: 12 },
  { id: 'm_santorini', name: 'Klippen-Mansion Santorini', type: 'mansion', pos: ll(25.42, 36.45), price: 12000000, garage: 8 },
  { id: 'm_olymp', name: 'Berg-Chalet am Olymp', type: 'mansion', pos: ll(22.45, 40.12), price: 6000000, garage: 10 },
  { id: 'm_rhodos', name: 'Ritter-Palast Rhodos', type: 'mansion', pos: ll(28.08, 36.2), price: 15000000, garage: 12 },
  { id: 'm_athos', name: 'Halbinsel-Anwesen', type: 'mansion', pos: ll(23.9, 40.15), price: 20000000, garage: 20 },
];
export const FURNITURE = [
  { id: 'sofa', name: 'Ledersofa', price: 8000 }, { id: 'tv', name: 'Riesen-TV', price: 15000 }, { id: 'bed', name: 'King-Size-Bett', price: 12000 },
  { id: 'table', name: 'Marmortisch', price: 9000 }, { id: 'plant', name: 'Olivenbaum (Topf)', price: 2500 }, { id: 'pool', name: 'Indoor-Pool', price: 120000 },
  { id: 'bar', name: 'Hausbar', price: 30000 }, { id: 'statue', name: 'Goldene Statue', price: 250000 }, { id: 'piano', name: 'Flügel', price: 60000 },
  { id: 'aquarium', name: 'Hai-Aquarium', price: 400000 }, { id: 'safe', name: 'Tresor', price: 50000 }, { id: 'arcade', name: 'Arcade-Automat', price: 20000 },
];
export const PAINTS = [['Weiß', 0xf4f2ec], ['Ägäis-Blau', 0x2a6fb5], ['Terrakotta', 0xc0603a], ['Olivgrün', 0x6b7d3a], ['Schwarz', 0x1c1c1c], ['Gold', 0xc9a227], ['Rosé', 0xe8a5b5], ['Lavendel', 0xa58fd0]];

export const BUSINESSES = [
  { id: 'b_gyros', name: 'Gyros-Stand Monastiraki', city: 'Athen', at: [1, 2], price: 60000, income: 3000 },
  { id: 'b_taverna', name: 'Taverne Plaka', city: 'Athen', at: [-1, 1], price: 180000, income: 9000 },
  { id: 'b_restaurant', name: 'Restaurant Akropolis-Blick', city: 'Athen', at: [-2, -1], price: 450000, income: 22000 },
  { id: 'b_club', name: 'Nachtclub Gazi', city: 'Athen', at: [-3, 0], price: 1200000, income: 60000 },
  { id: 'b_carwash', name: 'Waschanlage Piräus', city: 'Piräus', at: [0, 0], price: 150000, income: 7000 },
  { id: 'b_hotel', name: 'Hotel Thessaloniki', city: 'Thessaloniki', at: [1, 1], price: 2500000, income: 120000 },
  { id: 'b_bar', name: 'Strandbar Mykonos', city: 'Mykonos', at: [0, 0], price: 800000, income: 45000 },
  { id: 'b_oil', name: 'Olivenöl-Fabrik Kalamata', city: 'Kalamata', at: [0, 1], price: 650000, income: 30000 },
  { id: 'b_shipping', name: 'Reederei Patras', city: 'Patras', at: [-1, 0], price: 5000000, income: 260000 },
  { id: 'b_casino', name: 'Casino Rhodos', city: 'Rhodos-Stadt', at: [0, 0], price: 9000000, income: 480000 },
];

export const SHOPS = [
  { type: 'armeria', name: 'Armeria', city: 'Athen', at: [2, -1] }, { type: 'armeria', name: 'Armeria', city: 'Thessaloniki', at: [0, -1] },
  { type: 'armeria', name: 'Armeria', city: 'Patras', at: [0, 0] }, { type: 'armeria', name: 'Armeria', city: 'Heraklion', at: [0, 0] },
  { type: 'armeria', name: 'Armeria', city: 'Larisa', at: [0, 0] },
  { type: 'cars', name: 'Autohaus Hellas', city: 'Athen', at: [3, 2] }, { type: 'cars', name: 'Autohaus Nord', city: 'Thessaloniki', at: [-1, 1] },
  { type: 'cars', name: 'Autohaus Kreta', city: 'Heraklion', at: [1, -1] },
  { type: 'bank', name: 'Nationalbank', city: 'Athen', at: [0, 0] }, { type: 'bank', name: 'Bank Makedonia', city: 'Thessaloniki', at: [1, 0] },
  { type: 'hospital', name: 'Krankenhaus', city: 'Athen', at: [-2, 2] }, { type: 'hospital', name: 'Krankenhaus', city: 'Thessaloniki', at: [-1, -1] },
  { type: 'garage', name: 'Öffentliche Garage', city: 'Athen', at: [1, -2] }, { type: 'garage', name: 'Öffentliche Garage', city: 'Thessaloniki', at: [2, 0] },
  { type: 'jobs', name: 'Jobcenter', city: 'Athen', at: [-1, -2] }, { type: 'jobs', name: 'Jobcenter', city: 'Thessaloniki', at: [0, 1] },
  { type: 'race', name: 'Rennstart Athen', city: 'Athen', at: [4, 0] }, { type: 'race', name: 'Rennstart Thessaloniki', city: 'Thessaloniki', at: [-2, 0] },
];
// Tankstellen entlang der Autobahnen (Index in Straßensamples)
export const GAS_STATIONS = [['A1', 0.15], ['A1', 0.55], ['A1', 0.85], ['Egnatia', 0.25], ['Egnatia', 0.75], ['Olympia', 0.5], ['Moreas', 0.6], ['Kreta', 0.5]];

export const SHOP_VEHICLES = {
  cars: ['kleinwagen', 'limousine', 'kombi', 'suv', 'pickup', 'van', 'retro', 'cabrio', 'motorrad', 'chopper', 'sport', 'super', 'tank'],
  air: ['prop', 'heli', 'jet', 'blimp', 'attackheli', 'fighter'],
  boats: ['speedboat', 'yacht', 'sub', 'flyyacht', 'cruise', 'carrier'],
};

export const RACE_TRACKS = {
  athen: { name: 'Athen Stadtrennen', city: 'Athen', pts: [[4, 0], [4, 3], [1, 4], [-2, 3], [-3, 0], [-2, -3], [1, -3], [4, 0]], prize: 15000 },
  thess: { name: 'Thessaloniki Hafenrunde', city: 'Thessaloniki', pts: [[-2, 0], [-2, -2], [1, -3], [3, -1], [2, 1], [-2, 0]], prize: 12000 },
  korinth: { name: 'Olympia Odos Jagd', highway: 'Olympia', from: 0.45, to: 0.95, n: 8, prize: 0 },
};

export const PACKS = [
  { id: 'penguin', name: 'Pinguin-Pack', price: 250000, desc: 'Pinguin-Begleiter, schwarz-weißes Rennboot, Pinguin-Statue für dein Haus', items: [['pet', 'penguin'], ['vehicle', 'speedboat', 0x111111]] },
  { id: 'scholl', name: 'Scholl SMP Pack', price: 500000, desc: 'Block-Style: Lore (Minecart), Diamantschwert, 20× TNT', items: [['vehicle', 'minecart'], ['weapon', 'diamondsword'], ['weapon', 'tnt', 20]] },
  { id: 'avocado', name: 'Avocado-Pack', price: 150000, desc: 'Avocado-Werfer, Avocado-Sportwagen, Riesen-Avocado-Statue', items: [['weapon', 'avocado', 60], ['vehicle', 'sport', 0x4f7a1c]] },
  { id: 'wizard', name: 'Zauberer-Pack', price: 750000, desc: 'Zauberstab, fliegender Besen „Sturmbesen 3000", fliegendes Retro-Auto', items: [['weapon', 'wand'], ['vehicle', 'broom'], ['vehicle', 'anglia']] },
];

export const ADVENT = [
  ['money', 50000], ['vehicle', 'kleinwagen', 0xc0182a], ['weapon', 'deagle'], ['money', 100000], ['vehicle', 'retro', 0x0f6b3a], ['weapon', 'katana'],
  ['money', 150000], ['vehicle', 'cabrio', 0xffffff], ['weapon', 'minigun'], ['money', 250000], ['vehicle', 'motorrad', 0xc0182a], ['vehicle', 'yacht'],
  ['money', 300000], ['vehicle', 'heli', 0xc0182a], ['weapon', 'laser'], ['money', 500000], ['vehicle', 'sport', 0x0f6b3a], ['vehicle', 'blimp'],
  ['money', 750000], ['vehicle', 'super', 0xc0182a], ['weapon', 'rpg'], ['money', 1000000], ['vehicle', 'flyyacht'], ['vehicle', 'sleigh'],
];

export const CHEATS = {
  GELDREGEN: 'Geld +$1.000.000', UNSTERBLICH: 'Unverwundbarkeit an/aus', WAFFEN: 'Alle Waffen', MUNITION: 'Unendlich Munition', POLIZEIWEG: 'Fahndung löschen',
  FAHNDUNG: '5 Sterne', PANZER: 'Panzer spawnen', KAMPFJET: 'Kampfjet spawnen', KAMPFHELI: 'Kampfheli spawnen', FLIEGENDEYACHT: 'Fliegende Yacht',
  SUPERSPRUNG: 'Supersprung an/aus', RENNER: 'Supertempo an/aus', MONDFAHRT: 'Zum Mond', ERDE: 'Zurück zur Erde', BACKROOMS: 'In die Backrooms',
  TORNADO: 'Tornado auslösen', SCHNEE: 'Schneefall an/aus', BESEN: 'Besen spawnen', GESUND: 'Leben & Rüstung voll', ZEITLUPE: 'Zeitlupe an/aus', SPORTWAGEN: 'Zeus Hypercar',
};

export const SECRETS = {
  yeti: { name: 'Der Yeti vom Olymp', reward: 250000 },
  backrooms: { name: 'Die 100-Mio-Truhe der Backrooms', reward: 100000000 },
  moon: { name: 'Mondlandung', reward: 500000 },
  ghostship: { name: 'Das Geisterschiff', reward: 150000 },
  haunted: { name: 'Das Spukhaus', reward: 50000 },
  atlantis: { name: 'Atlantis', reward: 300000 },
  ufo: { name: 'UFO-Absturzstelle', reward: 200000 },
  zeus: { name: 'Goldener Zeus', reward: 400000 },
  gnomes: { name: 'Alle 30 Gartenzwerge', reward: 1000000 },
  cemetery: { name: 'Mitternachtsfriedhof', reward: 66666 },
};
