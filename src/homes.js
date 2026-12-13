// Lone modern houses out in the jungle: the Building Generator's Modern style under a gable roof, drowned in ivy like the towers.
// homeAt(seed, i, j) answers "is there a house in jungle square (i, j), and what is it?" from the square's own dice, so it is
// the same every time and in every direction. wilds.js asks as it builds each square; the answer is a lot the Towers class can
// shell, grow ivy over and open up exactly like a city tower. Add new kinds of outlying building here.
import { defaultConfig, randomizeConfig, sanitizeConfig } from '../vendor/building-generator/src/core/index.js';
import { makeRng, hashString } from '../vendor/building-generator/src/core/rng.js';
import { NORTH, cleared, ROAD_HALF, beyond, roadDist, swampAt } from './forestmap.js';

export const HOME_SQUARE = 50;   // the jungle square size in wilds.js
export const HOME_CHANCE = 0.1;  // of the squares; about three times that within 70 m of the old road

const WALLS = ['#9a9c8e', '#b3ab98', '#8d928f', '#a69a86', '#7f8a82', '#bdb7a6', '#a9795a', '#8b8f96', '#c2b9a0'];
const ROOFS = ['#3b4044', '#4a4f52', '#55585c', '#5a463c', '#3f4a44'];

export function homeAt(seed, i, j) {
  const rng = makeRng(seed, `home:${i}:${j}`);
  const roll = rng();
  // the centre stays 13 m inside its square, so a house never reaches into the next one
  const x = i * HOME_SQUARE + rng.range(13, HOME_SQUARE - 13), z = j * HOME_SQUARE + rng.range(13, HOME_SQUARE - 13);
  if (roll > HOME_CHANCE * (roadDist(x, z) < 70 ? 2.8 : 1)) return null;

  const shape = rng() < 0.3 ? 'L' : 'rect';
  const w = rng.range(10, 15), d = rng.range(8.5, 12);
  const reach = Math.hypot(w, d) / 2 + 1;
  if (z - reach < NORTH || cleared(x, z, reach)) return null;    // not on the hills, nor under a watchtower
  if (beyond(x, z) < 26 + reach) return null;                    // well clear of the city's lamps and edge
  if (roadDist(x, z) < ROAD_HALF + 5 + reach) return null;       // and off the road, with a verge between
  for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (swampAt(x + a * w / 2, z + b * d / 2) > 0.12) return null; // dry ground only

  const seedNum = hashString(`${seed}:home:${i}:${j}`) % 1000000000;
  const base = defaultConfig();
  base.style.preset = 'modern';
  const cfg = randomizeConfig(base, { style: true, interior: true, complexity: true }, seedNum);
  const floors = rng() < 0.35 ? 1 : rng() < 0.8 ? 2 : 3;
  cfg.floors.count = floors;
  cfg.floors.basement = false;
  cfg.floors.height = rng.range(3, 3.3);
  cfg.floors.foundation = rng.range(0.25, 0.5);
  cfg.floors.setback = 0;
  cfg.footprint.shape = shape;
  cfg.footprint.width = w;
  cfg.footprint.depth = d;
  cfg.roof.type = 'gable';
  cfg.roof.pitch = Math.round(rng.range(26, 38));
  cfg.roof.overhang = rng.range(0.4, 0.8);
  Object.assign(cfg.windows, { shape: 'rect', width: rng.range(1.2, 1.9), height: rng.range(1.4, 1.9), sill: rng.range(0.5, 0.8), spacing: rng.range(0.7, 1.4), frame: 'thin', lighting: 'some', shutters: false });
  cfg.doors.steps = true;
  cfg.doors.height = Math.min(cfg.doors.height, cfg.floors.height - 0.15);
  Object.assign(cfg.materials, {
    wall: rng.pick(WALLS), wallTexture: rng.pick(['plaster', 'concrete', 'panels', 'siding']),
    roof: rng.pick(ROOFS), roofTexture: rng.pick(['slate', 'slate', 'corrugated', 'shingles']),
    trim: rng.pick(['#4a4e4a', '#6a655a', '#33383a']), glass: '#31484a',
  });
  Object.assign(cfg.details, {
    balconies: 0, railings: false, columns: 'none', sign: 'none', vents: rng.int(0, 2), antennas: rng.int(0, 1), pipes: rng.range(0, 0.25),
    chimneys: rng() < 0.55 ? 1 : 0, chimneyType: 'brick', weathering: rng.range(0.6, 0.95), damage: 0, // every house stands whole
  });
  cfg.interior.mode = 'floors';
  cfg.complexity.level = 'medium';
  cfg.complexity.budget = 0;
  const config = sanitizeConfig(cfg);
  return {
    key: `home:${i}:${j}`, home: true, x, z, turn: rng() < 0.5 ? 1 : -1, seed: seedNum, config,
    w: config.footprint.width, d: config.footprint.depth, height: config.floors.foundation + config.floors.count * config.floors.height,
    lush: rng.range(0.75, 1.2), // how overgrown (the towers use 0.55 to 1.1; a low house is swallowed sooner)
  };
}
