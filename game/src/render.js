// Viewport rendering: the maze under lantern light, fog of war, entities,
// exit gate, wardens, compass and effects. The right-hand panel lives in hud.js.
// `now` is an animation clock in seconds (fixed for staged screenshots).

import { MAZE_W, VIEW_H, TILE, PALETTE } from './config.js';
import { cellToTile, isWallTile, tileIndex } from './maze.js';
import { objective } from './world.js';

// Camera origin in pixels; clamped so the maze covers the viewport when it can,
// centred when the depth is smaller than the view. Stored for click mapping.
export function computeView(state) {
  const { maze } = state.depth;
  const worldW = maze.tileCols * TILE;
  const worldH = maze.tileRows * TILE;
  let originX = MAZE_W / 2 - state.camera.x * TILE;
  let originY = VIEW_H / 2 - state.camera.y * TILE;
  originX = worldW <= MAZE_W ? (MAZE_W - worldW) / 2 : Math.min(0, Math.max(MAZE_W - worldW, originX));
  originY = worldH <= VIEW_H ? (VIEW_H - worldH) / 2 : Math.min(0, Math.max(VIEW_H - worldH, originY));
  state.view = { originX, originY };
  return state.view;
}

export function screenToTile(state, px, py) {
  const view = state.view || computeView(state);
  return { tx: Math.floor((px - view.originX) / TILE), ty: Math.floor((py - view.originY) / TILE) };
}

const sx = (state, x) => state.view.originX + x * TILE;
const sy = (state, y) => state.view.originY + y * TILE;

