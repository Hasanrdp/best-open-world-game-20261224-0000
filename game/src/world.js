// The continent itself: seeded heightfield, five biomes, one river, one road
// network, and every tree, house and crystal the renderer will draw.
// Deterministic from SEED — the map always matches the ground.

import { WORLD_W, WORLD_H, SEED, LANDMARKS, ROAD, ROAD_SOUTH, ROAD_EAST, ROAD_WEST } from './config.js';

export const BIOME = { MEADOW: 0, PINE: 1, SNOW: 2, SAND: 3, SALT: 4, BEACH: 5, WATER: 6, ROAD: 7, PLAZA: 8, CLIFF: 9, TERRACE: 10 };

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263 + SEED * 1442695041) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  return valueNoise(x, y) * 0.55 + valueNoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + valueNoise(x * 4.3 + 13, y * 4.3 + 9) * 0.15;
}
const gauss = (x, y, cx, cy, r) => { const dx = x - cx, dy = y - cy; return Math.exp(-(dx * dx + dy * dy) / (r * r)); };

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return Math.hypot(ex, ey);
}
export function distToPolyline(px, py, line) {
  let best = 1e9;
  for (let i = 0; i + 1 < line.length; i++)
    best = Math.min(best, distToSegment(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  return best;
}

const RIVER = [[74, 24], [68, 34], [64, 42], [59, 54], [53, 67], [47, 79], [45, 90], [44, 96]];
const ALL_ROADS = [ROAD, ROAD_SOUTH, ROAD_EAST, ROAD_WEST];

export function heightAt(x, y) {
  let h = 0.9 + fbm(x / 13, y / 13) * 1.15;
  h += gauss(x, y, 17, 15, 15) * 3.1;          // observatory peak
  h += gauss(x, y, 8, 8, 16) * 1.6;            // north-west shoulder
  h += gauss(x, y, 79, 19, 13) * 1.35;         // windmill terraces
  h += gauss(x, y, 34, 34, 9) * 1.0;           // kite shrine hill
  h += gauss(x, y, 85, 63, 12) * 0.55;         // sundial plateau
  h -= gauss(x, y, 45, 86, 15) * 2.5;          // the lagoon bowl
  h -= gauss(x, y, 13, 60, 11) * 0.5;          // crystal hollow dip
  const riverD = distToPolyline(x, y, RIVER);
  if (riverD < 4) h -= (1 - riverD / 4) * 1.5;  // Glass River carve
  if (x > 70 && y > 44) h += Math.sin(x * 0.55 + y * 0.22) * 0.16;  // dune ripples
  const townD = Math.hypot(x - 50, y - 50);
  if (townD < 9) h = h * (townD / 9) + 1.35 * (1 - townD / 9);      // flatten Tumbletown
  const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
  if (edge < 3) h -= (3 - edge) * 0.55;         // coast falls to the sea
  return h;
}

function biomeAt(x, y, h, roadD, riverD) {
  if (Math.hypot(x - 50, y - 50) < 5.2) return BIOME.PLAZA;
  if (roadD < 1.05 && h > 0.32) return BIOME.ROAD;
  if (h < 0.34) return BIOME.WATER;
  if (h < 0.52 || (riverD < 2.3 && h < 0.85)) return BIOME.BEACH;
  if (h > 3.62) return BIOME.SNOW;
  if (x > 67 + fbm(x/7+31,y/7)*7 && y > 40 + fbm(x/7,y/7+17)*7) return BIOME.SAND;
  if (x < 21 + fbm(x/7+53,y/7)*8 && y > 44 + fbm(x/7,y/7+41)*7) return BIOME.SALT;
  if (x > 64 + fbm(x/8+71,y/8)*7 && y < 36 - fbm(x/8,y/8+61)*6) return BIOME.TERRACE;
  if (h > 2.15 || (y < 30 && fbm(x / 9 + 40, y / 9) > 0.52)) return BIOME.PINE;
  if (h > 2.9) return BIOME.CLIFF;
  return BIOME.MEADOW;
}

const HOUSE_SPOTS = [
  [46, 46, '#c95f4a'], [54, 46, '#4a7a8c'], [45, 50, '#e0a458'], [55, 50, '#7a9e57'],
  [46, 54, '#8c5a7a'], [54, 54, '#c95f4a'], [48, 44, '#5a7ac9'], [52, 56, '#e0a458'],
  [44, 47, '#7a9e57'], [56, 47, '#e0a458'], [44, 53, '#4a7a8c'], [56, 53, '#8c5a7a'],
];

export function buildWorld() {
  const heights = new Float32Array(WORLD_W * WORLD_H);
  const biomes = new Uint8Array(WORLD_W * WORLD_H);
  const props = [];
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    const h = heightAt(x + 0.5, y + 0.5);
    const roadD = Math.min(...ALL_ROADS.map((r) => distToPolyline(x + 0.5, y + 0.5, r)));
    const riverD = distToPolyline(x + 0.5, y + 0.5, RIVER);
    heights[y * WORLD_W + x] = h;
    biomes[y * WORLD_W + x] = biomeAt(x, y, h, roadD, riverD);
  }
  const nearLandmark = (x, y, r) => LANDMARKS.some((L) => Math.hypot(x - L.x, y - L.y) < r);
  for (let y = 2; y < WORLD_H - 2; y++) for (let x = 2; x < WORLD_W - 2; x++) {
    const b = biomes[y * WORLD_W + x];
    const r = hash2(x * 3 + 11, y * 3 + 5);
    const jx = x + 0.2 + hash2(x, y * 7) * 0.6, jy = y + 0.2 + hash2(x * 7, y) * 0.6;
    if (nearLandmark(jx, jy, 4.3) || b === BIOME.WATER || b === BIOME.ROAD || b === BIOME.PLAZA) continue;
    if (Math.min(...ALL_ROADS.map((rd) => distToPolyline(jx, jy, rd))) < 1.7) continue;
    if (b === BIOME.PINE && r < 0.30) props.push({ kind: 'pine', x: jx, y: jy, s: 0.72 + r * 0.75 });
    else if (b === BIOME.MEADOW && r < 0.052) props.push({ kind: 'oak', x: jx, y: jy, s: 0.85 + r * 1.4 });
    else if (b === BIOME.MEADOW && r < 0.24) props.push({ kind: 'flowers', x: jx, y: jy, s: 1, hue: ['#ff8fa3', '#ffd76e', '#c9a7ff', '#ffffff'][(x + y) % 4] });
    else if (b === BIOME.TERRACE && r < 0.08) props.push({ kind: 'oak', x: jx, y: jy, s: 0.8 + r });
    else if (b === BIOME.TERRACE && r < 0.42) props.push({ kind: 'wheat', x: jx, y: jy, s: 1 });
    else if (b === BIOME.SAND && r < 0.07) props.push({ kind: 'cactus', x: jx, y: jy, s: 0.8 + r * 2 });
    else if (b === BIOME.SAND && r < 0.13) props.push({ kind: 'rock', x: jx, y: jy, s: 0.7 + r * 2 });
    else if (b === BIOME.SALT && r < 0.20) props.push({ kind: 'crystal', x: jx, y: jy, s: 0.6 + r * 2.2 });
    else if (b === BIOME.SNOW && r < 0.16) props.push({ kind: 'pine', x: jx, y: jy, s: 0.7 + r, snowy: true });
    else if (b === BIOME.BEACH && r < 0.14) props.push({ kind: 'reed', x: jx, y: jy, s: 1 });
    else if ((b === BIOME.CLIFF || b === BIOME.PINE) && r > 0.94) props.push({ kind: 'rock', x: jx, y: jy, s: 1 + r });
  }
  // Giant crystals ringing the hollow, lamps along the road, Tumbletown houses.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    props.push({ kind: 'crystal', x: 13 + Math.cos(a) * 4.6, y: 60 + Math.sin(a) * 4.6, s: 2.2 + (i % 3) * 0.7 });
  }
  for (const line of ALL_ROADS) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1];
    const steps = Math.floor(Math.hypot(bx - ax, by - ay) / 7);
    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      const t = sIdx / (steps + 1);
      props.push({ kind: 'lamp', x: ax + (bx - ax) * t + 1.1, y: ay + (by - ay) * t - 0.4, s: 1 });
    }
  }
  const houses = HOUSE_SPOTS.map(([x, y, roof], i) => ({ kind: 'house', x, y, roof, s: 1, seed: i }));
  // 24 wind motes: sparkles strung along the road and around the landmarks.
  const motes = [];
  for (let i = 0; i < 24; i++) {
    const line = ALL_ROADS[i % ALL_ROADS.length];
    const seg = line[i % (line.length - 1)], nxt = line[(i % (line.length - 1)) + 1];
    const t = hash2(i * 17, 3);
    motes.push({ x: seg[0] + (nxt[0] - seg[0]) * t + (hash2(i, 9) - 0.5) * 5,
                 y: seg[1] + (nxt[1] - seg[1]) * t + (hash2(i, 21) - 0.5) * 5, taken: false });
  }
  return { heights, biomes, props, houses, motes, river: RIVER };
}

export function tileAt(world, x, y) {
  const xi = Math.max(0, Math.min(WORLD_W - 1, Math.floor(x)));
  const yi = Math.max(0, Math.min(WORLD_H - 1, Math.floor(y)));
  const i = yi * WORLD_W + xi;
  return { h: world.heights[i], biome: world.biomes[i] };
}
export function smoothHeight(world, x, y) {
  const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5);
  const fx = x - 0.5 - x0, fy = y - 0.5 - y0;
  const g = (xx, yy) => world.heights[Math.max(0, Math.min(WORLD_H - 1, yy)) * WORLD_W + Math.max(0, Math.min(WORLD_W - 1, xx))];
  return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy;
}
export const isWater = (world, x, y) => tileAt(world, x, y).biome === BIOME.WATER;
export const onBridge = (x, y) => Math.hypot(x - 64, y - 42) < 2.6;
