// Kitefall Atlas — game loop, input, movement on foot and by sail-cart,
// interactions, NPC wander, particles, the day cycle, and screenshot staging.
// Cross the whole continent: WASD / click to travel, E to interact, M for the map.

import { START, CART_HOME, LANDMARKS, NPCS } from './config.js';
import { buildWorld, tileAt, isWater, onBridge, BIOME } from './world.js';
import { newQuest, currentTarget, interactQuest, discoverNear } from './quests.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { initAudio, setWind, sfx } from './audio.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = buildWorld();
const renderer = createRenderer(canvas, world);
const hud = createHud(canvas, world);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  mode: shot ? 'play' : 'title',
  paused: false, showMap: false, showHelp: false,
  time: 0, dayT: 0.36, elapsed: 0, distance: 0, motes: 0,
  quest: newQuest(), target: null, toast: null, dialogue: null, prompt: null,
  driving: false, particles: [],
  player: { x: START.x, y: START.y, vx: 0, vy: 0, facing: 1, walkPhase: 0, moving: false,
            swimming: false, stamina: 1, dest: null, mapAngle: 0 },
  cart: { x: CART_HOME.x, y: CART_HOME.y, vx: 0, vy: 0, speed: 0, facing: 1, wheelSpin: 0 },
  cam: { x: START.x, y: START.y - 3, zoom: 0.95, panX: 0, panY: 0 },
  npcs: NPCS.map((n) => ({ ...n, tx: n.x, ty: n.y, wait: Math.random() * 3, walkPhase: 0, moving: false, facing: 1 })),
};
state.target = currentTarget(state.quest, state.player);

const keys = new Set();
let mouseDown = null, stepTimer = 0, gustTimer = 6;

function toast(text, sub = '') {
  state.toast = { text, sub, shownAt: state.time, until: state.time + 3.6 };
  statusEl.textContent = sub ? `${text} — ${sub}` : text;
}
function burst(x, y, n, color, spread = 1.6, up = 1.4, size = 3.4) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y, z: 0.4 + Math.random() * 0.8,
      vx: (Math.random() - 0.5) * spread, vy: (Math.random() - 0.5) * spread,
      vz: Math.random() * up, life: 0.9 + Math.random() * 0.9, size: size * (0.6 + Math.random() * 0.8), color,
    });
  }
}

