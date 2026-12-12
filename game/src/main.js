// LANTERN DEEP — boot, main loop, mode transitions and click routing.
// Simulation lives in world.js, drawing in render.js + hud.js, staging in shots.js.

import { VIEW_W, VIEW_H, MAZE_W, DEFAULT_SEED } from './config.js';
import { createRun, startRun, advanceDepth, updateWorld, setWaypoint, toggleChalk, formatTime } from './world.js';
import { createInput } from './input.js';
import { drawViewport, screenToTile } from './render.js';
import { drawPanel, drawOverlay } from './hud.js';
import { playCue, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const state = createRun(Number.isFinite(seedParam) && seedParam > 0 ? seedParam : DEFAULT_SEED);
const shot = Number(params.get('shot'));
if (shot >= 1 && shot <= 4) stageShot(state, shot);

function confirm() {
  if (state.mode === 'title' || state.mode === 'victory' || state.mode === 'gameover') startRun(state);
  else if (state.mode === 'clear') advanceDepth(state);
}

function handleAction(action) {
  if (action === 'mute') {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (state.frozen) return; // staged screenshot scenes stay put
  if (action === 'confirm') confirm();
  else if (action === 'chalk' && state.mode === 'playing') toggleChalk(state);
  else if (action === 'pause') {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
  } else if (action === 'restart') {
    if (state.mode !== 'title') startRun(state);
  }
}

function handleClick(x, y, button) {
  // Panel buttons first.
  for (const btn of state.ui.buttons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
      handleAction(btn.id === 'mute' ? 'mute' : btn.id);
      return;
    }
  }
  if (state.frozen) return;
  if (state.mode !== 'playing') {
    if (x < MAZE_W) confirm();
    return;
  }
  if (button === 2) { toggleChalk(state); return; } // right-click chalks
  // Minimap click: waypoint to a charted corridor.
  const map = state.ui.minimap;
  if (map && x >= map.x && x <= map.x + map.tileCols * map.scale && y >= map.y && y <= map.y + map.tileRows * map.scale) {
    const tx = Math.floor((x - map.x) / map.scale);
    const ty = Math.floor((y - map.y) / map.scale);
    if (state.depth.explored.has(ty * map.tileCols + tx)) setWaypoint(state, tx, ty);
    return;
  }
  // Viewport click: auto-walk to that corridor tile.
  if (x < MAZE_W) {
    const { tx, ty } = screenToTile(state, x, y);
    setWaypoint(state, tx, ty);
  }
}

const input = createInput(canvas, handleClick);

// Small debug/testing handle (also handy for curious cartographers in devtools).
window.__lanternDeep = { state, startRun: () => startRun(state), advanceDepth: () => advanceDepth(state) };

let last = performance.now();
let statusAt = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  for (const action of input.drainActions()) handleAction(action);
  if (!state.frozen) updateWorld(state, dt, input.intent());
  for (const cue of state.events.splice(0)) playCue(cue);

  const now = state.frozen ? 2.0 : nowMs / 1000;
  drawViewport(ctx, state, now);
  drawPanel(ctx, state, now);
  drawOverlay(ctx, state, now);

  if (nowMs - statusAt > 1000) {
    statusAt = nowMs;
    status.textContent = state.mode === 'playing'
      ? `Depth ${state.depthIndex + 1}, time ${formatTime(state.time)}, ${Math.floor(state.distance)} steps, keys ${state.depth.keysGot} of ${state.depth.keys.length}, hearts ${state.hearts}`
      : `Lantern Deep, ${state.mode}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
