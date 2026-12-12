// World state and simulation: run/depth setup, entity placement, movement with
// wall sliding, warden patrols, pickups, chalk marks, waypoints and fog-of-war.
// Rendering reads this state; input feeds it intents. Positions are in tile units
// (tile centres at integer + 0.5), so the player glides smoothly between cells.

import { DEPTHS, PLAYER, SCORE, WARDEN_TIME_PENALTY } from './config.js';
import { makeRng } from './random.js';
import { generateMaze, cellDistances, cellToTile, findTilePath, isWallTile, tileIndex } from './maze.js';

export function createRun(seed) {
  const state = {
    seed,
    mode: 'title', // title | playing | paused | clear | victory | gameover
    depthIndex: 0,
    time: 0,
    distance: 0, // tiles travelled; steps = floor(distance)
    hearts: PLAYER.hearts,
    gemsTotal: 0,
    score: 0,
    stamina: PLAYER.staminaMax,
    exhausted: false,
    toast: '',
    toastUntil: 0,
    shake: 0,
    hurtFlash: 0,
    particles: [],
    floaters: [],
    trail: [],
    muted: false,
    clearStats: null,
    ui: { buttons: [], minimap: null },
    events: [], // sound cues drained by main.js each frame
  };
  setupDepth(state, 0);
  return state;
}

export function startRun(state) {
  state.depthIndex = 0;
  state.time = 0;
  state.distance = 0;
  state.hearts = PLAYER.hearts;
  state.gemsTotal = 0;
  state.score = 0;
  state.stamina = PLAYER.staminaMax;
  setupDepth(state, 0);
  state.mode = 'playing';
  toast(state, 'Find the brass keys, then reach the EXIT');
}

export function setupDepth(state, depthIndex) {
  const cfg = DEPTHS[depthIndex];
  const rng = makeRng(state.seed * 7919 + depthIndex * 104729 + 17);
  const maze = generateMaze(cfg.cols, cfg.rows, rng, cfg.braid);
  const dist = cellDistances(maze, 0, 0);
  const farCells = [];
  for (let i = 0; i < dist.length; i++) farCells.push({ i, d: dist[i] });
  farCells.sort((a, b) => b.d - a.d);

  // Exit: the farthest cell from the entrance — the run's whole point.
  const exitCell = farCells[0].i;
  const exit = { cx: exitCell % cfg.cols, cy: Math.floor(exitCell / cfg.cols) };
  const used = new Set([0, exitCell]);

  // Keys: far from the entrance and spread away from each other and the exit,
  // so collecting them forces three different route decisions.
  const keys = [];
  const keyCandidates = rng.shuffle(farCells.filter((c) => c.d > farCells[0].d * 0.45));
  for (const cand of keyCandidates) {
    if (keys.length >= cfg.keys) break;
    const cx = cand.i % cfg.cols;
    const cy = Math.floor(cand.i / cfg.cols);
    if (used.has(cand.i)) continue;
    const spread = Math.min(...keys.map((k) => Math.abs(k.cx - cx) + Math.abs(k.cy - cy)), Math.abs(exit.cx - cx) + Math.abs(exit.cy - cy));
    if (keys.length > 0 && spread < cfg.cols * 0.35) continue;
    keys.push({ cx, cy, taken: false, seen: false });
    used.add(cand.i);
  }
  while (keys.length < cfg.keys) { // safety net, practically unreachable
    const cand = farCells[keys.length + 3];
    keys.push({ cx: cand.i % cfg.cols, cy: Math.floor(cand.i / cfg.cols), taken: false, seen: false });
    used.add(cand.i);
  }

  // Gems: optional score, tucked into dead ends and far corners.
  const gems = [];
  const gemCandidates = rng.shuffle(farCells.filter((c) => c.d > 6 && !used.has(c.i)));
  for (const cand of gemCandidates) {
    if (gems.length >= cfg.gems) break;
    gems.push({ cx: cand.i % cfg.cols, cy: Math.floor(cand.i / cfg.cols), taken: false, pink: rng.chance(0.3) });
    used.add(cand.i);
  }

  // Wardens patrol a fixed A* route between two distant cells; the route is drawn
  // dashed when explored, so a careful cartographer can time a crossing.
  const wardens = [];
  for (let w = 0; w < cfg.wardens; w++) {
    const a = farCells[Math.floor(farCells.length * (0.25 + 0.15 * w)) % farCells.length];
    const ax = a.i % cfg.cols;
    const ay = Math.floor(a.i / cfg.cols);
    const distA = cellDistances(maze, ax, ay);
    let bCell = a.i;
    let best = -1;
    for (let i = 0; i < distA.length; i++) {
      if (distA[i] > best && distA[i] < cfg.cols * 0.9) { best = distA[i]; bCell = i; }
    }
    const bx = bCell % cfg.cols;
    const by = Math.floor(bCell / cfg.cols);
    const at = cellToTile(ax, ay);
    const bt = cellToTile(bx, by);
    const route = findTilePath(maze, at.tx, at.ty, bt.tx, bt.ty) || [];
    wardens.push({
      x: at.tx + 0.5, y: at.ty + 0.5,
      route: [{ tx: at.tx, ty: at.ty }, ...route],
      leg: 1, dir: 1, speed: 1.55 + depthIndex * 0.25 + w * 0.12,
      facing: 0, pause: rng.range(0, 1.2),
    });
  }

  state.depth = {
    cfg, maze, exit, keys, gems, wardens,
    keysGot: 0,
    explored: new Set(),
    chalk: new Set(),
    seenExit: false,
    waypoint: null, // {tx, ty, path: [{tx,ty}...]}
    startedAt: state.time,
    stepsAtStart: Math.floor(state.distance),
  };
  state.player = { x: 1.5, y: 1.5, vx: 0, vy: 0, facing: 0, moving: false, invulnUntil: 0, stepPhase: 0 };
  state.camera = { x: state.player.x, y: state.player.y };
  revealAround(state, state.player.x, state.player.y, cfg.lantern + 1);
}