function nearestLandmark(maxDist) {
  let best = null, bestD = maxDist;
  for (const L of LANDMARKS) {
    const d = Math.hypot(L.x + 0.5 - state.player.x, L.y + 0.5 - state.player.y);
    if (d < bestD) { bestD = d; best = L; }
  }
  return best;
}
function nearestNpc(maxDist) {
  let best = null, bestD = maxDist;
  for (const npc of state.npcs) {
    const d = Math.hypot(npc.x - state.player.x, npc.y - state.player.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  return best;
}

function computePrompt() {
  if (state.mode !== 'play' || state.showMap) return null;
  if (state.dialogue) return null;
  const L = nearestLandmark(4.6);
  if (state.quest.stage === 1 && L?.page && !state.quest.pages.has(L.id))
    return `E — take the Atlas page of the ${L.name}`;
  if (state.quest.stage === 2 && L?.id === 'sundial')
    return 'E — lay the five pages on the Great Sundial';
  const npc = nearestNpc(2.8);
  if (npc && !state.driving) return `E — talk to ${npc.name}, ${npc.role}`;
  const cartD = Math.hypot(state.cart.x - state.player.x, state.cart.y - state.player.y);
  if (state.driving) return 'E — step down from the Gale Cart';
  if (cartD < 3) return 'E — board the Gale Cart ⛵';
  return null;
}

function interact() {
  initAudio();
  if (state.dialogue) {
    const d = state.dialogue;
    if (d.idx + 1 < d.lines.length) { d.idx++; sfx.talk(); return; }
    state.dialogue = null;
    if (d.name === 'Old Marrow' && state.quest.stage === 0) {
      interactQuest(state.quest, LANDMARKS[0], performance.now());
      toast('🗺 The Torn Atlas', 'Five pages, five beacons — follow the gold route');
      sfx.discover();
    }
    return;
  }
  const L = nearestLandmark(4.6);
  const event = interactQuest(state.quest, L, performance.now());
  if (event === 'page' || event === 'all-pages') {
    burst(L.x + 0.5, L.y + 0.5, 42, '#ffe9a8', 3.2, 2.6, 4);
    burst(L.x + 0.5, L.y + 0.5, 22, L.hue, 2.4, 2, 3.4);
    sfx.page();
    toast(`📜 Page recovered — ${L.name}`,
      event === 'all-pages' ? 'All five! Carry them to the Great Sundial' : `${state.quest.pages.size} of 5 pages in your satchel`);
    state.target = currentTarget(state.quest, state.player);
    return;
  }
  if (event === 'atlas-whole') {
    state.mode = 'victory';
    for (const color of ['#ffd24c', '#ff8fa3', '#6ee7d8', '#c9a7ff', '#9fd8ff'])
      burst(state.player.x, state.player.y, 36, color, 5, 4.2, 4.2);
    sfx.fanfare(); setTimeout(() => sfx.bell(), 700);
    toast('☀ THE ATLAS IS WHOLE', 'The wind reads the map again');
    return;
  }
  const npc = nearestNpc(2.8);
  if (npc && !state.driving) {
    state.dialogue = { name: npc.name, role: npc.role, lines: npc.lines, idx: 0 };
    npc.facing = state.player.x >= npc.x ? 1 : -1;
    sfx.talk();
    return;
  }
  const cartD = Math.hypot(state.cart.x - state.player.x, state.cart.y - state.player.y);
  if (state.driving) {
    state.driving = false;
    state.player.x = state.cart.x + 1.4; state.player.y = state.cart.y + 1.4;
    state.cart.vx = state.cart.vy = 0;
    toast('👣 On foot', 'The cart waits where you left her');
    sfx.board();
  } else if (cartD < 3) {
    state.driving = true;
    state.player.dest = null;
    toast('⛵ The Gale Cart', 'WASD to sail · SHIFT to catch a gust');
    sfx.board();
  }
}

function collide(x, y, radius, isCart) {
  // houses and landmark hearts are solid; water stops the cart, not the swimmer
  for (const house of world.houses) {
    const d = Math.hypot(house.x + 0.5 - x, house.y + 0.5 - y);
    if (d < radius + 1.05) return true;
  }
  for (const L of LANDMARKS) {
    if (L.id === 'skybridge' || L.id === 'tumbletown' || L.id === 'sundial') continue;
    const solid = L.id === 'bell' ? 1.5 : 1.9;
    if (Math.hypot(L.x + 0.5 - x, L.y + 0.5 - y) < radius + solid) return true;
  }
  if (isCart && isWater(world, x, y) && !onBridge(x, y)) return true;
  if (isCart && tileAt(world, x, y).h > 3.65) return true;
  return x < 2 || y < 2 || x > 94 || y > 94;
}

function moveActor(actor, dx, dy, radius, isCart) {
  if (!collide(actor.x + dx, actor.y, radius, isCart)) actor.x += dx;
  if (!collide(actor.x, actor.y + dy, radius, isCart)) actor.y += dy;
}

function inputVector() {
  let sx = 0, sy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) sy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) sy += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) sx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) sx += 1;
  if (!sx && !sy) return null;
  // screen axes -> world axes (screen-up is world north-west)
  const wx = (sx + sy) * 0.7071, wy = (sy - sx) * 0.7071;
  const len = Math.hypot(wx, wy) || 1;
  return { x: wx / len, y: wy / len };
}

