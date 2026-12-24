// Isometric renderer: heightfield terrain with cliff faces, animated water,
// hand-drawn landmarks, beacons you can navigate by, and a day cycle that
// turns the lagoon to bottled sky at dusk. Everything is canvas paths —
// no images, no fonts, no network.

import { WORLD_W, WORLD_H, LANDMARKS } from './config.js';
import { BIOME, tileAt, smoothHeight, onBridge } from './world.js';

const TILE_COLORS = {
  [BIOME.MEADOW]: ['#6ab55f', '#63ac58'], [BIOME.PINE]: ['#3f7d4e', '#376f45'],
  [BIOME.SNOW]: ['#eef4fb', '#dde9f5'], [BIOME.SAND]: ['#e8c47c', '#deb96e'],
  [BIOME.SALT]: ['#b9a8c9', '#ab99bd'], [BIOME.BEACH]: ['#eed9a4', '#e6cf92'],
  [BIOME.WATER]: ['#2f90b9', '#2c88b1'], [BIOME.ROAD]: ['#dcbc82', '#d6b478'],
  [BIOME.PLAZA]: ['#cdb488', '#c2a878'], [BIOME.CLIFF]: ['#8d8578', '#7f7769'],
  [BIOME.TERRACE]: ['#a8bf5a', '#9ab34f'],
};

const SKIES = [ // [hour, top, horizon, tint, tintAlpha]
  [0.00, '#101c33', '#2c4460', '#16264a', 0.34], [0.25, '#7fb2d9', '#f6d9a8', '#ffb37a', 0.10],
  [0.38, '#5aa7dd', '#cfeaf2', '#ffffff', 0.00], [0.62, '#4f9fd8', '#d8f0e8', '#ffffff', 0.00],
  [0.76, '#5a6fb0', '#f2a56b', '#ff8c5a', 0.16], [0.88, '#1c2a4a', '#4a4a72', '#1c2c54', 0.30],
  [1.00, '#101c33', '#2c4460', '#16264a', 0.34],
];
function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}
export function skyAt(dayT) {
  for (let i = 0; i + 1 < SKIES.length; i++) {
    const [h0, t0, b0, tint0, a0] = SKIES[i], [h1, t1, b1, tint1, a1] = SKIES[i + 1];
    if (dayT >= h0 && dayT <= h1) {
      const t = (dayT - h0) / (h1 - h0 || 1);
      return { top: lerpColor(t0, t1, t), horizon: lerpColor(b0, b1, t), tint: lerpColor(tint0, tint1, t), alpha: a0 + (a1 - a0) * t };
    }
  }
  return { top: '#5aa7dd', horizon: '#cfeaf2', tint: '#fff', alpha: 0 };
}