export function toast(state, text, seconds = 3.2) {
  state.toast = text;
  state.toastUntil = state.time + seconds;
}

export function revealAround(state, x, y, radius) {
  const { maze } = state.depth;
  const r = Math.ceil(radius);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let ty = cy - r; ty <= cy + r; ty++) {
    for (let tx = cx - r; tx <= cx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= maze.tileCols || ty >= maze.tileRows) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d <= radius) state.depth.explored.add(tileIndex(maze, tx, ty));
    }
  }
  markSeen(state);
}

function markSeen(state) {
  const d = state.depth;
  const exitTile = cellToTile(d.exit.cx, d.exit.cy);
  if (d.explored.has(tileIndex(d.maze, exitTile.tx, exitTile.ty))) d.seenExit = true;
  for (const key of d.keys) {
    const t = cellToTile(key.cx, key.cy);
    if (d.explored.has(tileIndex(d.maze, t.tx, t.ty))) key.seen = true;
  }
}

// Objective for the compass: nearest untaken key, else the exit itself.
export function objective(state) {
  const d = state.depth;
  const p = state.player;
  let best = null;
  for (const key of d.keys) {
    if (key.taken) continue;
    const t = cellToTile(key.cx, key.cy);
    const dist = Math.hypot(t.tx + 0.5 - p.x, t.ty + 0.5 - p.y);
    if (!best || dist < best.dist) best = { kind: 'KEY', x: t.tx + 0.5, y: t.ty + 0.5, dist };
  }
  if (best) return best;
  const t = cellToTile(d.exit.cx, d.exit.cy);
  return { kind: 'EXIT', x: t.tx + 0.5, y: t.ty + 0.5, dist: Math.hypot(t.tx + 0.5 - p.x, t.ty + 0.5 - p.y) };
}

export function setWaypoint(state, tx, ty) {
  const d = state.depth;
  if (isWallTile(d.maze, tx, ty)) return false;
  const sx = Math.floor(state.player.x);
  const sy = Math.floor(state.player.y);
  const path = findTilePath(d.maze, sx, sy, tx, ty);
  if (!path || path.length === 0) return false;
  d.waypoint = { tx, ty, path };
  toast(state, 'Waypoint set — any movement key cancels', 1.8);
  return true;
}

export function toggleChalk(state) {
  const d = state.depth;
  const idx = tileIndex(d.maze, Math.floor(state.player.x), Math.floor(state.player.y));
  if (d.chalk.has(idx)) d.chalk.delete(idx);
  else {
    d.chalk.add(idx);
    burst(state, state.player.x, state.player.y, '#f4f1e6', 6);
    state.events.push('chalk');
  }
}

export function burst(state, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + x;
    state.particles.push({
      x, y, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6 - 0.6,
      life: 0.55, maxLife: 0.55, color, size: 0.07,
    });
  }
}

export function floater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.15 });
}