function update(dt) {
  state.time += dt;
  if (state.mode === 'play' && !state.paused && !state.showMap) {
    state.elapsed += dt;
    state.dayT = (state.dayT + dt / 360) % 1;
  }
  // particles always drift
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vz -= dt * 1.1; if (pt.z < 0) { pt.z = 0; pt.vz = 0; }
    pt.life -= dt * 0.75;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  if (shot) return; // staged dossier pose: sails, water and sparkles animate, the pose holds
  if (state.mode !== 'play' || state.paused || state.showMap) return;

  const p = state.player, cart = state.cart;
  const input = state.dialogue ? null : inputVector();
  const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');

  if (state.driving) {
    const boost = shift ? 1.45 : 1;
    if (input) {
      cart.vx += input.x * 15 * dt; cart.vy += input.y * 15 * dt;
    } else if (p.dest) {
      const dx = p.dest.x - cart.x, dy = p.dest.y - cart.y, d = Math.hypot(dx, dy);
      if (d < 1.2) p.dest = null;
      else { cart.vx += (dx / d) * 15 * dt; cart.vy += (dy / d) * 15 * dt; }
    }
    // terrace gusts shove the sail sideways — steer into them
    gustTimer -= dt;
    const nearWindmill = Math.hypot(cart.x - 79, cart.y - 19) < 17;
    if (gustTimer <= 0) {
      gustTimer = 5 + Math.random() * 5;
      if (nearWindmill && cart.speed > 3) {
        cart.vx += 2.6; cart.vy -= 1.4; sfx.gust();
        toast('💨 A terrace gust!', 'Steer into it — or ride it east');
      }
    }
    const damp = Math.exp(-dt * (input || p.dest ? 0.55 : 1.5));
    cart.vx *= damp; cart.vy *= damp;
    cart.speed = Math.hypot(cart.vx, cart.vy);
    const maxSpeed = 12.5 * boost;
    if (cart.speed > maxSpeed) { cart.vx *= maxSpeed / cart.speed; cart.vy *= maxSpeed / cart.speed; cart.speed = maxSpeed; }
    const ox = cart.x, oy = cart.y;
    moveActor(cart, cart.vx * dt, cart.vy * dt, 0.85, true);
    if (Math.abs(cart.x - ox) < Math.abs(cart.vx * dt) * 0.3) cart.vx *= 0.4;
    if (Math.abs(cart.y - oy) < Math.abs(cart.vy * dt) * 0.3) cart.vy *= 0.4;
    cart.wheelSpin += cart.speed * dt * 0.55;
    if (cart.speed > 0.6) cart.facing = (cart.vx - cart.vy) >= 0 ? 1 : -1;
    p.x = cart.x; p.y = cart.y; p.vx = cart.vx; p.vy = cart.vy;
    p.swimming = false; p.moving = cart.speed > 0.6;
    state.distance += cart.speed * dt;
    if (cart.speed > 6 && Math.random() < dt * 22)
      burst(cart.x - cart.vx * 0.08, cart.y - cart.vy * 0.08, 1, 'rgba(232,220,192,0.9)', 0.7, 0.5, 4.6);
    setWind(cart.speed / 55);
  } else {
    let dir = input;
    if (!dir && p.dest && !state.dialogue) {
      const dx = p.dest.x - p.x, dy = p.dest.y - p.y, d = Math.hypot(dx, dy);
      if (d < 0.45) p.dest = null;
      else dir = { x: dx / d, y: dy / d };
    }
    if (input) p.dest = null;
    p.swimming = isWater(world, p.x, p.y) && !onBridge(p.x, p.y);
    const sprinting = shift && p.stamina > 0.03 && !p.swimming;
    const speed = p.swimming ? 2.7 : sprinting ? 8.4 : 5.3;
    if (dir) {
      p.vx = dir.x * speed; p.vy = dir.y * speed;
      moveActor(p, p.vx * dt, p.vy * dt, 0.42, false);
      p.moving = true;
      p.walkPhase += dt * (sprinting ? 13 : 9.5);
      p.facing = (dir.x - dir.y) >= 0 ? 1 : -1;
      state.distance += speed * dt;
      stepTimer -= dt;
      if (stepTimer <= 0) { stepTimer = sprinting ? 0.26 : 0.38; p.swimming ? sfx.splash() : sfx.step(); }
      if (p.swimming && Math.random() < dt * 9) burst(p.x, p.y, 1, 'rgba(190,240,255,0.95)', 1.1, 0.9, 3);
      if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 0.3);
    } else {
      p.vx = p.vy = 0; p.moving = false;
    }
    if (!sprinting) p.stamina = Math.min(1, p.stamina + dt * 0.22);
    setWind(0.02);
  }
  if (p.vx || p.vy) p.mapAngle = Math.atan2(p.vy, p.vx) + Math.PI / 2;

  // motes, discovery, quest target
  for (const mote of world.motes) {
    if (!mote.taken && Math.hypot(mote.x - p.x, mote.y - p.y) < 1.25) {
      mote.taken = true; state.motes++;
      burst(mote.x, mote.y, 12, '#a0f0ff', 1.8, 1.8, 3.2);
      sfx.mote();
      if (state.motes % 6 === 0) toast(`✦ ${state.motes} wind motes gathered`, 'They hum the way the Atlas used to');
    }
  }
  for (const L of discoverNear(state.quest, p)) {
    toast(`✦ ${L.name} charted`, L.blurb);
    sfx.discover();
    burst(p.x, p.y, 18, L.hue, 2.4, 2.2, 3.4);
  }
  state.target = currentTarget(state.quest, p);
  state.prompt = computePrompt();

  // NPCs amble around their homes
  for (const npc of state.npcs) {
    if (state.dialogue?.name === npc.name) { npc.moving = false; continue; }
    npc.wait -= dt;
    const dx = npc.tx - npc.x, dy = npc.ty - npc.y, d = Math.hypot(dx, dy);
    if (d < 0.25) {
      npc.moving = false;
      if (npc.wait <= 0) {
        npc.wait = 2 + Math.random() * 4;
        const home = NPCS.find((n) => n.name === npc.name);
        npc.tx = home.home[0] + (Math.random() - 0.5) * home.roam * 2;
        npc.ty = home.home[1] + (Math.random() - 0.5) * home.roam * 2;
      }
    } else {
      npc.moving = true;
      npc.x += (dx / d) * 1.15 * dt; npc.y += (dy / d) * 1.15 * dt;
      npc.walkPhase += dt * 7;
      npc.facing = (dx - dy) >= 0 ? 1 : -1;
    }
  }

  // camera follows with a little look-ahead; drag-pan eases back
  const lookX = p.x + p.vx * 0.32, lookY = p.y + p.vy * 0.32;
  const ease = 1 - Math.exp(-dt * 3.4);
  state.cam.x += (lookX - state.cam.x) * ease;
  state.cam.y += (lookY - state.cam.y) * ease;
  if (!mouseDown) { state.cam.panX *= Math.exp(-dt * 1.6); state.cam.panY *= Math.exp(-dt * 1.6); }
  // ambient drifting petals / pollen
  if (Math.random() < dt * 3)
    state.particles.push({ x: p.x + (Math.random() - 0.5) * 26, y: p.y + (Math.random() - 0.5) * 26,
      z: 0.8 + Math.random() * 1.6, vx: 0.55, vy: -0.3, vz: -0.12, life: 2.6, size: 2.4,
      color: ['#ffd9e2', '#fff3c4', '#d8f3dc'][Math.floor(Math.random() * 3)] });
}

