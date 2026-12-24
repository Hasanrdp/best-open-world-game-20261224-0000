// HUD: the map that matches the world (minimap + full Atlas), the gold route,
// quest panel, compass, dialogue, toasts and the title / victory cards.
// If a screenshot shows only this layer, it should still read as an open world.

import { WORLD_W, WORLD_H, LANDMARKS, ROAD, ROAD_SOUTH, ROAD_EAST, ROAD_WEST, CONTROLS } from './config.js';
import { BIOME } from './world.js';
import { stageText, pagesLeft } from './quests.js';

const MAP_COLORS = {
  [BIOME.MEADOW]: '#69b45e', [BIOME.PINE]: '#35794a', [BIOME.SNOW]: '#eef4fb',
  [BIOME.SAND]: '#e8c47c', [BIOME.SALT]: '#b9a8c9', [BIOME.BEACH]: '#eed9a4',
  [BIOME.WATER]: '#2e8fb8', [BIOME.ROAD]: '#d9b878', [BIOME.PLAZA]: '#cdb488',
  [BIOME.CLIFF]: '#8d8578', [BIOME.TERRACE]: '#a8bf5a',
};

export function createHud(canvas, world) {
  const ctx = canvas.getContext('2d');
  // Prerender the continent once from the same biome grid the ground uses.
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = WORLD_W; mapCanvas.height = WORLD_H;
  const mctx = mapCanvas.getContext('2d');
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    mctx.fillStyle = MAP_COLORS[world.biomes[y * WORLD_W + x]];
    mctx.fillRect(x, y, 1, 1);
  }

  function panel(x, y, w, h, r = 14) {
    ctx.fillStyle = 'rgba(16,30,46,0.82)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,168,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  function text(str, x, y, size, color = '#fff8e6', weight = 700, align = 'left') {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawMapImage(x, y, size, state, labels) {
    const k = size / WORLD_W;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mapCanvas, x, y, size, size);
    // the road network, inked in
    ctx.strokeStyle = 'rgba(255,246,220,0.85)'; ctx.lineWidth = Math.max(1.4, size / 190);
    ctx.setLineDash([]);
    for (const line of [ROAD, ROAD_SOUTH, ROAD_EAST, ROAD_WEST]) {
      ctx.beginPath();
      line.forEach(([lx, ly], i) => i ? ctx.lineTo(x + lx * k, y + ly * k) : ctx.moveTo(x + lx * k, y + ly * k));
      ctx.stroke();
    }
    // gold route from the player to the current task
    if (state.target) {
      ctx.strokeStyle = '#ffd24c'; ctx.lineWidth = Math.max(2.2, size / 130);
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -state.time * 26;
      ctx.beginPath();
      ctx.moveTo(x + state.player.x * k, y + state.player.y * k);
      ctx.lineTo(x + state.target.x * k, y + state.target.y * k);
      ctx.stroke(); ctx.setLineDash([]);
      const pulse = 8 + Math.sin(state.time * 4) * 3;
      ctx.strokeStyle = '#ffd24c'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(x + state.target.x * k, y + state.target.y * k, pulse + size / 60, 0, 7); ctx.stroke();
    }
    // landmarks
    for (const L of LANDMARKS) {
      const lx = x + L.x * k, ly = y + L.y * k;
      const known = state.quest.discovered.has(L.id) || labels;
      ctx.fillStyle = 'rgba(16,30,46,0.85)';
      ctx.beginPath(); ctx.arc(lx, ly, labels ? 13 : 8.5, 0, 7); ctx.fill();
      ctx.strokeStyle = L.hue; ctx.lineWidth = 2; ctx.stroke();
      text(known ? L.icon : '?', lx, ly + 0.5, labels ? 15 : 11, L.hue, 800, 'center');
      if (L.page && state.quest.pages.has(L.id)) {
        ctx.fillStyle = '#7ee787'; ctx.beginPath(); ctx.arc(lx + 10, ly - 10, 5.5, 0, 7); ctx.fill();
        text('✓', lx + 10, ly - 9.5, 9, '#12351c', 900, 'center');
      }
      if (labels) {
        ctx.font = '700 14.5px system-ui, sans-serif';
        const tw = ctx.measureText(L.name).width;
        const flip = lx + tw + 26 > x + size;
        ctx.fillStyle = 'rgba(16,30,46,0.78)';
        ctx.beginPath(); ctx.roundRect(flip ? lx - tw - 24 : lx + 15, ly - 11, tw + 12, 22, 8); ctx.fill();
        text(L.name, flip ? lx - 18 : lx + 21, ly + 0.5, 14.5, '#fff8e6', 700, flip ? 'right' : 'left');
      }
    }
    // cart + player arrow
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x + state.cart.x * k, y + state.cart.y * k, 3.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d94f5e'; ctx.lineWidth = 1.8; ctx.stroke();
    const px = x + state.player.x * k, py = y + state.player.y * k;
    ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.mapAngle);
    ctx.fillStyle = '#ffd24c'; ctx.strokeStyle = '#7a5510'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6.5, 7); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,233,168,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.stroke();
  }

  function drawMinimap(W, state) {
    const size = 196, x = W - size - 18, y = 18;
    panel(x - 8, y - 8, size + 16, size + 44, 16);
    drawMapImage(x, y, size, state, false);
    ctx.fillStyle = 'rgba(16,30,46,0.9)';
    ctx.beginPath(); ctx.arc(x + size / 2, y + 13, 11, 0, 7); ctx.fill();
    text('N ↑', x + size / 2, y + 13.5, 12.5, '#ffd24c', 900, 'center');
    const target = state.target;
    const dist = target ? Math.round(Math.hypot(target.x - state.player.x, target.y - state.player.y) * 10) : 0;
    text(target ? `➤ ${target.name} · ${dist} m` : '➤ Atlas whole — free roam',
      x + size / 2, y + size + 20, 14.5, '#ffe9a8', 800, 'center');
  }

  function drawQuestPanel(state) {
    const { title, task } = stageText(state.quest);
    panel(18, 18, 392, 118, 16);
    text('🪁 KITEFALL ATLAS', 38, 42, 21, '#ffd24c', 900);
    text(title.toUpperCase(), 38, 70, 14, '#9fd8ff', 800);
    // wrap the task over at most two lines
    ctx.font = '600 15.5px system-ui, sans-serif';
    const words = task.split(' '); let line = '', ly = 94;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 352 && line) {
        text(line.trim(), 38, ly, 15.5, '#fff8e6', 600); line = ''; ly += 20;
      }
      line += word + ' ';
    }
    if (line.trim()) text(line.trim(), 38, ly, 15.5, '#fff8e6', 600);
    // five page pips under the panel
    for (let i = 0; i < 5; i++) {
      const L = LANDMARKS.filter((l) => l.page)[i];
      const got = state.quest.pages.has(L.id);
      ctx.fillStyle = got ? '#ffe9a8' : 'rgba(16,30,46,0.75)';
      ctx.strokeStyle = got ? '#ffd24c' : 'rgba(255,233,168,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(18 + i * 44, 146, 36, 44, 6); ctx.fill(); ctx.stroke();
      text(got ? '✓' : L.icon, 36 + i * 44, 169, 17, got ? '#7a5510' : L.hue, 900, 'center');
    }
    text(`✦ ${state.motes} wind motes   ·   charted ${state.quest.discovered.size}/8`,
      18, 210, 14.5, 'rgba(255,248,230,0.92)', 700);
  }

  function drawCompass(W, state) {
    const w = 320, x = W / 2 - w / 2, y = 18;
    panel(x, y, w, 40, 20);
    // Bearings in screen space: north is screen-up (world -x,-y), east is
    // screen right-down (world +x). A world vector (vx,vy) lands on screen
    // as (vx-vy, (vx+vy)/2) under the isometric projection.
    const bearing = (vx, vy) => Math.atan2((vx + vy) / 2, vx - vy);
    const p = state.player;
    const heading = (p.vx || p.vy) ? bearing(p.vx, p.vy) : -Math.PI / 2;
    const dirs = [['N', -Math.PI / 2], ['NE', -Math.PI / 4], ['E', Math.atan2(0.5, 1)],
      ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', Math.PI * 0.75],
      ['W', Math.atan2(-0.5, -1)], ['NW', -Math.PI * 0.75]];
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    for (const [label, at] of dirs) {
      const rel = wrap(at - heading);
      if (Math.abs(rel) > 1.25) continue;
      const px = W / 2 + (rel / 1.25) * (w / 2 - 26);
      text(label, px, y + 21, label.length === 1 ? 17 : 13.5,
        label === 'N' ? '#ffd24c' : '#d8e6ee', 900, 'center');
    }
    ctx.fillStyle = '#ffd24c';
    ctx.beginPath(); ctx.moveTo(W / 2 - 6, y + 3); ctx.lineTo(W / 2 + 6, y + 3); ctx.lineTo(W / 2, y + 12); ctx.closePath(); ctx.fill();
    if (state.target) {
      const rel = wrap(bearing(state.target.x - p.x, state.target.y - p.y) - heading);
      const px = W / 2 + Math.max(-1, Math.min(1, rel / 1.25)) * (w / 2 - 26);
      text('◆', px, y + 21, 14, '#ffd24c', 900, 'center');
    }
    const hour = Math.floor(state.dayT * 24), minute = Math.floor((state.dayT * 24 - hour) * 60);
    panel(x + w + 10, y, 74, 40, 20);
    text(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      x + w + 47, y + 21, 15, '#ffe9a8', 800, 'center');
  }

  function drawBottom(W, H, state) {
    // stamina / cart speed
    const bw = 230, bx = 18, by = H - 46;
    panel(bx - 6, by - 12, bw + 150, 42, 12);
    text(state.driving ? '⛵ GALE CART' : '👣 ON FOOT', bx + 4, by + 9, 14.5, '#ffe9a8', 900);
    const frac = state.driving ? Math.min(1, state.cart.speed / 13) : state.player.stamina;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(bx + 118, by + 1, bw - 60, 15, 7); ctx.fill();
    ctx.fillStyle = state.driving ? '#6ee7d8' : '#7ee787';
    if (frac > 0.02) { ctx.beginPath(); ctx.roundRect(bx + 118, by + 1, (bw - 60) * frac, 15, 7); ctx.fill(); }
    text(state.driving ? `${Math.round(state.cart.speed * 3.6)} km/h` : (state.player.swimming ? 'swimming' : 'stamina'),
      bx + 118 + (bw - 60) / 2, by + 9, 12, '#12351c', 800, 'center');
    ctx.font = '600 13.5px system-ui, sans-serif';
    const hint = 'WASD move · E interact · SHIFT sprint/gust · click to go · M map · H help';
    const hw = ctx.measureText(hint).width + 30;
    panel(W - hw - 12, H - 44, hw, 34, 17);
    text(hint, W - 27, H - 26, 13.5, 'rgba(255,248,230,0.92)', 600, 'right');
    if (state.prompt) {
      ctx.font = '800 17px system-ui, sans-serif';
      const tw = ctx.measureText(state.prompt).width + 44;
      panel(W / 2 - tw / 2, H - 104, tw, 46, 23);
      text(state.prompt, W / 2, H - 80, 17, '#ffe9a8', 800, 'center');
    }
  }

  function drawDialogue(W, H, state) {
    if (!state.dialogue) return;
    const w = Math.min(680, W - 80), x = W / 2 - w / 2, y = H - 212;
    panel(x, y, w, 96, 16);
    text(`${state.dialogue.name} — ${state.dialogue.role}`, x + 24, y + 26, 16, '#ffd24c', 900);
    text(state.dialogue.lines[state.dialogue.idx], x + 24, y + 56, 16.5, '#fff8e6', 600);
    text('E ▸', x + w - 34, y + 78, 14, '#9fd8ff', 800, 'center');
  }

  function drawToast(W, state) {
    if (!state.toast || state.time > state.toast.until) return;
    const shownFor = state.time - (state.toast.shownAt ?? 0);
    const left = state.toast.until - state.time;
    ctx.globalAlpha = Math.max(0, Math.min(1, shownFor / 0.35, left / 0.5));
    ctx.font = '900 25px system-ui, sans-serif';
    let tw = ctx.measureText(state.toast.text).width + 64;
    if (state.toast.sub) {
      ctx.font = '600 14.5px system-ui, sans-serif';
      tw = Math.max(tw, ctx.measureText(state.toast.sub).width + 56);
    }
    panel(W / 2 - tw / 2, 76, tw, 58, 16);
    text(state.toast.text, W / 2, 100, 25, '#ffe9a8', 900, 'center');
    if (state.toast.sub) text(state.toast.sub, W / 2, 122, 14.5, '#d8e6ee', 600, 'center');
    ctx.globalAlpha = 1;
  }

  function drawFullMap(W, H, state) {
    ctx.fillStyle = 'rgba(10,20,35,0.72)'; ctx.fillRect(0, 0, W, H);
    const size = Math.min(H - 150, W - 430);
    const x = 56, y = (H - size) / 2 + 18;
    text('THE KITEFALL ATLAS', x + size / 2, y - 34, 30, '#ffd24c', 900, 'center');
    drawMapImage(x, y, size, state, true);
    const lx = x + size + 44;
    panel(lx - 18, y - 6, 330, size + 12, 16);
    text('CHART OF THE CONTINENT', lx, y + 30, 17, '#9fd8ff', 900);
    const rows = [
      ['#69b45e', 'Meadow of Tumbletown'], ['#35794a', 'Pine highlands'], ['#eef4fb', 'Observatory snows'],
      ['#e8c47c', 'Sundial dunes'], ['#b9a8c9', 'Crystal salt flats'], ['#2e8fb8', 'Lagoon & Glass River'],
      ['#ffd24c', 'Gold route — your task'], ['#d9b878', 'The old road'],
    ];
    rows.forEach(([color, label], i) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.roundRect(lx, y + 58 + i * 34, 22, 22, 6); ctx.fill();
      text(label, lx + 34, y + 70 + i * 34, 15.5, '#fff8e6', 600);
    });
    const { title, task } = stageText(state.quest);
    text(title.toUpperCase(), lx, y + 58 + rows.length * 34 + 16, 15, '#ffd24c', 900);
    ctx.font = '600 14.5px system-ui, sans-serif';
    const words = task.split(' '); let line = '', ly = y + 58 + rows.length * 34 + 42;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 292 && line) { text(line.trim(), lx, ly, 14.5, '#d8e6ee', 600); line = ''; ly += 20; }
      line += word + ' ';
    }
    if (line.trim()) text(line.trim(), lx, ly, 14.5, '#d8e6ee', 600);
    text(`Pages ${state.quest.pages.size}/5 · Motes ${state.motes}/24 · Charted ${state.quest.discovered.size}/8`,
      lx, y + size - 22, 15, '#ffe9a8', 800);
    text('M / ESC — close the Atlas', W / 2, H - 30, 15, 'rgba(255,248,230,0.9)', 700, 'center');
  }

  function drawTitle(W, H, state) {
    ctx.fillStyle = 'rgba(10,20,35,0.42)'; ctx.fillRect(0, 0, W, H);
    const w = 600, x = W / 2 - w / 2, y = H / 2 - 252;
    panel(x, y, w, 504, 22);
    text('🪁', W / 2, y + 62, 52, '#ffd24c', 900, 'center');
    text('KITEFALL ATLAS', W / 2, y + 122, 47, '#ffd24c', 900, 'center');
    text('Chart the wind that fell', W / 2, y + 160, 20, '#9fd8ff', 700, 'center');
    const blurb = [
      'A gale tore the Atlas into five pages and scattered them',
      'to five beacons: a glass observatory, windmill terraces,',
      'a crystal hollow, a sunken bell and a great sundial.',
      'Cross the continent on foot or by sail-cart, follow the',
      'gold route, and lay the pages on the sundial at dusk.',
    ];
    blurb.forEach((line, i) => text(line, W / 2, y + 200 + i * 25, 16.5, '#fff8e6', 600, 'center'));
    CONTROLS.forEach(([key, what], i) => {
      text(key, W / 2 - 24, y + 346 + i * 24, 14.5, '#ffd24c', 800, 'right');
      text(what, W / 2 + 6, y + 346 + i * 24, 14.5, '#d8e6ee', 600, 'left');
    });
    const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
    ctx.globalAlpha = pulse;
    text('— press ENTER or click to set out —', W / 2, y + 478, 18, '#7ee787', 900, 'center');
    ctx.globalAlpha = 1;
  }

  function drawVictory(W, H, state) {
    ctx.fillStyle = 'rgba(20,16,40,0.45)'; ctx.fillRect(0, 0, W, H);
    const w = 620, x = W / 2 - w / 2, y = H / 2 - 196;
    panel(x, y, w, 392, 22);
    text('☀', W / 2, y + 58, 50, '#ffd24c', 900, 'center');
    text('THE ATLAS IS WHOLE', W / 2, y + 116, 40, '#ffd24c', 900, 'center');
    text('Five pages on the sundial, and the wind reads the map again.', W / 2, y + 152, 16.5, '#d8e6ee', 600, 'center');
    const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
    const stats = [
      ['Atlas pages', '5 / 5'], ['Landmarks charted', `${state.quest.discovered.size} / 8`],
      ['Wind motes gathered', `${state.motes} / 24`],
      ['Journey time', `${mins}:${String(secs).padStart(2, '0')}`],
      ['Distance travelled', `${(state.distance * 10 / 1000).toFixed(2)} km`],
    ];
    stats.forEach(([k, v], i) => {
      text(k, W / 2 - 30, y + 196 + i * 30, 16, '#d8e6ee', 600, 'right');
      text(v, W / 2 + 6, y + 196 + i * 30, 16, '#ffe9a8', 900, 'left');
    });
    text('ENTER — keep roaming      R — chart it again', W / 2, y + 362, 16, '#7ee787', 800, 'center');
  }

  function draw(state) {
    const W = window.innerWidth, H = window.innerHeight;
    if (state.showMap) { drawFullMap(W, H, state); return; }
    drawQuestPanel(state);
    drawMinimap(W, state);
    drawCompass(W, state);
    drawBottom(W, H, state);
    drawToast(W, state);
    drawDialogue(W, H, state);
    if (state.mode === 'title') drawTitle(W, H, state);
    if (state.mode === 'victory') drawVictory(W, H, state);
    if (state.paused && state.mode === 'play') {
      ctx.fillStyle = 'rgba(10,20,35,0.55)'; ctx.fillRect(0, 0, W, H);
      text('⏸ PAUSED — P to resume', W / 2, H / 2, 34, '#ffe9a8', 900, 'center');
    }
    if (state.showHelp && state.mode === 'play') {
      const w = 520, x = W / 2 - w / 2, y = H / 2 - 190;
      panel(x, y, w, 380, 20);
      text('HOW TO CHART THE WIND', W / 2, y + 42, 24, '#ffd24c', 900, 'center');
      CONTROLS.forEach(([key, what], i) => {
        text(key, W / 2 - 24, y + 92 + i * 32, 16, '#ffd24c', 800, 'right');
        text(what, W / 2 + 6, y + 92 + i * 32, 16, '#fff8e6', 600, 'left');
      });
      text('Follow the gold route on the minimap. Pages glow at beacons.', W / 2, y + 330, 15, '#9fd8ff', 600, 'center');
    }
  }

  return { draw };
}
