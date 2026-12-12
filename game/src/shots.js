// Staged screenshot scenes (?shot=1..4). Each one builds a real run through the
// same setup/update/render code as normal play, then arranges a deterministic
// moment: explored map, keys, wardens, chalk and HUD all genuinely in state.
// The world is frozen while staging so screenshots are reproducible.

import { cellToTile, findTilePath, tileIndex } from './maze.js';
import { revealAround, setupDepth, toast } from './world.js';

function pathTiles(state, fromCell, toCell) {
  const a = cellToTile(fromCell.cx, fromCell.cy);
  const b = cellToTile(toCell.cx, toCell.cy);
  return [{ tx: a.tx, ty: a.ty }, ...(findTilePath(state.depth.maze, a.tx, a.ty, b.tx, b.ty) || [])];
}

function revealPath(state, path, radius) {
  for (const step of path) revealAround(state, step.tx + 0.5, step.ty + 0.5, radius);
}

function placePlayer(state, tile, facing) {
  state.player.x = tile.tx + 0.5;
  state.player.y = tile.ty + 0.5;
  state.player.facing = facing;
  state.camera.x = state.player.x;
  state.camera.y = state.player.y;
}

function chalkAlong(state, path, every) {
  for (let i = every; i < path.length; i += every) {
    state.depth.chalk.add(tileIndex(state.depth.maze, path[i].tx, path[i].ty));
  }
}

function takeKeys(state, count) {
  state.depth.keys.forEach((key, i) => { key.taken = i < count; key.seen = true; });
  state.depth.keysGot = count;
}

function takeGems(state, count) {
  state.depth.gems.forEach((gem, i) => { gem.taken = i < count; });
  state.gemsTotal = count;
}

// A warden staged a few tiles ahead of the player, facing them, cone visible.
function stageWardenNear(state, path, playerIndex, ahead) {
  const warden = state.depth.wardens[0];
  const spot = path[Math.min(path.length - 1, playerIndex + ahead)];
  warden.x = spot.tx + 0.5;
  warden.y = spot.ty + 0.5;
  warden.facing = Math.atan2(state.player.y - warden.y, state.player.x - warden.x);
  warden.pause = 999;
}

export function stageShot(state, shot) {
  state.frozen = true;
  if (shot === 1) {
    // Hero: mid-run on Depth 2 — charted map, one key banked, EXIT marked,
    // warden ahead, waypoint dotted toward the next corridor.
    state.depthIndex = 1;
    setupDepth(state, 1);
    const toExit = pathTiles(state, { cx: 0, cy: 0 }, state.depth.exit);
    const playerIndex = Math.floor(toExit.length * 0.42);
    revealPath(state, toExit.slice(0, playerIndex + 1), 2.6);
    const exitTile = cellToTile(state.depth.exit.cx, state.depth.exit.cy);
    revealAround(state, exitTile.tx + 0.5, exitTile.ty + 0.5, 2.4);
    const next = toExit[Math.min(toExit.length - 1, playerIndex + 4)];
    placePlayer(state, toExit[playerIndex], Math.atan2(next.ty - toExit[playerIndex].ty, next.tx - toExit[playerIndex].tx));
    revealAround(state, state.player.x, state.player.y, state.depth.cfg.lantern + 0.6);
    takeKeys(state, 1);
    takeGems(state, 7);
    chalkAlong(state, toExit.slice(0, playerIndex), 17);
    stageWardenNear(state, toExit, playerIndex, 7);
    const wpTile = toExit[Math.min(toExit.length - 1, playerIndex + 11)];
    state.depth.waypoint = { tx: wpTile.tx, ty: wpTile.ty, path: toExit.slice(playerIndex + 1, playerIndex + 12) };
    state.mode = 'playing';
    state.time = 187;
    state.distance = 342;
    state.hearts = 3;
    state.score = 1240;
    state.stamina = 72;
    toast(state, 'Brass key 1/2 — one more, then the EXIT', 999);
  } else if (shot === 2) {
    // Title over a fully charted Depth 1 backdrop.
    state.depthIndex = 0;
    setupDepth(state, 0);
    const { maze } = state.depth;
    for (let i = 0; i < maze.tileCols * maze.tileRows; i++) state.depth.explored.add(i);
    state.depth.seenExit = true;
    state.depth.keys.forEach((key) => { key.seen = true; });
    placePlayer(state, { tx: Math.floor(maze.tileCols / 2), ty: Math.floor(maze.tileRows / 2) }, -0.5);
    state.mode = 'title';
    state.time = 0;
    state.distance = 0;
    state.score = 0;
  } else if (shot === 3) {
    // Depth 3 at the locked gate: 2/3 keys, chalked route behind, warden closing in.
    // A seed offset whose exit sits mid-maze, so the gate stages centre-frame.
    state.depthIndex = 2;
    state.seed += 31337;
    setupDepth(state, 2);
    const toExit = pathTiles(state, { cx: 0, cy: 0 }, state.depth.exit);
    const playerIndex = Math.max(0, toExit.length - 11);
    revealPath(state, toExit.slice(0, playerIndex + 1), 2.4);
    const exitTile = cellToTile(state.depth.exit.cx, state.depth.exit.cy);
    revealAround(state, exitTile.tx + 0.5, exitTile.ty + 0.5, 3);
    placePlayer(state, toExit[playerIndex], Math.atan2(exitTile.ty + 0.5 - state.player.y, exitTile.tx + 0.5 - state.player.x));
    state.player.facing = Math.atan2(exitTile.ty - toExit[playerIndex].ty, exitTile.tx - toExit[playerIndex].tx);
    revealAround(state, state.player.x, state.player.y, state.depth.cfg.lantern + 0.6);
    takeKeys(state, 2);
    takeGems(state, 11);
    chalkAlong(state, toExit, 21);
    const behind = toExit[Math.max(0, playerIndex - 6)];
    const warden = state.depth.wardens[0];
    warden.x = behind.tx + 0.5;
    warden.y = behind.ty + 0.5;
    warden.facing = Math.atan2(state.player.y - warden.y, state.player.x - warden.x);
    state.mode = 'playing';
    state.time = 512;
    state.distance = 689;
    state.hearts = 2;
    state.score = 2380;
    state.stamina = 58;
    toast(state, 'EXIT locked — 1 brass key still hidden in the dark', 999);
  } else if (shot === 4) {
    // Victory: completed Depth 3 map behind the final tally.
    state.depthIndex = 2;
    setupDepth(state, 2);
    const { maze } = state.depth;
    for (let i = 0; i < maze.tileCols * maze.tileRows; i++) state.depth.explored.add(i);
    state.depth.seenExit = true;
    takeKeys(state, state.depth.keys.length);
    takeGems(state, 16);
    const exitTile = cellToTile(state.depth.exit.cx, state.depth.exit.cy);
    placePlayer(state, exitTile, -Math.PI / 2);
    state.mode = 'victory';
    state.time = 486;
    state.distance = 812;
    state.hearts = 2;
    state.score = 4210;
    state.stamina = 84;
  }
  return state;
}