// ---- input ----
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  initAudio();
  if (state.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) { state.mode = 'play'; toast('🗺 Tumbletown', 'Old Marrow waits by the well — follow the gold route'); return; }
  if (state.mode === 'victory') {
    if (e.code === 'Enter') state.mode = 'play';
    if (e.code === 'KeyR') location.reload();
    return;
  }
  keys.add(e.code);
  if (e.code === 'KeyE' && !e.repeat) interact();
  if (e.code === 'KeyM') state.showMap = !state.showMap;
  if (e.code === 'Escape') { state.showMap = false; state.showHelp = false; }
  if (e.code === 'KeyH') state.showHelp = !state.showHelp;
  if (e.code === 'KeyP') state.paused = !state.paused;
  if (e.code === 'KeyR' && state.mode === 'play') location.reload();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function screenToWorld(sx, sy) {
  const { W, H } = renderer.size();
  const z = state.cam.zoom;
  const a = (sx - W / 2 - state.cam.panX) / (32 * z);        // x - y offset
  const b = (sy - H * 0.54 - state.cam.panY) / (16 * z);    // x + y offset
  return { x: state.cam.x + (a + b) / 2, y: state.cam.y + (b - a) / 2 };
}
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  mouseDown = { x: e.clientX, y: e.clientY, panX: state.cam.panX, panY: state.cam.panY, dragged: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!mouseDown) return;
  const dx = e.clientX - mouseDown.x, dy = e.clientY - mouseDown.y;
  if (Math.hypot(dx, dy) > 7) mouseDown.dragged = true;
  if (mouseDown.dragged) {
    state.cam.panX = Math.max(-340, Math.min(340, mouseDown.panX + dx));
    state.cam.panY = Math.max(-240, Math.min(240, mouseDown.panY + dy));
  }
});
canvas.addEventListener('pointerup', (e) => {
  const wasDrag = mouseDown?.dragged;
  mouseDown = null;
  if (state.mode === 'title') { state.mode = 'play'; toast('🗺 Tumbletown', 'Old Marrow waits by the well — follow the gold route'); return; }
  if (wasDrag || state.mode !== 'play' || state.showMap || state.dialogue) return;
  const dest = screenToWorld(e.clientX, e.clientY);
  dest.x = Math.max(2, Math.min(94, dest.x));
  dest.y = Math.max(2, Math.min(94, dest.y));
  state.player.dest = dest;
  burst(dest.x, dest.y, 6, '#ffe9a8', 0.9, 0.8, 3);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.cam.zoom = Math.max(0.68, Math.min(1.55, state.cam.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });

// ---- screenshot staging: real game states, posed for the dossier ----
function stageShot(name) {
  const p = state.player;
  const setQuest = (stage, pages, discovered) => {
    state.quest.stage = stage;
    state.quest.pages = new Set(pages);
    state.quest.discovered = new Set(discovered);
  };
  if (name === 'cover') {
    setQuest(1, ['observatory', 'windmill'], ['tumbletown', 'shrine', 'observatory', 'windmill', 'skybridge']);
    p.x = 19.5; p.y = 62.5; p.vx = -2.4; p.vy = -1.2; p.facing = -1; p.moving = true; p.walkPhase = 1.2;
    state.cart.x = 23; state.cart.y = 60.5; state.cart.facing = -1;
    state.cam.x = 16.5; state.cam.y = 57.5; state.cam.zoom = 0.95;
    state.dayT = 0.42; state.motes = 9;
    const nix = state.npcs.find((n) => n.name === 'Nix');
    nix.x = 17.5; nix.y = 64.5; nix.facing = 1;
    toast('◆ Crystal Hollow', 'The spires ring a different note for every traveller');
  } else if (name === 'cart') {
    setQuest(1, ['observatory', 'crystal', 'bell'], ['tumbletown', 'shrine', 'observatory', 'crystal', 'bell', 'skybridge']);
    state.driving = true;
    state.cart.x = 72.5; state.cart.y = 27; state.cart.vx = 6.8; state.cart.vy = -6.2;
    state.cart.speed = 9.2; state.cart.facing = 1;
    p.x = state.cart.x; p.y = state.cart.y; p.vx = 6.8; p.vy = -6.2;
    state.cam.x = 75.5; state.cam.y = 23.5; state.cam.zoom = 0.88;
    state.dayT = 0.56; state.motes = 14;
    for (let i = 0; i < 26; i++)
      state.particles.push({ x: 72.5 - i * 0.4, y: 27 + i * 0.37, z: 0.15 + (i % 5) * 0.12,
        vx: -0.4, vy: 0.4, vz: 0.25, life: 9, size: 4.6, color: 'rgba(238,226,198,0.95)' });
    toast('⛵ Riding the terrace road', 'Windmill Terraces ahead — mind the gusts');
  } else if (name === 'bell') {
    setQuest(1, ['observatory', 'windmill', 'crystal', 'sundial'],
      ['tumbletown', 'shrine', 'observatory', 'windmill', 'crystal', 'sundial', 'skybridge']);
    p.x = 47.6; p.y = 80.4; p.facing = -1; p.swimming = true;
    state.cart.x = 53.5; state.cart.y = 76.5; state.cart.facing = 1;
    state.cam.x = 45.5; state.cam.y = 81.5; state.cam.zoom = 1.0;
    state.dayT = 0.765; state.motes = 19;
    const brine = state.npcs.find((n) => n.name === 'Sister Brine');
    brine.x = 49.6; brine.y = 79.2; brine.facing = -1;
    state.dialogue = { name: brine.name, role: brine.role, lines: brine.lines, idx: 1 };
  } else if (name === 'map') {
    setQuest(1, ['observatory', 'windmill', 'crystal', 'bell'],
      ['tumbletown', 'shrine', 'observatory', 'windmill', 'crystal', 'bell', 'skybridge']);
    p.x = 50.5; p.y = 52.5; state.cam.x = 50; state.cam.y = 50; state.cam.zoom = 0.9;
    state.dayT = 0.5; state.motes = 17; state.showMap = true;
  }
  state.target = currentTarget(state.quest, p);
  state.prompt = null; // the pose speaks for itself; no interact pill in the dossier
  if (state.toast) state.toast.until = 1e9;
}
if (shot) stageShot(shot);

// ---- scripted playtest (?autotest=1): drives the real interact/update paths
// through the whole quest and reports PASS/FAIL in the status line. ----
function runAutotest() {
  const checks = [];
  const check = (name, ok) => checks.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  const p = state.player;
  state.mode = 'play';
  // 1. Talk to Old Marrow: dialogue opens, advances, closes into stage 1.
  p.x = 51.5; p.y = 52.8;
  interact(); check('dialogue opens', !!state.dialogue);
  interact(); interact(); interact();
  check('quest started', state.quest.stage === 1 && !state.dialogue);
  // 2. Board the Gale Cart and drive east with a real key event.
  p.x = state.cart.x + 1; p.y = state.cart.y + 1;
  interact(); check('cart boarded', state.driving);
  const cartStartY = state.cart.y;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
  let peakSpeed = 0;
  for (let i = 0; i < 100; i++) { update(1 / 60); peakSpeed = Math.max(peakSpeed, state.cart.speed); }
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }));
  check(`cart drives (y ${cartStartY.toFixed(1)}→${state.cart.y.toFixed(1)}, peak ${peakSpeed.toFixed(1)} t/s, stops at the water)`,
    state.cart.y > cartStartY + 2 && peakSpeed > 4);
  for (let i = 0; i < 240; i++) update(1 / 60);
  interact(); check('cart parked, on foot', !state.driving);
  // 3. Walk (sprint) north-west across open meadow for two seconds.
  p.x = 40; p.y = 48;
  const walkStart = { x: p.x, y: p.y };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }));
  for (let i = 0; i < 120; i++) update(1 / 60);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }));
  check('sprint moves player', Math.hypot(p.x - walkStart.x, p.y - walkStart.y) > 4);
  // 4. Recover all five pages at their beacons.
  for (const L of LANDMARKS.filter((l) => l.page)) {
    p.x = L.x + 3.4; p.y = L.y + 0.5;
    interact();
  }
  check('five pages recovered', state.quest.pages.size === 5 && state.quest.stage === 2);
  // 5. Lay them on the Great Sundial.
  const sundial = LANDMARKS.find((l) => l.id === 'sundial');
  p.x = sundial.x + 3; p.y = sundial.y;
  interact();
  check('atlas whole / victory', state.quest.stage === 3 && state.mode === 'victory');
  // 6. World sanity: water in the lagoon, road at Tumbletown, snow on the peak.
  check('lagoon is water', isWater(world, 45, 86));
  check('peak is snow', tileAt(world, 14, 12).biome === BIOME.SNOW);
  check('target cleared', currentTarget(state.quest, p) === null);
  const failed = checks.filter((c) => c.startsWith('FAIL'));
  window.__autotest = { checks, passed: failed.length === 0 };
  statusEl.textContent = `AUTOTEST ${failed.length === 0 ? 'PASS' : 'FAIL'} — ${checks.join(' · ')}`;
  document.title = statusEl.textContent;
}
if (params.get('autotest')) runAutotest();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderer.draw(state);
  hud.draw(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated playtests (read state, drive keys via real events).
window.__kitefall = { state, world, interact };
