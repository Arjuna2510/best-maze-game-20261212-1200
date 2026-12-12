// Maze generation and pathfinding.
// A maze is a cols x rows grid of cells; each cell carries a wall bitmask.
// `tiles` expands it to a (2*cols+1) x (2*rows+1) tile grid (1 = wall, 0 = floor)
// which is what collision, rendering, fog and the minimap all read.

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export function generateMaze(cols, rows, rng, braidChance) {
  const cells = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const visited = new Uint8Array(cols * rows);
  const stack = [0];
  visited[0] = 1;
  // Recursive-backtracker carve: a perfect maze first...
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ d, nx, ny });
    }
    if (options.length === 0) { stack.pop(); continue; }
    const { d, nx, ny } = rng.pick(options);
    cells[cur] &= ~d.wall;
    cells[ny * cols + nx] &= ~d.opposite;
    visited[ny * cols + nx] = 1;
    stack.push(ny * cols + nx);
  }
  // ...then braid: knock through some dead-end walls so loops exist and a wrong
  // turn is a detour with choices, not a long forced backtrack. Wardens use these too.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const open = DIRS.filter((d) => !(cells[i] & d.wall)).length;
      if (open !== 1 || !rng.chance(braidChance)) continue;
      const closed = DIRS.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return (cells[i] & d.wall) && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (closed.length === 0) continue;
      const d = rng.pick(closed);
      cells[i] &= ~d.wall;
      cells[(y + d.dy) * cols + (x + d.dx)] &= ~d.opposite;
    }
  }
  return { cols, rows, cells, tiles: cellsToTiles(cols, rows, cells), tileCols: cols * 2 + 1, tileRows: rows * 2 + 1 };
}

function cellsToTiles(cols, rows, cells) {
  const tc = cols * 2 + 1;
  const tr = rows * 2 + 1;
  const tiles = new Uint8Array(tc * tr).fill(1);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      tiles[(y * 2 + 1) * tc + (x * 2 + 1)] = 0;
      if (!(cells[i] & WALL_E)) tiles[(y * 2 + 1) * tc + (x * 2 + 2)] = 0;
      if (!(cells[i] & WALL_S)) tiles[(y * 2 + 2) * tc + (x * 2 + 1)] = 0;
    }
  }
  return tiles;
}

export const cellToTile = (cx, cy) => ({ tx: cx * 2 + 1, ty: cy * 2 + 1 });
export const tileIndex = (maze, tx, ty) => ty * maze.tileCols + tx;

export function isWallTile(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.tileCols || ty >= maze.tileRows) return true;
  return maze.tiles[ty * maze.tileCols + tx] === 1;
}

// Breadth-first distances over cells from (sx, sy); used to place the exit, keys,
// gems and warden patrols far enough apart to force real route choices.
export function cellDistances(maze, sx, sy) {
  const { cols, rows, cells } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (const d of DIRS) {
      if (cells[cur] & d.wall) continue;
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      const ni = ny * cols + nx;
      if (dist[ni] === -1) { dist[ni] = dist[cur] + 1; queue.push(ni); }
    }
  }
  return dist;
}

// A* over tiles. Powers click-to-walk waypoints and warden patrol routes.
// Returns a list of {tx, ty} from start (exclusive) to goal (inclusive), or null.
export function findTilePath(maze, sx, sy, gx, gy) {
  if (isWallTile(maze, gx, gy)) return null;
  const { tileCols, tileRows } = maze;
  const start = sy * tileCols + sx;
  const goal = gy * tileCols + gx;
  if (start === goal) return [];
  const cameFrom = new Int32Array(tileCols * tileRows).fill(-2);
  const gScore = new Float64Array(tileCols * tileRows).fill(Infinity);
  const heap = [[Math.abs(gx - sx) + Math.abs(gy - sy), start]];
  cameFrom[start] = -1;
  gScore[start] = 0;
  const push = (f, i) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  while (heap.length > 0) {
    const [, cur] = pop();
    if (cur === goal) {
      const path = [];
      let node = cur;
      while (node !== start && node !== -1) {
        path.push({ tx: node % tileCols, ty: Math.floor(node / tileCols) });
        node = cameFrom[node];
      }
      return path.reverse();
    }
    const cx = cur % tileCols;
    const cy = Math.floor(cur / tileCols);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (isWallTile(maze, nx, ny)) continue;
      const ni = ny * tileCols + nx;
      const g = gScore[cur] + 1;
      if (g < gScore[ni]) {
        gScore[ni] = g;
        cameFrom[ni] = cur;
        push(g + Math.abs(gx - nx) + Math.abs(gy - ny), ni);
      }
    }
  }
  return null;
}
