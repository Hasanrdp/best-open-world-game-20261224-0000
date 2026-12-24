// The quest: one torn Atlas, five pages on five beacons, one sundial to mend it.
// Pure state transitions — main.js feeds it positions, hud.js reads it back.

import { LANDMARKS, QUEST_STAGES } from './config.js';

export function newQuest() {
  return {
    stage: 0,                       // index into QUEST_STAGES
    pages: new Set(),               // landmark ids whose page is recovered
    discovered: new Set(['tumbletown']),
    talkedToMarrow: false,
    finishedAt: null,
  };
}

export const pageLandmarks = () => LANDMARKS.filter((L) => L.page);
export const pagesLeft = (q) => pageLandmarks().filter((L) => !q.pages.has(L.id));

/** Where the gold route points right now, or null when the Atlas is whole. */
export function currentTarget(q, player) {
  if (q.stage === 0) return LANDMARKS[0];                       // Old Marrow, Tumbletown
  if (q.stage === 1) {
    const left = pagesLeft(q);
    if (!left.length) return LANDMARKS.find((L) => L.id === 'sundial');
    return left.slice().sort((a, b) =>
      Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
  }
  if (q.stage === 2) return LANDMARKS.find((L) => L.id === 'sundial');
  return null;
}

export function stageText(q) {
  const s = QUEST_STAGES[q.stage];
  if (q.stage === 1) return { title: s.title, task: `${s.task}  —  ${q.pages.size} / 5 recovered` };
  return s;
}

/** Advance the quest from an interaction; returns an event name for sound/toast. */
export function interactQuest(q, nearLandmark, nowMs) {
  if (q.stage === 0 && nearLandmark?.id === 'tumbletown') {
    q.talkedToMarrow = true; q.stage = 1; return 'quest-started';
  }
  if (q.stage === 1 && nearLandmark?.page && !q.pages.has(nearLandmark.id)) {
    q.pages.add(nearLandmark.id);
    if (q.pages.size >= 5) { q.stage = 2; return 'all-pages'; }
    return 'page';
  }
  if (q.stage === 2 && nearLandmark?.id === 'sundial') {
    q.stage = 3; q.finishedAt = nowMs; return 'atlas-whole';
  }
  return null;
}

/** Mark landmarks the player has come close enough to truly see. */
export function discoverNear(q, player) {
  const found = [];
  for (const L of LANDMARKS) {
    if (!q.discovered.has(L.id) && Math.hypot(L.x - player.x, L.y - player.y) < 9) {
      q.discovered.add(L.id); found.push(L);
    }
  }
  return found;
}