export function createRenderer(canvas, world) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 720;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize); resize();

  // Project world (x east, y south, z up) to screen for a given camera.
  function projector(cam) {
    const z = cam.zoom;
    return (x, y, zz = 0) => ({
      x: ((x - y) - (cam.x - cam.y)) * 32 * z + W / 2 + (cam.panX || 0),
      y: ((x + y) - (cam.x + cam.y)) * 16 * z - zz * 15 * z + H * 0.54 + (cam.panY || 0),
    });
  }
  const groundZ = (x, y) => Math.max(0.34, smoothHeight(world, x, y));

  function drawSky(state, sky) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.horizon); g.addColorStop(1, sky.horizon);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun / moon arc
    const t = state.dayT, ang = Math.PI * (t - 0.22) / 0.56;
    const sx = W * (0.12 + 0.76 * Math.max(0, Math.min(1, (t - 0.22) / 0.56)));
    const sy = H * 0.34 - Math.sin(Math.max(0, Math.min(Math.PI, ang))) * H * 0.26;
    if (t > 0.2 && t < 0.82) {
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
      glow.addColorStop(0, 'rgba(255,236,170,0.95)'); glow.addColorStop(0.25, 'rgba(255,214,120,0.45)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = '#e8eef7'; ctx.beginPath(); ctx.arc(W * 0.82, H * 0.14, 20, 0, 7); ctx.fill();
      ctx.fillStyle = sky.top; ctx.beginPath(); ctx.arc(W * 0.82 + 12, H * 0.14 - 6, 17, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 70; i++) {
        const px = (i * 173.3) % W, py = (i * 97.7) % (H * 0.42);
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.4 + i));
        ctx.fillRect(px, py, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    // Drifting clouds + far ridge silhouettes on the horizon band
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 331 + state.time * (6 + i * 2)) % (W + 320)) - 160;
      const cy = 34 + (i % 3) * 42, s = 0.7 + (i % 4) * 0.22;
      for (const [ox, oy, r] of [[0, 0, 34], [30, 6, 26], [-32, 8, 24], [8, -12, 24]]) {
        ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s, r * 0.42 * s, 0, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(52,84,110,0.35)';
    ctx.beginPath(); ctx.moveTo(0, H * 0.30);
    for (let i = 0; i <= 12; i++) ctx.lineTo((W / 12) * i, H * 0.30 - (Math.sin(i * 2.7) * 0.5 + 0.5) * H * 0.11 - (i % 3) * 12);
    ctx.lineTo(W, H * 0.34); ctx.lineTo(0, H * 0.34); ctx.fill();
    // Birds
    ctx.strokeStyle = 'rgba(30,45,60,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 257 + state.time * 26) % (W + 120)) - 60;
      const by = 70 + i * 26 + Math.sin(state.time * 2 + i * 2) * 6;
      const flap = Math.sin(state.time * 9 + i * 1.7) * 5;
      ctx.beginPath(); ctx.moveTo(bx - 9, by + flap); ctx.quadraticCurveTo(bx, by - 4, bx + 1, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 11, by + flap); ctx.stroke();
    }
  }

  function diamond(p, hw, hh) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - hh); ctx.lineTo(p.x + hw, p.y); ctx.lineTo(p.x, p.y + hh); ctx.lineTo(p.x - hw, p.y);
    ctx.closePath();
  }

  function drawTerrain(state, P) {
    const cam = state.cam, z = cam.zoom;
    const R = Math.ceil(30 / z) + 4;
    const x0 = Math.max(0, Math.floor(cam.x - R)), x1 = Math.min(WORLD_W - 1, Math.ceil(cam.x + R));
    const y0 = Math.max(0, Math.floor(cam.y - R)), y1 = Math.min(WORLD_H - 1, Math.ceil(cam.y + R));
    for (let s = x0 + y0; s <= x1 + y1; s++) {
      for (let x = Math.max(x0, s - y1); x <= Math.min(x1, s - y0); x++) {
        const y = s - x;
        const i = y * WORLD_W + x;
        const h = world.heights[i], biome = world.biomes[i];
        const isWaterTile = biome === BIOME.WATER;
        const zz = isWaterTile ? 0.34 : h;
        const p = P(x + 0.5, y + 0.5, zz);
        if (p.x < -90 || p.x > W + 90 || p.y < -120 || p.y > H + 90) continue;
        const hw = 32 * z + 0.6, hh = 16 * z + 0.4;
        // Cliff faces toward the two screen-down neighbours
        if (!isWaterTile) {
          for (const [nx, ny, shade] of [[x + 1, y, 0.62], [x, y + 1, 0.78]]) {
            const nh = (nx < WORLD_W && ny < WORLD_H) ? Math.max(0.34, world.heights[ny * WORLD_W + nx]) : 0.2;
            const drop = (zz - nh) * 15 * z;
            if (drop > 2.5) {
              const a = nx > x ? { x: p.x, y: p.y + hh } : { x: p.x - hw, y: p.y };
              const b = nx > x ? { x: p.x + hw, y: p.y } : { x: p.x, y: p.y + hh };
              ctx.fillStyle = shadeColor(TILE_COLORS[biome][0], shade);
              ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
              ctx.lineTo(b.x, b.y + drop); ctx.lineTo(a.x, a.y + drop); ctx.closePath(); ctx.fill();
            }
          }
        }
        let color = TILE_COLORS[biome][(x + y) % 2];
        if (onBridge(x + 0.5, y + 0.5) && isWaterTile) color = '#a97c50';
        ctx.fillStyle = color;
        diamond(p, hw, hh); ctx.fill();
        if (isWaterTile && !onBridge(x + 0.5, y + 0.5)) {
          const sparkle = Math.sin(state.time * 2.2 + x * 1.7 + y * 2.3);
          ctx.fillStyle = `rgba(190,240,255,${0.10 + Math.max(0, sparkle) * 0.22})`;
          diamond({ x: p.x, y: p.y - 1 }, hw * 0.72, hh * 0.66); ctx.fill();
          if ((x * 7 + y * 13) % 11 === 0) {
            ctx.strokeStyle = 'rgba(230,250,255,0.5)'; ctx.lineWidth = 1.6;
            const off = Math.sin(state.time * 1.6 + x + y) * 5 * z;
            ctx.beginPath(); ctx.moveTo(p.x - 12 * z + off, p.y); ctx.lineTo(p.x + 4 * z + off, p.y); ctx.stroke();
          }
        }
        if (biome === BIOME.PLAZA && (x + y) % 2 === 0) {
          ctx.strokeStyle = 'rgba(120,92,58,0.35)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, 13 * z, 6.5 * z, 0, 0, 7); ctx.stroke();
        }
        if (biome === BIOME.ROAD && (x * 3 + y) % 4 === 0) {
          ctx.fillStyle = 'rgba(255,246,220,0.5)';
          ctx.beginPath(); ctx.ellipse(p.x, p.y, 4 * z, 2 * z, 0, 0, 7); ctx.fill();
        }
        if (biome === BIOME.SNOW && (x + y * 3) % 5 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath(); ctx.ellipse(p.x - 6 * z, p.y - 2 * z, 5 * z, 2.4 * z, 0, 0, 7); ctx.fill();
        }
      }
    }
  }

  function shadeColor(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function shadow(p, rx, z) {
    ctx.fillStyle = 'rgba(20,40,30,0.28)';
    ctx.beginPath(); ctx.ellipse(p.x + rx * 0.35, p.y + 2, rx, rx * 0.42, 0, 0, 7); ctx.fill();
  }

  // ---- props & structures (all take screen point p at ground, scale z) ----
  function drawPine(p, z, s, snowy) {
    shadow(p, 13 * z * s, z);
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(p.x - 2.4 * z * s, p.y - 12 * z * s, 4.8 * z * s, 12 * z * s);
    const layers = [[26, 0], [20, 20], [13, 38]];
    layers.forEach(([w, up], i) => {
      ctx.fillStyle = snowy ? ['#4a7d68', '#548a72', '#e8f2f8'][i] : ['#2e6b42', '#35794a', '#3f8a54'][i];
      ctx.beginPath();
      ctx.moveTo(p.x - w * z * s, p.y - (8 + up) * z * s);
      ctx.lineTo(p.x + w * z * s, p.y - (8 + up) * z * s);
      ctx.lineTo(p.x, p.y - (34 + up) * z * s);
      ctx.closePath(); ctx.fill();
    });
  }
  function drawOak(p, z, s, time, seed) {
    shadow(p, 17 * z * s, z);
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 6 * z * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + 3 * z, p.y - 20 * z * s, p.x - 2 * z, p.y - 34 * z * s); ctx.stroke();
    const sway = Math.sin(time * 1.3 + seed) * 2 * z;
    for (const [ox, oy, r, c] of [[-15, -42, 19, '#4c9450'], [14, -46, 20, '#57a558'], [0, -60, 23, '#63b45e'], [-4, -50, 15, '#74c46a']]) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(p.x + (ox + sway) * z * s, p.y + oy * z * s, r * z * s, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,150,130,0.9)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(p.x + Math.sin(seed * 9 + i * 2.4) * 18 * z * s, p.y - (44 + (i % 3) * 10) * z * s, 2.6 * z, 0, 7); ctx.fill(); }
  }
  function drawCrystal(p, z, s, time) {
    shadow(p, 11 * z * s, z);
    const glow = 0.5 + 0.5 * Math.sin(time * 2 + p.x * 0.05);
    for (const [ox, hgt, w, c] of [[0, 52, 11, '#b18cff'], [-13, 34, 8, '#9a74e8'], [13, 40, 9, '#c9a7ff']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(p.x + (ox - w) * z * s, p.y); ctx.lineTo(p.x + ox * z * s, p.y - hgt * z * s);
      ctx.lineTo(p.x + (ox + w) * z * s, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${0.25 + glow * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(p.x + ox * z * s, p.y - hgt * z * s); ctx.lineTo(p.x + (ox + w * 0.45) * z * s, p.y);
      ctx.lineTo(p.x + ox * z * s, p.y); ctx.closePath(); ctx.fill();
    }
  }
  function drawHouse(p, z, house, dusk) {
    const w = 34 * z, wallH = 30 * z;
    shadow(p, 36 * z, z);
    // two walls (iso box) + roof prism
    ctx.fillStyle = '#f3e3c2';
    ctx.beginPath(); ctx.moveTo(p.x - w, p.y - w / 2); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x, p.y - wallH); ctx.lineTo(p.x - w, p.y - w / 2 - wallH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e6d0a8';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + w, p.y - w / 2); ctx.lineTo(p.x + w, p.y - w / 2 - wallH); ctx.lineTo(p.x, p.y - wallH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = house.roof;
    ctx.beginPath(); ctx.moveTo(p.x - w - 5 * z, p.y - w / 2 - wallH + 3 * z); ctx.lineTo(p.x, p.y - wallH - 24 * z);
    ctx.lineTo(p.x + w + 5 * z, p.y - w / 2 - wallH + 3 * z); ctx.lineTo(p.x, p.y - wallH + 8 * z); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shadeColor(house.roof.startsWith('#') ? house.roof : '#c95f4a', 0.78);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - wallH - 24 * z); ctx.lineTo(p.x + w + 5 * z, p.y - w / 2 - wallH + 3 * z);
    ctx.lineTo(p.x, p.y - wallH + 8 * z); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(p.x - 6 * z, p.y - 19 * z, 11 * z, 19 * z);
    ctx.fillStyle = dusk > 0.25 ? '#ffd76e' : '#9fd8ff';
    ctx.fillRect(p.x - 24 * z, p.y - 26 * z, 9 * z, 9 * z);
    ctx.fillRect(p.x + 14 * z, p.y - 26 * z, 9 * z, 9 * z);
    ctx.strokeStyle = 'rgba(107,74,47,0.8)'; ctx.lineWidth = 1.6 * z;
    ctx.strokeRect(p.x - 24 * z, p.y - 26 * z, 9 * z, 9 * z);
    ctx.strokeRect(p.x + 14 * z, p.y - 26 * z, 9 * z, 9 * z);
  }
  function drawProp(prop, P, z, state) {
    const p = P(prop.x, prop.y, groundZ(prop.x, prop.y));
    if (p.x < -120 || p.x > W + 120 || p.y < -180 || p.y > H + 80) return;
    const s = prop.s || 1, time = state.time;
    switch (prop.kind) {
      case 'pine': drawPine(p, z, s, prop.snowy); break;
      case 'oak': drawOak(p, z, s, time, prop.x * 1.3 + prop.y); break;
      case 'crystal': drawCrystal(p, z, s, time); break;
      case 'house': drawHouse(p, z, prop, state.dusk); break;
      case 'cactus': {
        shadow(p, 10 * z, z); ctx.fillStyle = '#4c9450'; ctx.strokeStyle = '#4c9450'; ctx.lineCap = 'round';
        ctx.lineWidth = 11 * z * s; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 38 * z * s); ctx.stroke();
        ctx.lineWidth = 8 * z * s;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 22 * z * s); ctx.lineTo(p.x - 13 * z * s, p.y - 22 * z * s); ctx.lineTo(p.x - 13 * z * s, p.y - 33 * z * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 28 * z * s); ctx.lineTo(p.x + 13 * z * s, p.y - 28 * z * s); ctx.lineTo(p.x + 13 * z * s, p.y - 40 * z * s); ctx.stroke();
        ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.arc(p.x, p.y - 41 * z * s, 4 * z, 0, 7); ctx.fill();
        break;
      }
      case 'rock': {
        shadow(p, 13 * z * s, z); ctx.fillStyle = '#9a9284';
        ctx.beginPath(); ctx.moveTo(p.x - 15 * z * s, p.y); ctx.lineTo(p.x - 7 * z * s, p.y - 15 * z * s);
        ctx.lineTo(p.x + 6 * z * s, p.y - 19 * z * s); ctx.lineTo(p.x + 16 * z * s, p.y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b5ad9d';
        ctx.beginPath(); ctx.moveTo(p.x - 7 * z * s, p.y - 15 * z * s); ctx.lineTo(p.x + 6 * z * s, p.y - 19 * z * s);
        ctx.lineTo(p.x + 4 * z * s, p.y - 4 * z * s); ctx.closePath(); ctx.fill();
        break;
      }
      case 'flowers': {
        for (let i = 0; i < 6; i++) {
          const fx = p.x + Math.sin(i * 2.4 + prop.x) * 14 * z, fy = p.y + Math.cos(i * 1.9 + prop.y) * 6 * z;
          ctx.strokeStyle = '#3f8a4a'; ctx.lineWidth = 1.6 * z;
          ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 7 * z); ctx.stroke();
          ctx.fillStyle = prop.hue; ctx.beginPath(); ctx.arc(fx, fy - 9 * z, 3.4 * z, 0, 7); ctx.fill();
          ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(fx, fy - 9 * z, 1.4 * z, 0, 7); ctx.fill();
        }
        break;
      }
      case 'wheat': {
        ctx.strokeStyle = '#d9a84c'; ctx.lineWidth = 2 * z; ctx.lineCap = 'round';
        for (let i = 0; i < 7; i++) {
          const fx = p.x + (i - 3) * 5 * z, sway = Math.sin(time * 2 + prop.x + i) * 3 * z;
          ctx.beginPath(); ctx.moveTo(fx, p.y); ctx.quadraticCurveTo(fx + sway, p.y - 12 * z, fx + sway * 1.6, p.y - 20 * z); ctx.stroke();
          ctx.fillStyle = '#eec25e'; ctx.beginPath(); ctx.ellipse(fx + sway * 1.6, p.y - 22 * z, 3 * z, 5 * z, 0.4, 0, 7); ctx.fill();
        }
        break;
      }
      case 'reed': {
        ctx.strokeStyle = '#4c9450'; ctx.lineWidth = 2.2 * z; ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const fx = p.x + (i - 2) * 6 * z, sway = Math.sin(time * 1.8 + prop.y + i) * 2.5 * z;
          ctx.beginPath(); ctx.moveTo(fx, p.y + 3 * z); ctx.quadraticCurveTo(fx + sway, p.y - 14 * z, fx + sway * 1.5, p.y - 26 * z); ctx.stroke();
        }
        ctx.fillStyle = '#8c6a3f'; ctx.fillRect(p.x - 2 * z, p.y - 30 * z, 4 * z, 10 * z);
        break;
      }
      case 'lamp': {
        ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 3.4 * z;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 34 * z); ctx.stroke();
        if (state.dusk > 0.12) {
          const glow = ctx.createRadialGradient(p.x, p.y - 38 * z, 2, p.x, p.y - 38 * z, 44 * z);
          glow.addColorStop(0, `rgba(255,214,110,${0.75 * state.dusk})`); glow.addColorStop(1, 'rgba(255,214,110,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y - 38 * z, 44 * z, 0, 7); ctx.fill();
        }
        ctx.fillStyle = state.dusk > 0.12 ? '#ffd76e' : '#d8e6ee';
        ctx.beginPath(); ctx.arc(p.x, p.y - 38 * z, 5.5 * z, 0, 7); ctx.fill();
        ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 2 * z; ctx.stroke();
        break;
      }
    }
  }

  function drawLandmark(L, P, z, state) {
    const p = P(L.x + 0.5, L.y + 0.5, groundZ(L.x + 0.5, L.y + 0.5));
    if (p.x < -260 || p.x > W + 260 || p.y < -340 || p.y > H + 160) return;
    const time = state.time;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(z, z);
    switch (L.id) {
      case 'tumbletown': { // well + banner poles + market stall
        ctx.fillStyle = '#9a9284'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 13, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#2e6b8c'; ctx.beginPath(); ctx.ellipse(0, -3, 19, 9, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-22, -4); ctx.lineTo(-22, -52); ctx.moveTo(22, -4); ctx.lineTo(22, -52); ctx.stroke();
        ctx.fillStyle = '#c95f4a';
        ctx.beginPath(); ctx.moveTo(-30, -50); ctx.lineTo(0, -72); ctx.lineTo(30, -50); ctx.lineTo(0, -42); ctx.closePath(); ctx.fill();
        for (const sx of [-58, 58]) {
          ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(sx, 6); ctx.lineTo(sx, -64); ctx.stroke();
          const wave = Math.sin(time * 3 + sx) * 4;
          ctx.fillStyle = sx < 0 ? '#ff8fa3' : '#6ee7d8';
          ctx.beginPath(); ctx.moveTo(sx, -64); ctx.quadraticCurveTo(sx + 18, -60 + wave, sx + 34, -54 + wave);
          ctx.quadraticCurveTo(sx + 17, -50 + wave, sx, -46); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'observatory': {
        ctx.fillStyle = '#8d8578';
        ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-24, -78); ctx.lineTo(24, -78); ctx.lineTo(30, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#7a7264';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -78); ctx.lineTo(24, -78); ctx.lineTo(30, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4a4238'; ctx.fillRect(-8, -34, 16, 34);
        ctx.fillStyle = '#ffd76e'; ctx.fillRect(-17, -62, 10, 12); ctx.fillRect(9, -56, 10, 12);
        const dome = ctx.createLinearGradient(-34, -120, 34, -74);
        dome.addColorStop(0, 'rgba(190,235,255,0.95)'); dome.addColorStop(0.55, 'rgba(110,190,230,0.85)'); dome.addColorStop(1, 'rgba(70,140,200,0.9)');
        ctx.fillStyle = dome;
        ctx.beginPath(); ctx.arc(0, -78, 36, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4;
        for (const a of [0.35, 0.8, 1.25, 1.9, 2.4, 2.8]) {
          ctx.beginPath(); ctx.moveTo(Math.cos(Math.PI + a) * 36, -78 + Math.sin(Math.PI + a) * 36);
          ctx.lineTo(0, -114); ctx.stroke();
        }
        ctx.save(); ctx.translate(10, -92); ctx.rotate(-0.62);
        ctx.fillStyle = '#c9a24c'; ctx.fillRect(0, -6, 52, 12);
        ctx.fillStyle = '#8c6a2b'; ctx.fillRect(44, -8, 10, 16);
        ctx.restore();
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 6; i++) {
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2.4 + i * 1.8));
          ctx.globalAlpha = tw;
          ctx.beginPath(); ctx.arc(-24 + i * 10, -96 - (i % 3) * 8, 2.2, 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'windmill': {
        for (const [ox, oy, s] of [[0, 0, 1], [-64, 26, 0.66]]) {
          ctx.save(); ctx.translate(ox, oy); ctx.scale(s, s);
          ctx.fillStyle = '#f0e2c4';
          ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-15, -86); ctx.lineTo(15, -86); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#e0cda4';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -86); ctx.lineTo(15, -86); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#8c5a3f';
          ctx.beginPath(); ctx.moveTo(-20, -84); ctx.lineTo(0, -112); ctx.lineTo(20, -84); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-7, -30, 14, 30);
          ctx.fillStyle = '#ffd76e'; ctx.fillRect(-5, -66, 10, 11);
          ctx.save(); ctx.translate(0, -92); ctx.rotate(time * 0.55 + ox);
          for (let i = 0; i < 4; i++) {
            ctx.rotate(Math.PI / 2);
            ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -58); ctx.stroke();
            ctx.fillStyle = 'rgba(255,248,230,0.96)';
            ctx.beginPath(); ctx.moveTo(2, -14); ctx.lineTo(24, -22); ctx.lineTo(24, -56); ctx.lineTo(2, -56); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(140,106,63,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
          }
          ctx.restore();
          ctx.fillStyle = '#c95f4a'; ctx.beginPath(); ctx.arc(0, -92, 7, 0, 7); ctx.fill();
          ctx.restore();
        }
        // terrace arcs
        ctx.strokeStyle = 'rgba(217,168,76,0.75)'; ctx.lineWidth = 5;
        for (const r of [52, 78, 104]) { ctx.beginPath(); ctx.ellipse(0, 8, r, r * 0.42, 0, 0.25, Math.PI - 0.25); ctx.stroke(); }
        break;
      }
      case 'crystal': {
        ctx.fillStyle = '#6a5a8c';
        ctx.beginPath(); ctx.ellipse(0, 4, 58, 24, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#241a3d';
        ctx.beginPath(); ctx.moveTo(-26, 2); ctx.quadraticCurveTo(-24, -58, 0, -66);
        ctx.quadraticCurveTo(24, -58, 26, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(201,167,255,0.5)';
        ctx.beginPath(); ctx.ellipse(0, -16, 15, 22, 0, 0, 7); ctx.fill();
        break;
      }
      case 'bell': {
        // dock planks reaching from the shore
        ctx.save(); ctx.rotate(0.5);
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = i % 2 ? '#a97c50' : '#96703f';
          ctx.fillRect(-14, 6 + i * 13, 28, 10);
        }
        ctx.restore();
        ctx.save(); ctx.rotate(-0.07); // the tower leans as it sinks
        ctx.fillStyle = '#cfc4ae';
        ctx.beginPath(); ctx.moveTo(-26, 14); ctx.lineTo(-21, -96); ctx.lineTo(21, -96); ctx.lineTo(26, 14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b8ab90';
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -96); ctx.lineTo(21, -96); ctx.lineTo(26, 14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5a8c7a'; // algae waterline
        ctx.fillRect(-26, -6, 52, 9);
        ctx.fillStyle = '#3d3428';
        ctx.beginPath(); ctx.moveTo(-15, -52); ctx.quadraticCurveTo(-15, -88, 0, -90);
        ctx.quadraticCurveTo(15, -88, 15, -52); ctx.closePath(); ctx.fill();
        const swing = Math.sin(time * 1.1) * 0.16;
        ctx.save(); ctx.translate(0, -88); ctx.rotate(swing);
        ctx.fillStyle = '#d9a84c';
        ctx.beginPath(); ctx.moveTo(-13, 26); ctx.quadraticCurveTo(-12, 2, 0, 0);
        ctx.quadraticCurveTo(12, 2, 13, 26); ctx.lineTo(16, 32); ctx.lineTo(-16, 32); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b8862f'; ctx.beginPath(); ctx.arc(0, 36, 5, 0, 7); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#7a4a3f';
        ctx.beginPath(); ctx.moveTo(-30, -94); ctx.lineTo(0, -126); ctx.lineTo(30, -94); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#d9a84c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -126); ctx.lineTo(0, -140); ctx.moveTo(-7, -134); ctx.lineTo(7, -134); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(220,250,255,0.55)'; ctx.lineWidth = 2.4;
        for (let i = 0; i < 3; i++) {
          const r = 34 + ((time * 14 + i * 22) % 66);
          ctx.globalAlpha = 1 - r / 110;
          ctx.beginPath(); ctx.ellipse(0, 16, r, r * 0.4, 0, 0, 7); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'sundial': {
        ctx.strokeStyle = '#cbb488'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.ellipse(0, 0, 74, 34, 0, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(140,106,63,0.65)'; ctx.lineWidth = 2.4;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 56, Math.sin(a) * 26);
          ctx.lineTo(Math.cos(a) * 74, Math.sin(a) * 34); ctx.stroke();
          const sx = Math.cos(a) * 88, sy = Math.sin(a) * 40;
          ctx.fillStyle = i % 2 ? '#9a9284' : '#8d8578';
          ctx.fillRect(sx - 7, sy - 40 - (i % 3) * 9, 14, 40 + (i % 3) * 9);
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(sx - 7, sy - 40 - (i % 3) * 9, 5, 40 + (i % 3) * 9);
        }
        // gnomon + its shadow telling the hour
        const shadowAng = Math.PI * (0.15 + state.dayT * 0.85);
        ctx.fillStyle = 'rgba(60,44,28,0.4)';
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(shadowAng) * 68, Math.sin(shadowAng) * 31);
        ctx.lineTo(Math.cos(shadowAng + 0.14) * 68, Math.sin(shadowAng + 0.14) * 31);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c9a24c';
        ctx.beginPath(); ctx.moveTo(-26, 2); ctx.lineTo(24, 2); ctx.lineTo(-10, -58); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a8842f';
        ctx.beginPath(); ctx.moveTo(-10, -58); ctx.lineTo(24, 2); ctx.lineTo(4, 2); ctx.closePath(); ctx.fill();
        if (state.quest.stage >= 2) { // five page slots waiting / filled
          for (let i = 0; i < 5; i++) {
            const a = -0.9 + i * 0.45, sx = Math.cos(a) * 44, sy = Math.sin(a) * 20 - 6;
            ctx.fillStyle = state.quest.stage >= 3 ? '#ffe9a8' : 'rgba(255,233,168,0.35)';
            ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.2 + i * 0.1);
            ctx.fillRect(-7, -10, 14, 19); ctx.restore();
          }
        }
        break;
      }
      case 'skybridge': {
        ctx.save(); ctx.rotate(-0.72);
        ctx.strokeStyle = '#8c6a3f'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-96, 0); ctx.quadraticCurveTo(0, -34, 96, 0); ctx.stroke();
        for (let i = -8; i <= 8; i++) {
          const bx = i * 11.5, by = -34 * (1 - (i / 8.6) ** 2) + 6;
          ctx.fillStyle = i % 2 ? '#b8895a' : '#a97c50';
          ctx.fillRect(bx - 5, by, 10, 7);
          ctx.strokeStyle = 'rgba(90,64,38,0.9)'; ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 20); ctx.stroke();
        }
        ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-96, -18); ctx.quadraticCurveTo(0, -54, 96, -18); ctx.stroke();
        for (const px of [-96, 96]) {
          ctx.fillStyle = '#6b4a2f'; ctx.fillRect(px - 5, -44, 10, 52);
          const wave = Math.sin(time * 3.4 + px) * 4;
          ctx.fillStyle = '#ff8fa3';
          ctx.beginPath(); ctx.moveTo(px, -44); ctx.quadraticCurveTo(px + 16, -40 + wave, px + 30, -34 + wave);
          ctx.quadraticCurveTo(px + 15, -30 + wave, px, -27); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'shrine': {
        ctx.fillStyle = '#b84a5e';
        ctx.fillRect(-44, -78, 88, 11); ctx.fillRect(-36, -58, 72, 8);
        ctx.fillRect(-34, -78, 10, 78); ctx.fillRect(24, -78, 10, 78);
        for (let i = 0; i < 5; i++) {
          const kx = -30 + i * 15, ky = -40 + Math.sin(time * 2.2 + i * 1.6) * 5;
          ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(kx, -58); ctx.lineTo(kx, ky - 8); ctx.stroke();
          ctx.fillStyle = ['#ff8fa3', '#ffd76e', '#6ee7d8', '#c9a7ff', '#9fd8ff'][i];
          ctx.beginPath(); ctx.moveTo(kx, ky - 12); ctx.lineTo(kx + 9, ky); ctx.lineTo(kx, ky + 15); ctx.lineTo(kx - 9, ky);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#9a9284'; ctx.beginPath(); ctx.ellipse(0, 2, 30, 12, 0, 0, 7); ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  function drawPerson(p, z, opts) {
    const { coat, hat, scarf, walkPhase, moving, swimming, time, facing } = opts;
    if (swimming) {
      ctx.strokeStyle = 'rgba(220,250,255,0.7)'; ctx.lineWidth = 2.4 * z;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 4 * z, 20 * z, 8 * z, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 4 * z, 30 * z, 12 * z, 0, 0, 7); ctx.stroke();
    } else shadow(p, 13 * z, z);
    const bob = moving && !swimming ? Math.abs(Math.sin(walkPhase)) * 3.4 * z : Math.sin(time * 2 + p.x) * 0.8 * z;
    const baseY = p.y - bob + (swimming ? 12 * z : 0);
    const swing = moving ? Math.sin(walkPhase) * 9 * z : 0;
    if (!swimming) {
      ctx.strokeStyle = '#3d4a63'; ctx.lineWidth = 6.5 * z; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x - 3 * z, baseY - 16 * z); ctx.lineTo(p.x - 4 * z + swing, baseY - 1 * z); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x + 3 * z, baseY - 16 * z); ctx.lineTo(p.x + 4 * z - swing, baseY - 1 * z); ctx.stroke();
      ctx.fillStyle = '#5a3d28';
      ctx.beginPath(); ctx.ellipse(p.x - 4 * z + swing, baseY, 5 * z, 3 * z, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x + 4 * z - swing, baseY, 5 * z, 3 * z, 0, 0, 7); ctx.fill();
    }
    // coat body
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(p.x - 10 * z, baseY - 14 * z);
    ctx.quadraticCurveTo(p.x - 11 * z, baseY - 36 * z, p.x, baseY - 38 * z);
    ctx.quadraticCurveTo(p.x + 11 * z, baseY - 36 * z, p.x + 10 * z, baseY - 14 * z);
    ctx.quadraticCurveTo(p.x, baseY - 9 * z, p.x - 10 * z, baseY - 14 * z);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(p.x - 1.6 * z, baseY - 37 * z, 3.2 * z, 24 * z);
    // arms
    ctx.strokeStyle = coat; ctx.lineWidth = 6 * z;
    ctx.beginPath(); ctx.moveTo(p.x - 9 * z, baseY - 33 * z); ctx.lineTo(p.x - 14 * z - swing * 0.7, baseY - 18 * z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + 9 * z, baseY - 33 * z); ctx.lineTo(p.x + 14 * z + swing * 0.7, baseY - 18 * z); ctx.stroke();
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(p.x - 14 * z - swing * 0.7, baseY - 17 * z, 3.6 * z, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x + 14 * z + swing * 0.7, baseY - 17 * z, 3.6 * z, 0, 7); ctx.fill();
    // head + hat
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(p.x, baseY - 46 * z, 9.5 * z, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3428';
    ctx.beginPath(); ctx.arc(p.x - 3.4 * z + facing * 2 * z, baseY - 46 * z, 1.5 * z, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x + 3.4 * z + facing * 2 * z, baseY - 46 * z, 1.5 * z, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b87a52'; ctx.lineWidth = 1.6 * z;
    ctx.beginPath(); ctx.arc(p.x + facing * 2 * z, baseY - 42.5 * z, 3.4 * z, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = hat;
    ctx.beginPath(); ctx.ellipse(p.x, baseY - 52 * z, 14.5 * z, 4.6 * z, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x - 8.5 * z, baseY - 52 * z);
    ctx.quadraticCurveTo(p.x, baseY - 68 * z, p.x + 8.5 * z, baseY - 52 * z); ctx.closePath(); ctx.fill();
    // scarf streaming behind
    if (scarf) {
      const flutter = Math.sin(time * 7 + p.x * 0.1) * 4 * z;
      ctx.fillStyle = scarf;
      ctx.beginPath();
      ctx.moveTo(p.x - facing * 4 * z, baseY - 39 * z);
      ctx.quadraticCurveTo(p.x - facing * 24 * z, baseY - 36 * z + flutter, p.x - facing * 36 * z, baseY - 27 * z + flutter * 1.6);
      ctx.quadraticCurveTo(p.x - facing * 22 * z, baseY - 28 * z + flutter, p.x - facing * 5 * z, baseY - 33 * z);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(p.x - 8 * z, baseY - 41 * z, 16 * z, 6 * z);
    }
  }

  function drawCart(p, z, cart, state, driver) {
    shadow(p, 34 * z, z);
    const dir = cart.facing >= 0 ? 1 : -1;
    const bounce = Math.abs(Math.sin(state.time * 9)) * (cart.speed > 0.4 ? 2.2 : 0.4) * z;
    ctx.save(); ctx.translate(p.x, p.y - bounce); ctx.scale(dir * z, z);
    // wheels
    for (const [wx, wr] of [[-24, 13], [22, 10]]) {
      ctx.save(); ctx.translate(wx, -wr + 2); ctx.rotate(cart.wheelSpin);
      ctx.fillStyle = '#5a3d28'; ctx.beginPath(); ctx.arc(0, 0, wr, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc(0, 0, wr * 0.72, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8c6a3f'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * wr * 0.72, Math.sin(a) * wr * 0.72); ctx.stroke(); }
      ctx.fillStyle = '#c95f4a'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, 7); ctx.fill();
      ctx.restore();
    }
    // hull
    ctx.fillStyle = '#a97c50';
    ctx.beginPath(); ctx.moveTo(-36, -16); ctx.lineTo(34, -16); ctx.quadraticCurveTo(44, -26, 40, -34);
    ctx.lineTo(-30, -34); ctx.quadraticCurveTo(-40, -26, -36, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c6238'; ctx.fillRect(-34, -36, 72, 6);
    ctx.fillStyle = '#c95f4a'; ctx.fillRect(-34, -24, 72, 5);
    // rolled maps + crate cargo
    ctx.fillStyle = '#f3e3c2';
    for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-24 + i * 7, -42); ctx.rotate(0.5); ctx.fillRect(-3, -12, 6, 24); ctx.restore(); }
    ctx.fillStyle = '#7a9e57'; ctx.fillRect(14, -48, 17, 14);
    ctx.strokeStyle = '#5a7a42'; ctx.lineWidth = 2; ctx.strokeRect(14, -48, 17, 14);
    // mast + billowing sail with the red kite emblem
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2, -34); ctx.lineTo(-2, -118); ctx.stroke();
    const billow = 14 + Math.sin(state.time * 3.2) * 4 + cart.speed * 2.2;
    const sail = ctx.createLinearGradient(-2, -118, 58, -40);
    sail.addColorStop(0, '#fff8e6'); sail.addColorStop(1, '#f2ddae');
    ctx.fillStyle = sail;
    ctx.beginPath();
    ctx.moveTo(-2, -118);
    ctx.quadraticCurveTo(30 + billow, -92, 56, -44);
    ctx.quadraticCurveTo(26, -52, -2, -46);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,106,63,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#d94f5e'; // kite emblem
    ctx.save(); ctx.translate(24, -82); ctx.rotate(0.18);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 0); ctx.lineTo(0, 20); ctx.lineTo(-12, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d94f5e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(6, 30, -2, 38); ctx.stroke();
    ctx.restore();
    // pennant
    const wave = Math.sin(state.time * 6) * 4;
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.moveTo(-2, -118); ctx.quadraticCurveTo(14, -114 + wave, 28, -108 + wave);
    ctx.quadraticCurveTo(13, -106 + wave, -2, -104); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (driver) {
      drawPerson({ x: p.x - dir * 8 * z, y: p.y - 26 * z - bounce }, z * 0.92, {
        coat: '#2e7d8c', hat: '#e8a34c', scarf: '#d94f5e', walkPhase: 0, moving: false,
        swimming: false, time: state.time, facing: dir,
      });
    }
  }

  function drawBeacon(L, P, z, state) {
    const p = P(L.x + 0.5, L.y + 0.5, groundZ(L.x + 0.5, L.y + 0.5));
    if (p.x < -80 || p.x > W + 80) return;
    const isTarget = state.target?.id === L.id;
    const hasPage = L.page && state.quest.stage >= 1 && !state.quest.pages.has(L.id);
    if (!hasPage && !isTarget) return;
    const topY = Math.max(64, p.y - 330 * z);
    const grad = ctx.createLinearGradient(0, topY, 0, p.y);
    const col = isTarget ? '255,205,80' : '255,233,168';
    grad.addColorStop(0, `rgba(${col},0)`);
    grad.addColorStop(0.75, `rgba(${col},${isTarget ? 0.34 : 0.18})`);
    grad.addColorStop(1, `rgba(${col},0.05)`);
    ctx.fillStyle = grad;
    const wdt = (isTarget ? 17 : 12) * z * (1 + Math.sin(state.time * 2.6) * 0.14);
    ctx.beginPath();
    ctx.moveTo(p.x - wdt, p.y); ctx.lineTo(p.x - wdt * 0.4, topY);
    ctx.lineTo(p.x + wdt * 0.4, topY); ctx.lineTo(p.x + wdt, p.y);
    ctx.closePath(); ctx.fill();
    // floating page at the beacon's foot
    if (hasPage) {
      const fy = p.y - 58 * z + Math.sin(state.time * 2.2) * 6 * z; const fx = p.x + 40 * z;
      const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 46 * z);
      glow.addColorStop(0, 'rgba(255,233,168,0.85)'); glow.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(fx, fy, 46 * z, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.sin(state.time * 1.8) * 0.16); ctx.scale(z, z);
      ctx.fillStyle = '#fff6da'; ctx.fillRect(-13, -17, 26, 34);
      ctx.strokeStyle = '#c9a24c'; ctx.lineWidth = 2.4; ctx.strokeRect(-13, -17, 26, 34);
      ctx.strokeStyle = '#8c6a3f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(0, -13, 8, -6);
      ctx.moveTo(-8, 1); ctx.quadraticCurveTo(1, -3, 8, 3);
      ctx.moveTo(-8, 10); ctx.lineTo(5, 10); ctx.stroke();
      ctx.fillStyle = '#d94f5e'; ctx.beginPath(); ctx.arc(6, -11, 3.4, 0, 7); ctx.fill();
      ctx.restore();
    }
  }

  function drawLabel(L, P, z, state) {
    const p = P(L.x + 0.5, L.y + 0.5, groundZ(L.x + 0.5, L.y + 0.5));
    const dist = Math.hypot(L.x - state.player.x, L.y - state.player.y);
    if (dist > 30 || p.x < -60 || p.x > W + 60 || p.y < -40) return;
    const lift = { observatory: 150, windmill: 150, bell: 152, sundial: 96, crystal: 92, skybridge: 84, shrine: 104, tumbletown: 96 }[L.id] || 90;
    const y = p.y - lift * z;
    ctx.font = `700 ${Math.max(13, 15 * z)}px system-ui, sans-serif`;
    const text = `${L.icon} ${L.name}`;
    const tw = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(18,32,48,0.72)';
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, y - 15, tw, 27, 13); ctx.fill();
    ctx.strokeStyle = L.hue; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#fff8e6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, p.x, y - 1);
  }

  function draw(state) {
    const sky = skyAt(state.dayT);
    state.dusk = sky.alpha > 0.05 ? Math.min(1, sky.alpha * 3.2) : 0;
    drawSky(state, sky);
    const P = projector(state.cam);
    const z = state.cam.zoom;
    drawTerrain(state, P);
    for (const L of LANDMARKS) drawBeacon(L, P, z, state);

    // Painter's order: everything standing on the ground, by x+y.
    const items = [];
    for (const prop of world.props) items.push({ s: prop.x + prop.y, draw: () => drawProp(prop, P, z, state) });
    for (const house of world.houses) items.push({ s: house.x + house.y + 0.4, draw: () => drawProp(house, P, z, state) });
    for (const L of LANDMARKS) items.push({ s: L.x + L.y + 0.6, draw: () => drawLandmark(L, P, z, state) });
    for (const mote of world.motes) {
      if (mote.taken) continue;
      items.push({ s: mote.x + mote.y, draw: () => {
        const p = P(mote.x, mote.y, groundZ(mote.x, mote.y));
        if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) return;
        const fy = p.y - 26 * z + Math.sin(state.time * 3 + mote.x * 2) * 5 * z;
        const glow = ctx.createRadialGradient(p.x, fy, 1, p.x, fy, 20 * z);
        glow.addColorStop(0, 'rgba(160,240,255,0.95)'); glow.addColorStop(1, 'rgba(160,240,255,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, fy, 20 * z, 0, 7); ctx.fill();
        ctx.fillStyle = '#e8fbff';
        ctx.save(); ctx.translate(p.x, fy); ctx.rotate(state.time * 2.4 + mote.x);
        ctx.beginPath(); ctx.moveTo(0, -8 * z); ctx.lineTo(3 * z, 0); ctx.lineTo(0, 8 * z); ctx.lineTo(-3 * z, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      } });
    }
    for (const npc of state.npcs) {
      items.push({ s: npc.x + npc.y + 0.2, draw: () => {
        const p = P(npc.x, npc.y, groundZ(npc.x, npc.y));
        if (p.x < -80 || p.x > W + 80 || p.y < -120 || p.y > H + 60) return;
        drawPerson(p, z, { coat: npc.coat, hat: npc.hat, scarf: null, walkPhase: npc.walkPhase,
          moving: npc.moving, swimming: false, time: state.time + npc.x, facing: npc.facing });
        if (Math.hypot(npc.x - state.player.x, npc.y - state.player.y) < 7) {
          ctx.font = `700 ${Math.max(12, 13.5 * z)}px system-ui, sans-serif`;
          const tw = ctx.measureText(npc.name).width + 16;
          ctx.fillStyle = 'rgba(18,32,48,0.68)';
          ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - 92 * z, tw, 22, 11); ctx.fill();
          ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(npc.name, p.x, p.y - 92 * z + 11);
        }
      } });
    }
    items.push({ s: state.cart.x + state.cart.y + 0.3, draw: () => {
      const p = P(state.cart.x, state.cart.y, groundZ(state.cart.x, state.cart.y));
      drawCart(p, z, state.cart, state, state.driving);
    } });
    if (!state.driving) {
      items.push({ s: state.player.x + state.player.y + 0.35, draw: () => {
        const p = P(state.player.x, state.player.y, groundZ(state.player.x, state.player.y));
        drawPerson(p, z, { coat: '#2e7d8c', hat: '#e8a34c', scarf: '#d94f5e',
          walkPhase: state.player.walkPhase, moving: state.player.moving,
          swimming: state.player.swimming, time: state.time, facing: state.player.facing });
        // destination marker for click-to-walk
        if (state.player.dest) {
          const d = P(state.player.dest.x, state.player.dest.y, groundZ(state.player.dest.x, state.player.dest.y));
          ctx.strokeStyle = 'rgba(255,233,168,0.9)'; ctx.lineWidth = 2.6;
          const r = (10 + Math.sin(state.time * 6) * 3) * z;
          ctx.beginPath(); ctx.ellipse(d.x, d.y, r, r * 0.5, 0, 0, 7); ctx.stroke();
        }
      } });
    }
    items.sort((a, b) => a.s - b.s);
    for (const item of items) item.draw();

    // Particles (dust, sparkles, splash, confetti kites)
    for (const pt of state.particles) {
      const p = P(pt.x, pt.y, groundZ(pt.x, pt.y) + pt.z);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, pt.size * z, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (!state.showMap) for (const L of LANDMARKS) drawLabel(L, P, z, state);

    if (sky.alpha > 0.01) { ctx.fillStyle = sky.tint; ctx.globalAlpha = sky.alpha; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vig.addColorStop(0, 'rgba(10,20,35,0)'); vig.addColorStop(1, 'rgba(10,20,35,0.34)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  }

  return { draw, projector, size: () => ({ W, H }), groundZ };
}
