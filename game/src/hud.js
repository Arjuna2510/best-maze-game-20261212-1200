// The cartographer's panel (right side): big readable HUD, the filling minimap,
// legend, controls and clickable buttons — plus title / pause / clear / victory /
// game-over overlays drawn over the maze viewport.

import { MAZE_W, PANEL_X, PANEL_W, VIEW_H, PALETTE, DEPTHS, PLAYER } from './config.js';
import { cellToTile, tileIndex } from './maze.js';
import { formatTime, objective, rankTitle } from './world.js';
import { drawKeyShape, roundRect } from './render.js';

const PAD = 20;
const INNER_X = PANEL_X + PAD;
const INNER_W = PANEL_W - PAD * 2;

export function drawPanel(ctx, state, now) {
  const d = state.depth;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(PANEL_X, 0, PANEL_W, VIEW_H);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(PANEL_X, 0, 2, VIEW_H);
  ctx.textAlign = 'left';

  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText('LANTERN DEEP', INNER_X, 40);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText("The Cartographer's Maze", INNER_X, 62);

  ctx.fillStyle = PALETTE.text;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`DEPTH ${state.depthIndex + 1} / ${DEPTHS.length}`, INNER_X, 100);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(d.cfg.name.split('—')[1].trim(), INNER_X + 196, 100);

  // Timed + counted run, huge enough to read at thumbnail size.
  statBox(ctx, INNER_X, 116, 184, 'TIME', formatTime(state.time), PALETTE.text);
  statBox(ctx, INNER_X + 200, 116, 184, 'STEPS', String(Math.floor(state.distance)), PALETTE.text);

  // Keys, gems, hearts, score.
  const rowY = 196;
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('BRASS KEYS', INNER_X, rowY);
  for (let i = 0; i < d.keys.length; i++) {
    drawKeyShape(ctx, INNER_X + 22 + i * 46, rowY + 24, 1.15, i < d.keysGot ? PALETTE.brass : 'rgba(159,195,201,0.35)');
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(`${d.keysGot}/${d.keys.length}`, INNER_X + 22 + d.keys.length * 46 + 6, rowY + 32);

  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('GEMS', INNER_X + 218, rowY);
  drawGemIcon(ctx, INNER_X + 232, rowY + 24, 11, PALETTE.gem);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(String(state.gemsTotal), INNER_X + 252, rowY + 32);

  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('HEARTS', INNER_X, rowY + 66);
  for (let i = 0; i < PLAYER.hearts; i++) {
    drawHeart(ctx, INNER_X + 18 + i * 36, rowY + 88, 13, i < state.hearts ? PALETTE.danger : 'rgba(159,195,201,0.25)');
  }
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('SCORE', INNER_X + 218, rowY + 66);
  ctx.fillStyle = PALETTE.amberSoft;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(String(state.score), INNER_X + 218, rowY + 96);

  // Sprint stamina.
  const stamY = rowY + 118;
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(state.exhausted ? 'SPRINT · EXHAUSTED' : 'SPRINT · SHIFT', INNER_X, stamY);
  ctx.fillStyle = 'rgba(159,195,201,0.18)';
  roundRect(ctx, INNER_X, stamY + 6, INNER_W, 10, 5);
  ctx.fill();
  ctx.fillStyle = state.exhausted ? PALETTE.danger : PALETTE.amber;
  roundRect(ctx, INNER_X, stamY + 6, Math.max(10, (INNER_W * state.stamina) / PLAYER.staminaMax), 10, 5);
  ctx.fill();

  drawMinimap(ctx, state, now, stamY + 34);
  drawPanelFooter(ctx, state);
  ctx.restore();
}

function statBox(ctx, x, y, w, label, value, color) {
  ctx.fillStyle = 'rgba(159,195,201,0.07)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, 62, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 14, y + 22);
  ctx.fillStyle = color;
  ctx.font = '800 32px ui-monospace, monospace';
  ctx.fillText(value, x + 14, y + 54);
}

function drawGemIcon(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.75, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.75, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.85);
  ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.25, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.25, x + r * 1.5, y - r * 0.1, x, y + r * 0.85);
  ctx.fill();
  ctx.restore();
}