export function drawViewport(ctx, state, now) {
  computeView(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, MAZE_W, VIEW_H);
  ctx.clip();
  if (state.shake > 0) {
    ctx.translate(Math.sin(now * 70) * state.shake * 7, Math.cos(now * 63) * state.shake * 5);
  }
  ctx.fillStyle = PALETTE.unexplored;
  ctx.fillRect(-20, -20, MAZE_W + 40, VIEW_H + 40);
  drawTiles(ctx, state);
  drawWaypoint(ctx, state, now);
  drawChalkAndTrail(ctx, state);
  drawPatrolRoutes(ctx, state);
  drawPickups(ctx, state, now);
  drawExitGate(ctx, state, now);
  drawWardens(ctx, state, now);
  drawPlayer(ctx, state, now);
  drawParticles(ctx, state);
  drawLanternLight(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
  drawCompass(ctx, state, now);
  drawObjectiveBanner(ctx, state);
  drawToast(ctx, state);
  if (state.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,60,80,${(state.hurtFlash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, MAZE_W, VIEW_H);
  }
}

function brightness(state, tx, ty) {
  const p = state.player;
  const dist = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y);
  const lantern = state.depth.cfg.lantern;
  if (dist <= lantern * 0.55) return 1;
  if (dist >= lantern + 1.4) return 0;
  return 1 - (dist - lantern * 0.55) / (lantern * 0.45 + 1.4);
}

function drawTiles(ctx, state) {
  const { maze, explored } = state.depth;
  const view = state.view;
  const minTx = Math.max(0, Math.floor(-view.originX / TILE));
  const maxTx = Math.min(maze.tileCols - 1, Math.ceil((MAZE_W - view.originX) / TILE));
  const minTy = Math.max(0, Math.floor(-view.originY / TILE));
  const maxTy = Math.min(maze.tileRows - 1, Math.ceil((VIEW_H - view.originY) / TILE));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const px = view.originX + tx * TILE;
      const py = view.originY + ty * TILE;
      if (!explored.has(tileIndex(maze, tx, ty))) {
        ctx.fillStyle = PALETTE.unexplored;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(95,136,145,0.10)';
        ctx.fillRect(px + TILE / 2 - 1, py + TILE / 2 - 1, 2, 2);
        continue;
      }
      const b = brightness(state, tx, ty);
      if (isWallTile(maze, tx, ty)) {
        ctx.fillStyle = b > 0.45 ? PALETTE.wall : PALETTE.wallDim;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = b > 0.45 ? PALETTE.wallTop : PALETTE.wallDimTop;
        ctx.fillRect(px + 3, py + 3, TILE - 6, 9);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(px + 3, py + TILE - 8, TILE - 6, 5);
        // Stone joints, deterministic per tile.
        if ((tx * 7 + ty * 13) % 3 === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(px + TILE / 2, py + 14, 2, TILE - 24);
        }
      } else {
        ctx.fillStyle = b > 0.45 ? ((tx + ty) % 2 ? PALETTE.floor : PALETTE.floorAlt) : PALETTE.floorDim;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = b > 0.45 ? 'rgba(255,184,77,0.07)' : 'rgba(159,195,201,0.05)';
        ctx.beginPath();
        ctx.arc(px + TILE / 2, py + TILE / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawWaypoint(ctx, state, now) {
  const wp = state.depth.waypoint;
  if (!wp) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(94,231,255,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineDashOffset = -now * 26;
  ctx.beginPath();
  ctx.moveTo(sx(state, state.player.x), sy(state, state.player.y));
  for (const step of wp.path) ctx.lineTo(sx(state, step.tx + 0.5), sy(state, step.ty + 0.5));
  ctx.stroke();
  ctx.setLineDash([]);
  const fx = sx(state, wp.tx + 0.5);
  const fy = sy(state, wp.ty + 0.5);
  ctx.strokeStyle = PALETTE.gem;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fx, fy + 12);
  ctx.lineTo(fx, fy - 14);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(fx, fy - 14);
  ctx.lineTo(fx + 15, fy - 8);
  ctx.lineTo(fx, fy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawChalkAndTrail(ctx, state) {
  const { maze, chalk } = state.depth;
  ctx.save();
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const idx of chalk) {
    const tx = idx % maze.tileCols;
    const ty = Math.floor(idx / maze.tileCols);
    const px = sx(state, tx + 0.5);
    const py = sy(state, ty + 0.5);
    if (px < -TILE || py < -TILE || px > MAZE_W + TILE || py > VIEW_H + TILE) continue;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
    ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const t of state.trail) {
    ctx.fillStyle = `rgba(255,210,138,${(t.life * 0.16).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx(state, t.x), sy(state, t.y), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPatrolRoutes(ctx, state) {
  const { explored, maze } = state.depth;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,93,108,0.4)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 7]);
  for (const w of state.depth.wardens) {
    ctx.beginPath();
    let started = false;
    for (const step of w.route) {
      if (!explored.has(tileIndex(maze, step.tx, step.ty))) { started = false; continue; }
      const px = sx(state, step.tx + 0.5);
      const py = sy(state, step.ty + 0.5);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKeyShape(ctx, x, y, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(-7, 0, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(15, 0);
  ctx.stroke();
  ctx.fillRect(9, 0, 3.4, 7);
  ctx.fillRect(14, 0, 3.4, 9);
  ctx.restore();
}

function drawPickups(ctx, state, now) {
  const d = state.depth;
  for (const gem of d.gems) {
    if (gem.taken) continue;
    const t = cellToTile(gem.cx, gem.cy);
    if (!d.explored.has(tileIndex(d.maze, t.tx, t.ty))) continue;
    const px = sx(state, t.tx + 0.5);
    const py = sy(state, t.ty + 0.5) + Math.sin(now * 3 + gem.cx) * 2.5;
    const color = gem.pink ? PALETTE.gemPink : PALETTE.gem;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px, py - 11);
    ctx.lineTo(px + 8, py);
    ctx.lineTo(px, py + 11);
    ctx.lineTo(px - 8, py);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(px, py - 11);
    ctx.lineTo(px + 4, py - 1);
    ctx.lineTo(px - 4, py - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const key of d.keys) {
    if (key.taken) continue;
    const t = cellToTile(key.cx, key.cy);
    if (!d.explored.has(tileIndex(d.maze, t.tx, t.ty))) continue;
    const px = sx(state, t.tx + 0.5);
    const py = sy(state, t.ty + 0.5) + Math.sin(now * 2.6 + key.cy) * 3;
    ctx.save();
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 34);
    glow.addColorStop(0, 'rgba(242,193,78,0.5)');
    glow.addColorStop(1, 'rgba(242,193,78,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 34, py - 34, 68, 68);
    ctx.shadowColor = PALETTE.brass;
    ctx.shadowBlur = 12;
    drawKeyShape(ctx, px, py, 1.25, PALETTE.brass);
    ctx.restore();
  }
}

function drawExitGate(ctx, state, now) {
  const d = state.depth;
  const t = cellToTile(d.exit.cx, d.exit.cy);
  if (!d.explored.has(tileIndex(d.maze, t.tx, t.ty))) return;
  const px = sx(state, t.tx + 0.5);
  const py = sy(state, t.ty + 0.5);
  const unlocked = d.keysGot >= d.keys.length;
  const pulse = 0.75 + Math.sin(now * 3.2) * 0.25;
  ctx.save();
  // Beacon glow so the gate reads as the goal from across a corridor.
  const glow = ctx.createRadialGradient(px, py, 4, px, py, 86);
  glow.addColorStop(0, unlocked ? `rgba(77,255,195,${0.42 * pulse})` : `rgba(77,255,195,${0.2 * pulse})`);
  glow.addColorStop(1, 'rgba(77,255,195,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 86, py - 86, 172, 172);
  // Stone arch + door.
  ctx.fillStyle = '#274b57';
  ctx.fillRect(px - 24, py - 30, 48, 58);
  ctx.fillStyle = unlocked ? '#0d5c46' : '#123a33';
  ctx.beginPath();
  ctx.moveTo(px - 16, py + 26);
  ctx.lineTo(px - 16, py - 8);
  ctx.arc(px, py - 8, 16, Math.PI, 0);
  ctx.lineTo(px + 16, py + 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.mint;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (unlocked) {
    ctx.fillStyle = `rgba(190,255,230,${0.55 * pulse})`;
    ctx.fillRect(px - 3, py - 20, 6, 44);
  } else {
    // Chains + padlock while keys are missing.
    ctx.strokeStyle = '#c8d6da';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px - 16, py - 14); ctx.lineTo(px + 16, py + 16);
    ctx.moveTo(px + 16, py - 14); ctx.lineTo(px - 16, py + 16);
    ctx.stroke();
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(px - 8, py - 2, 16, 14);
    ctx.strokeStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(px, py - 2, 6, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5c430a';
    ctx.beginPath();
    ctx.arc(px, py + 5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // EXIT sign — big, mint, impossible to miss.
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = 'EXIT';
  const w = ctx.measureText(label).width + 22;
  ctx.fillStyle = 'rgba(4,26,20,0.92)';
  ctx.strokeStyle = PALETTE.mint;
  ctx.lineWidth = 2;
  roundRect(ctx, px - w / 2, py - 58, w, 26, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.mint;
  ctx.fillText(label, px, py - 39);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = unlocked ? PALETTE.mint : PALETTE.amberSoft;
  ctx.fillText(unlocked ? 'GATE OPEN' : `LOCKED · ${d.keysGot}/${d.keys.length} KEYS`, px, py + 44);
  ctx.restore();
}

function drawWardens(ctx, state, now) {
  const d = state.depth;
  for (const w of d.wardens) {
    const tx = Math.floor(w.x);
    const ty = Math.floor(w.y);
    if (!d.explored.has(tileIndex(d.maze, tx, ty))) continue;
    const px = sx(state, w.x);
    const py = sy(state, w.y);
    ctx.save();
    // Vision cone in the facing direction.
    const cone = ctx.createRadialGradient(px, py, 6, px, py, 96);
    cone.addColorStop(0, 'rgba(255,93,108,0.30)');
    cone.addColorStop(1, 'rgba(255,93,108,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 96, w.facing - 0.52, w.facing + 0.52);
    ctx.closePath();
    ctx.fill();
    // Hooded sentry body.
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#5a3791';
    ctx.beginPath();
    ctx.moveTo(px - 14, py + 16);
    ctx.quadraticCurveTo(px - 15, py - 14, px, py - 19);
    ctx.quadraticCurveTo(px + 15, py - 14, px + 14, py + 16);
    ctx.quadraticCurveTo(px, py + 10, px - 14, py + 16);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1c1030';
    ctx.beginPath();
    ctx.arc(px, py - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    const eyeX = px + Math.cos(w.facing) * 3.5;
    const eyeY = py - 6 + Math.sin(w.facing) * 3.5;
    ctx.fillStyle = PALETTE.danger;
    ctx.shadowColor = PALETTE.danger;
    ctx.shadowBlur = 9 + Math.sin(now * 5) * 3;
    ctx.beginPath();
    ctx.arc(eyeX - 3.4, eyeY, 2.4, 0, Math.PI * 2);
    ctx.arc(eyeX + 3.4, eyeY, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx, state, now) {
  const p = state.player;
  const px = sx(state, p.x);
  const py = sy(state, p.y);
  const blink = state.time < p.invulnUntil && Math.floor(now * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  const bob = p.moving ? Math.abs(Math.sin(p.stepPhase)) * 3 : Math.sin(now * 2.2) * 1.2;
  // Shadow + cloak.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(px, py + 15, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b45a1b';
  ctx.beginPath();
  ctx.moveTo(px - 13, py + 15 - bob);
  ctx.quadraticCurveTo(px - 14, py - 8 - bob, px, py - 13 - bob);
  ctx.quadraticCurveTo(px + 14, py - 8 - bob, px + 13, py + 15 - bob);
  ctx.quadraticCurveTo(px, py + 9 - bob, px - 13, py + 15 - bob);
  ctx.fill();
  ctx.fillStyle = '#d97c2b';
  ctx.beginPath();
  ctx.moveTo(px - 8, py + 13 - bob);
  ctx.quadraticCurveTo(px, py - 10 - bob, px + 8, py + 13 - bob);
  ctx.quadraticCurveTo(px, py + 7 - bob, px - 8, py + 13 - bob);
  ctx.fill();
  // Head + hat brim.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.arc(px, py - 13 - bob, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e3f14';
  ctx.beginPath();
  ctx.ellipse(px, py - 18 - bob, 12, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(px - 6, py - 25 - bob, 12, 7);
  // Lantern held toward facing.
  const lx = px + Math.cos(p.facing) * 17;
  const ly = py - 4 - bob + Math.sin(p.facing) * 10;
  ctx.strokeStyle = '#8a5a1d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(px + Math.cos(p.facing) * 7, py - 8 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, 26);
  flame.addColorStop(0, 'rgba(255,214,140,0.95)');
  flame.addColorStop(0.35, 'rgba(255,184,77,0.55)');
  flame.addColorStop(1, 'rgba(255,184,77,0)');
  ctx.fillStyle = flame;
  ctx.fillRect(lx - 26, ly - 26, 52, 52);
  ctx.fillStyle = '#3d2c10';
  ctx.fillRect(lx - 5, ly - 8, 10, 15);
  ctx.fillStyle = PALETTE.amberSoft;
  ctx.fillRect(lx - 3, ly - 5, 6, 9);
  ctx.restore();
}

function drawParticles(ctx, state) {
  ctx.save();
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(sx(state, particle.x), sy(state, particle.y), particle.size * TILE, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLanternLight(ctx, state) {
  const p = state.player;
  const px = sx(state, p.x);
  const py = sy(state, p.y);
  const radius = state.depth.cfg.lantern * TILE;
  const warm = ctx.createRadialGradient(px, py, 10, px, py, radius);
  warm.addColorStop(0, 'rgba(255,190,90,0.20)');
  warm.addColorStop(0.55, 'rgba(255,170,70,0.07)');
  warm.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  const shade = ctx.createRadialGradient(px, py, radius * 0.62, px, py, radius * 1.55);
  shade.addColorStop(0, 'rgba(3,10,14,0)');
  shade.addColorStop(1, 'rgba(3,10,14,0.38)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, MAZE_W, VIEW_H);
}

function drawFloaters(ctx, state) {
  ctx.save();
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(f.text, sx(state, f.x) + 2, sy(state, f.y) + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx(state, f.x), sy(state, f.y));
  }
  ctx.restore();
}

// Edge compass: an arrow pinned inside the viewport pointing at the objective
// (nearest key, then the exit) with its distance — the exit is always findable.
function drawCompass(ctx, state, now) {
  if (state.mode !== 'playing' && state.mode !== 'paused') return;
  const target = objective(state);
  const tx = sx(state, target.x);
  const ty = sy(state, target.y);
  const margin = 54;
  const cx = Math.max(margin, Math.min(MAZE_W - margin, tx));
  const cy = Math.max(margin + 26, Math.min(VIEW_H - margin, ty));
  const onScreen = cx === tx && cy === ty;
  const angle = Math.atan2(ty - cy, tx - cx);
  const color = target.kind === 'EXIT' ? PALETTE.mint : PALETTE.brass;
  ctx.save();
  ctx.translate(cx, cy + (onScreen ? -46 + Math.sin(now * 4) * 4 : 0));
  ctx.fillStyle = 'rgba(5,18,23,0.88)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  roundRect(ctx, -46, -21, 92, 42, 10);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(-26, 0);
  ctx.rotate(onScreen ? Math.PI / 2 : angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = color;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(target.kind, -10, -1);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`${Math.round(target.dist)}m`, -10, 14);
  ctx.restore();
}

function drawObjectiveBanner(ctx, state) {
  if (state.mode !== 'playing' && state.mode !== 'paused') return;
  const d = state.depth;
  const text = d.keysGot >= d.keys.length
    ? 'OBJECTIVE · REACH THE EXIT GATE'
    : `OBJECTIVE · FIND BRASS KEYS ${d.keysGot}/${d.keys.length} TO UNLOCK THE EXIT`;
  ctx.save();
  ctx.font = '800 17px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 36;
  ctx.fillStyle = 'rgba(5,18,23,0.82)';
  ctx.strokeStyle = 'rgba(255,184,77,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, MAZE_W / 2 - w / 2, 14, w, 36, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.amberSoft;
  ctx.textAlign = 'center';
  ctx.fillText(text, MAZE_W / 2, 38);
  ctx.restore();
}

function drawToast(ctx, state) {
  if (!state.toast || state.time > state.toastUntil) return;
  if (state.mode !== 'playing') return;
  ctx.save();
  ctx.font = '700 18px system-ui, sans-serif';
  const w = ctx.measureText(state.toast).width + 40;
  ctx.fillStyle = 'rgba(5,18,23,0.9)';
  ctx.strokeStyle = PALETTE.panelEdge;
  roundRect(ctx, MAZE_W / 2 - w / 2, VIEW_H - 58, w, 40, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(state.toast, MAZE_W / 2, VIEW_H - 32);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