function collides(maze, x, y, r) {
  const minTx = Math.floor(x - r);
  const maxTx = Math.floor(x + r);
  const minTy = Math.floor(y - r);
  const maxTy = Math.floor(y + r);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!isWallTile(maze, tx, ty)) continue;
      const nearX = Math.max(tx, Math.min(x, tx + 1));
      const nearY = Math.max(ty, Math.min(y, ty + 1));
      if (Math.hypot(x - nearX, y - nearY) < r) return true;
    }
  }
  return false;
}

// intent: {dx, dy, sprint} from keyboard, or null when following a waypoint.
export function updateWorld(state, dt, intent) {
  if (state.mode !== 'playing') return;
  state.time += dt;
  const d = state.depth;
  const p = state.player;

  let dx = intent ? intent.dx : 0;
  let dy = intent ? intent.dy : 0;
  if ((dx !== 0 || dy !== 0) && d.waypoint) d.waypoint = null; // manual input cancels auto-walk
  if (dx === 0 && dy === 0 && d.waypoint) {
    const next = d.waypoint.path[0];
    if (!next) d.waypoint = null;
    else {
      const tx = next.tx + 0.5 - p.x;
      const ty = next.ty + 0.5 - p.y;
      if (Math.hypot(tx, ty) < 0.09) d.waypoint.path.shift();
      else { dx = tx; dy = ty; }
      if (d.waypoint && d.waypoint.path.length === 0) {
        d.waypoint = null;
        toast(state, 'Waypoint reached', 1.4);
        state.events.push('waypoint');
      }
    }
  }

  const wantSprint = intent && intent.sprint && (dx !== 0 || dy !== 0);
  const sprinting = wantSprint && !state.exhausted && state.stamina > 0;
  if (sprinting) {
    state.stamina = Math.max(0, state.stamina - PLAYER.staminaDrain * dt);
    if (state.stamina === 0) state.exhausted = true;
  } else {
    state.stamina = Math.min(PLAYER.staminaMax, state.stamina + PLAYER.staminaRegen * dt);
    if (state.exhausted && state.stamina > 30) state.exhausted = false;
  }

  const len = Math.hypot(dx, dy);
  p.moving = len > 0.01;
  if (p.moving) {
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;
    p.facing = Math.atan2(vy, vx);
    // Axis-separated moves give clean wall sliding around corners.
    const nx = p.x + vx * dt;
    if (!collides(d.maze, nx, p.y, PLAYER.radius)) { state.distance += Math.abs(nx - p.x); p.x = nx; }
    const ny = p.y + vy * dt;
    if (!collides(d.maze, p.x, ny, PLAYER.radius)) { state.distance += Math.abs(ny - p.y); p.y = ny; }
    p.stepPhase += dt * (sprinting ? 11 : 8);
    if (Math.floor(p.stepPhase) !== Math.floor(p.stepPhase - dt * 8)) state.events.push('step');
    state.trail.push({ x: p.x, y: p.y, life: 1.6 });
    if (state.trail.length > 90) state.trail.shift();
  }
  for (const t of state.trail) t.life -= dt;
  state.trail = state.trail.filter((t) => t.life > 0);

  // Camera eases after the player; snap on big jumps (depth change, knockback).
  const cam = state.camera;
  const k = Math.min(1, dt * 6);
  cam.x += (p.x - cam.x) * k;
  cam.y += (p.y - cam.y) * k;

  revealAround(state, p.x, p.y, d.cfg.lantern + 0.6);
  updateWardens(state, dt);
  checkPickups(state);
  checkExit(state);

  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 2.2 * dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  for (const f of state.floaters) { f.life -= dt; f.y -= dt * 0.7; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.hurtFlash = Math.max(0, state.hurtFlash - dt * 1.8);
}

function updateWardens(state, dt) {
  const d = state.depth;
  const p = state.player;
  for (const w of d.wardens) {
    if (w.pause > 0) { w.pause -= dt; }
    else if (w.route.length > 1) {
      const target = w.route[w.leg];
      const tx = target.tx + 0.5 - w.x;
      const ty = target.ty + 0.5 - w.y;
      const dist = Math.hypot(tx, ty);
      if (dist < 0.06) {
        w.leg += w.dir;
        if (w.leg >= w.route.length) { w.leg = w.route.length - 2; w.dir = -1; w.pause = 0.7; }
        if (w.leg < 0) { w.leg = 1; w.dir = 1; w.pause = 0.7; }
      } else {
        w.facing = Math.atan2(ty, tx);
        w.x += (tx / dist) * w.speed * dt;
        w.y += (ty / dist) * w.speed * dt;
      }
    }
    // A warden's touch: lose a heart, +10s on the clock, knocked back, brief mercy.
    if (state.time > p.invulnUntil && Math.hypot(w.x - p.x, w.y - p.y) < 0.62) {
      state.hearts -= 1;
      state.time += WARDEN_TIME_PENALTY;
      state.score = Math.max(0, state.score + SCORE.wardenHit);
      state.shake = 1;
      state.hurtFlash = 1;
      p.invulnUntil = state.time + 1.6;
      const away = Math.atan2(p.y - w.y, p.x - w.x);
      const kx = p.x + Math.cos(away) * 1.1;
      const ky = p.y + Math.sin(away) * 1.1;
      if (!collides(d.maze, kx, ky, PLAYER.radius)) { p.x = kx; p.y = ky; }
      floater(state, p.x, p.y - 0.7, `-${WARDEN_TIME_PENALTY}s`, '#ff5d6c');
      burst(state, p.x, p.y, '#ff5d6c', 14);
      state.events.push('hurt');
      if (state.hearts <= 0) {
        state.mode = 'gameover';
        state.events.push('gameover');
      } else {
        toast(state, `A warden caught you! -1 heart, +${WARDEN_TIME_PENALTY}s`, 2.6);
      }
    }
  }
}

function checkPickups(state) {
  const d = state.depth;
  const p = state.player;
  for (const key of d.keys) {
    if (key.taken) continue;
    const t = cellToTile(key.cx, key.cy);
    if (Math.hypot(t.tx + 0.5 - p.x, t.ty + 0.5 - p.y) < 0.62) {
      key.taken = true;
      d.keysGot += 1;
      state.score += SCORE.key;
      burst(state, t.tx + 0.5, t.ty + 0.5, '#f2c14e', 16);
      floater(state, t.tx + 0.5, t.ty - 0.1, 'BRASS KEY!', '#f2c14e');
      state.events.push(d.keysGot >= d.keys.length ? 'unlock' : 'key');
      toast(state, d.keysGot >= d.keys.length
        ? 'All keys found — the EXIT gate is open!'
        : `Brass key ${d.keysGot}/${d.keys.length} — ${d.keys.length - d.keysGot} to go`, 3);
    }
  }
  for (const gem of d.gems) {
    if (gem.taken) continue;
    const t = cellToTile(gem.cx, gem.cy);
    if (Math.hypot(t.tx + 0.5 - p.x, t.ty + 0.5 - p.y) < 0.55) {
      gem.taken = true;
      state.gemsTotal += 1;
      state.score += SCORE.gem;
      burst(state, t.tx + 0.5, t.ty + 0.5, gem.pink ? '#ff7ad9' : '#5ee7ff', 10);
      floater(state, t.tx + 0.5, t.ty - 0.1, `+${SCORE.gem}`, gem.pink ? '#ff7ad9' : '#5ee7ff');
      state.events.push('gem');
    }
  }
}

function checkExit(state) {
  const d = state.depth;
  const p = state.player;
  const t = cellToTile(d.exit.cx, d.exit.cy);
  if (Math.hypot(t.tx + 0.5 - p.x, t.ty + 0.5 - p.y) > 0.55) return;
  if (d.keysGot < d.keys.length) {
    if (!state.lockedToastAt || state.time - state.lockedToastAt > 2.5) {
      state.lockedToastAt = state.time;
      toast(state, `EXIT locked — ${d.keys.length - d.keysGot} brass key(s) still hidden`, 2.4);
      state.events.push('locked');
    }
    return;
  }
  const depthTime = state.time - d.startedAt;
  const timeBonus = Math.max(0, Math.round(600 - depthTime * 2));
  state.score += SCORE.depthClear + timeBonus;
  state.clearStats = {
    depth: state.depthIndex + 1,
    depthTime,
    depthSteps: Math.floor(state.distance) - d.stepsAtStart,
    timeBonus,
  };
  state.events.push('clear');
  if (state.depthIndex >= DEPTHS.length - 1) {
    state.mode = 'victory';
    state.events.push('win');
  } else {
    state.mode = 'clear';
  }
}

export function advanceDepth(state) {
  state.depthIndex += 1;
  setupDepth(state, state.depthIndex);
  state.mode = 'playing';
  toast(state, `${DEPTHS[state.depthIndex].name} — lantern radius shrinks`, 3.4);
}

export function rankTitle(state) {
  const t = state.time;
  if (t < 240 && state.hearts === PLAYER.hearts) return 'Master Cartographer';
  if (t < 360) return 'Lantern Keeper';
  if (t < 540) return 'Deep Delver';
  return 'Wandering Scribe';
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