// The map that fills as you go: explored corridors light up, unexplored stays ink.
// Player, seen keys, the EXIT, chalk marks and wardens are marked once known.
function drawMinimap(ctx, state, now, topY) {
  const d = state.depth;
  const { maze } = d;
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP · FILLS AS YOU EXPLORE', INNER_X, topY);
  const exploredPct = Math.round((d.explored.size / (maze.tileCols * maze.tileRows)) * 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`${exploredPct}% charted`, INNER_X + INNER_W, topY);
  ctx.textAlign = 'left';

  const boxY = topY + 10;
  const boxH = 252;
  ctx.fillStyle = '#06131a';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  roundRect(ctx, INNER_X, boxY, INNER_W, boxH, 10);
  ctx.fill();
  ctx.stroke();

  const scale = Math.min((INNER_W - 16) / maze.tileCols, (boxH - 16) / maze.tileRows);
  const ox = INNER_X + (INNER_W - maze.tileCols * scale) / 2;
  const oy = boxY + (boxH - maze.tileRows * scale) / 2;
  state.ui.minimap = { x: ox, y: oy, scale, tileCols: maze.tileCols, tileRows: maze.tileRows };

  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (!d.explored.has(tileIndex(maze, tx, ty))) continue;
      const wall = maze.tiles[tileIndex(maze, tx, ty)] === 1;
      ctx.fillStyle = wall ? '#1d4553' : '#7fd8c9';
      ctx.fillRect(ox + tx * scale, oy + ty * scale, Math.ceil(scale), Math.ceil(scale));
    }
  }
  // Chalk marks.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 1.8;
  for (const idx of d.chalk) {
    const tx = idx % maze.tileCols;
    const ty = Math.floor(idx / maze.tileCols);
    const px = ox + (tx + 0.5) * scale;
    const py = oy + (ty + 0.5) * scale;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 4); ctx.lineTo(px + 4, py + 4);
    ctx.moveTo(px + 4, py - 4); ctx.lineTo(px - 4, py + 4);
    ctx.stroke();
  }
  // Waypoint flag.
  if (d.waypoint) {
    const px = ox + (d.waypoint.tx + 0.5) * scale;
    const py = oy + (d.waypoint.ty + 0.5) * scale;
    ctx.fillStyle = PALETTE.gem;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Seen keys.
  for (const key of d.keys) {
    if (key.taken || !key.seen) continue;
    const t = cellToTile(key.cx, key.cy);
    const px = ox + (t.tx + 0.5) * scale;
    const py = oy + (t.ty + 0.5) * scale;
    ctx.fillStyle = PALETTE.brass;
    ctx.strokeStyle = '#5c430a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Wardens on charted ground.
  for (const w of d.wardens) {
    if (!d.explored.has(tileIndex(maze, Math.floor(w.x), Math.floor(w.y)))) continue;
    ctx.fillStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.arc(ox + w.x * scale, oy + w.y * scale, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // EXIT marker with label, once seen.
  if (d.seenExit) {
    const t = cellToTile(d.exit.cx, d.exit.cy);
    const px = ox + (t.tx + 0.5) * scale;
    const py = oy + (t.ty + 0.5) * scale;
    const pulse = 1 + Math.sin(now * 4) * 0.18;
    ctx.fillStyle = PALETTE.mint;
    ctx.strokeStyle = '#04382a';
    ctx.lineWidth = 1.6;
    roundRect(ctx, px - 8 * pulse, py - 8 * pulse, 16 * pulse, 16 * pulse, 4);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 15px system-ui, sans-serif';
    const labelW = ctx.measureText('EXIT').width + 14;
    const lx = Math.max(INNER_X + 4, Math.min(INNER_X + INNER_W - labelW - 4, px - labelW / 2));
    const ly = py > boxY + boxH - 44 ? py - 40 : py + 14;
    ctx.fillStyle = 'rgba(4,26,20,0.94)';
    ctx.strokeStyle = PALETTE.mint;
    roundRect(ctx, lx, ly, labelW, 24, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.mint;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', lx + labelW / 2, ly + 17);
    ctx.textAlign = 'left';
  }
  // Player dot, pulsing amber.
  const px = ox + state.player.x * scale;
  const py = oy + state.player.y * scale;
  ctx.fillStyle = 'rgba(255,184,77,0.35)';
  ctx.beginPath();
  ctx.arc(px, py, 9 + Math.sin(now * 4) * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.strokeStyle = '#5c3405';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(px, py, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawPanelFooter(ctx, state) {
  const target = objective(state);
  const y = VIEW_H - 118;
  ctx.fillStyle = target.kind === 'EXIT' ? PALETTE.mint : PALETTE.brass;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const label = state.depth.keysGot >= state.depth.keys.length
    ? `▸ EXIT gate open · ${Math.round(target.dist)}m`
    : `▸ Nearest key · ${Math.round(target.dist)}m · exit locked`;
  ctx.fillText(label, INNER_X, y);

  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText('WASD/arrows move · Shift sprint · C chalk mark', INNER_X, y + 24);
  ctx.fillText('Click a corridor (or the map) to auto-walk there', INNER_X, y + 44);

  // Clickable buttons; rects are read by main.js click handling.
  state.ui.buttons = [];
  const labels = [
    { id: 'chalk', text: '✕ CHALK (C)' },
    { id: 'pause', text: state.mode === 'paused' ? '▶ RESUME' : '❚❚ PAUSE' },
    { id: 'mute', text: state.muted ? 'SOUND OFF' : 'SOUND ON' },
  ];
  const bw = (INNER_W - 16) / 3;
  labels.forEach((button, i) => {
    const bx = INNER_X + i * (bw + 8);
    const by = VIEW_H - 44;
    ctx.fillStyle = 'rgba(159,195,201,0.09)';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    roundRect(ctx, bx, by, bw, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(button.text, bx + bw / 2, by + 21);
    ctx.textAlign = 'left';
    state.ui.buttons.push({ id: button.id, x: bx, y: by, w: bw, h: 32 });
  });
}

// ---- Overlays over the maze viewport ---------------------------------------

function overlayCard(ctx, w, h) {
  ctx.fillStyle = 'rgba(4,14,19,0.52)';
  ctx.fillRect(0, 0, MAZE_W, VIEW_H);
  const x = MAZE_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  ctx.fillStyle = 'rgba(8,26,34,0.96)';
  ctx.strokeStyle = 'rgba(255,184,77,0.6)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();
  return { x, y, w, h };
}

export function drawOverlay(ctx, state, now) {
  if (state.mode === 'title') drawTitle(ctx, state, now);
  else if (state.mode === 'paused') drawPaused(ctx, state);
  else if (state.mode === 'clear') drawClear(ctx, state, now);
  else if (state.mode === 'victory') drawVictory(ctx, state, now);
  else if (state.mode === 'gameover') drawGameOver(ctx, state, now);
}

function drawTitle(ctx, state, now) {
  const card = overlayCard(ctx, 640, 560);
  const cx = MAZE_W / 2;
  ctx.textAlign = 'center';
  // Lantern mark.
  const ly = card.y + 74;
  const glow = ctx.createRadialGradient(cx, ly, 2, cx, ly, 54);
  glow.addColorStop(0, 'rgba(255,214,140,0.9)');
  glow.addColorStop(1, 'rgba(255,184,77,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 54, ly - 54, 108, 108);
  ctx.fillStyle = '#3d2c10';
  ctx.fillRect(cx - 11, ly - 18, 22, 34);
  ctx.fillStyle = PALETTE.amberSoft;
  ctx.fillRect(cx - 7, ly - 12, 14, 22);
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, ly - 22, 9, Math.PI, 0);
  ctx.stroke();

  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('LANTERN DEEP', cx, card.y + 168);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText("The Cartographer's Maze", cx, card.y + 200);

  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Chart three depths by lantern light. Collect every brass key,', cx, card.y + 240);
  ctx.fillText('unlock the EXIT gate, and mind the wardens on patrol.', cx, card.y + 266);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Your map fills in as you explore — chalk your wrong turns.', cx, card.y + 292);

  const rows = [
    ['WASD / Arrows', 'move (wall-slide)'],
    ['Shift', 'sprint (stamina)'],
    ['C / right-click', 'chalk mark'],
    ['Click corridor or map', 'auto-walk waypoint'],
    ['P / Esc · M · R', 'pause · mute · restart'],
  ];
  ctx.font = '600 16px system-ui, sans-serif';
  rows.forEach(([key, what], i) => {
    const ry = card.y + 332 + i * 27;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.amberSoft;
    ctx.fillText(key, cx - 16, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(what, cx + 16, ry);
  });
  ctx.textAlign = 'center';
  const pulse = 0.72 + Math.sin(now * 3.4) * 0.28;
  ctx.fillStyle = `rgba(77,255,195,${pulse.toFixed(3)})`;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('ENTER — begin Depth 1', cx, card.y + 520);
}

function drawPaused(ctx, state) {
  overlayCard(ctx, 420, 240);
  const cx = MAZE_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 42px Georgia, serif';
  ctx.fillText('PAUSED', cx, VIEW_H / 2 - 30);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(`Depth ${state.depthIndex + 1} · ${formatTime(state.time)} · ${Math.floor(state.distance)} steps`, cx, VIEW_H / 2 + 8);
  ctx.fillStyle = PALETTE.mint;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('P / Esc — resume · R — restart run', cx, VIEW_H / 2 + 52);
}

function drawClear(ctx, state, now) {
  const stats = state.clearStats;
  overlayCard(ctx, 520, 380);
  const cx = MAZE_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.mint;
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText(`DEPTH ${stats.depth} CHARTED!`, cx, VIEW_H / 2 - 110);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(`Depth time ${formatTime(stats.depthTime)} · ${stats.depthSteps} steps`, cx, VIEW_H / 2 - 58);
  ctx.fillText(`Time bonus +${stats.timeBonus} · Score ${state.score}`, cx, VIEW_H / 2 - 24);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('The next depth is larger, darker, and better guarded.', cx, VIEW_H / 2 + 24);
  const pulse = 0.72 + Math.sin(now * 3.4) * 0.28;
  ctx.fillStyle = `rgba(77,255,195,${pulse.toFixed(3)})`;
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText(`ENTER — descend to Depth ${stats.depth + 1}`, cx, VIEW_H / 2 + 96);
}

function statsTable(ctx, state, topY) {
  const cx = MAZE_W / 2;
  const rows = [
    ['Total time', formatTime(state.time)],
    ['Steps', String(Math.floor(state.distance))],
    ['Gems collected', String(state.gemsTotal)],
    ['Hearts left', `${state.hearts} / ${PLAYER.hearts}`],
    ['Final score', String(state.score)],
  ];
  ctx.font = '600 20px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const ry = topY + i * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(label, cx - 18, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = i === rows.length - 1 ? PALETTE.amberSoft : PALETTE.text;
    ctx.font = i === rows.length - 1 ? '800 24px system-ui, sans-serif' : '600 20px system-ui, sans-serif';
    ctx.fillText(value, cx + 18, ry);
    ctx.font = '600 20px system-ui, sans-serif';
  });
  ctx.textAlign = 'center';
}

function drawVictory(ctx, state, now) {
  overlayCard(ctx, 560, 540);
  const cx = MAZE_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.mint;
  ctx.font = '700 52px Georgia, serif';
  ctx.fillText('THE VAULT IS OPEN!', cx, VIEW_H / 2 - 196);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('All three depths charted — the map is complete.', cx, VIEW_H / 2 - 160);
  statsTable(ctx, state, VIEW_H / 2 - 104);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText(`Rank: ${rankTitle(state)}`, cx, VIEW_H / 2 + 118);
  const pulse = 0.72 + Math.sin(now * 3.4) * 0.28;
  ctx.fillStyle = `rgba(77,255,195,${pulse.toFixed(3)})`;
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText('R / ENTER — PLAY AGAIN', cx, VIEW_H / 2 + 176);
}

function drawGameOver(ctx, state, now) {
  overlayCard(ctx, 520, 460);
  const cx = MAZE_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = '700 50px Georgia, serif';
  ctx.fillText('THE LANTERN DIES', cx, VIEW_H / 2 - 156);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText(`The wardens of Depth ${state.depthIndex + 1} keep their secret.`, cx, VIEW_H / 2 - 120);
  statsTable(ctx, state, VIEW_H / 2 - 66);
  const pulse = 0.72 + Math.sin(now * 3.4) * 0.28;
  ctx.fillStyle = `rgba(77,255,195,${pulse.toFixed(3)})`;
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText('R / ENTER — TRY AGAIN', cx, VIEW_H / 2 + 158);
}
