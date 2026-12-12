// LANTERN DEEP — shared constants: canvas geometry, palette, and the three depths.
// Everything visual or tunable lives here so the other modules stay single-purpose.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const MAZE_W = 856; // left viewport; the right 424px is the cartographer's panel
export const PANEL_X = MAZE_W;
export const PANEL_W = VIEW_W - MAZE_W;
export const TILE = 40; // pixels per maze tile in the viewport

export const PALETTE = {
  ink: '#07141a',
  ink2: '#0b1e26',
  panel: '#0a1a21',
  panelEdge: '#1d3d47',
  floor: '#1a4552',
  floorAlt: '#17404c',
  floorDim: '#12333f',
  wall: '#2c6478',
  wallTop: '#3d869c',
  wallDim: '#1e4757',
  wallDimTop: '#285c6e',
  unexplored: '#08161d',
  amber: '#ffb84d',
  amberSoft: '#ffd28a',
  brass: '#f2c14e',
  mint: '#4dffc3',
  mintDim: '#1f8f6e',
  gem: '#5ee7ff',
  gemPink: '#ff7ad9',
  danger: '#ff5d6c',
  violet: '#9b6bff',
  chalk: '#f4f1e6',
  text: '#eaf6f2',
  muted: '#9fc3c9',
  faint: '#5f8891',
};

// Each depth is a bigger, meaner maze: more keys to hunt, more wardens on patrol,
// and a shorter lantern radius so the map you draw matters more the deeper you go.
export const DEPTHS = [
  { name: 'Depth 1 — The Shallows', cols: 23, rows: 17, keys: 2, gems: 10, wardens: 2, braid: 0.16, lantern: 5.2 },
  { name: 'Depth 2 — The Sunken Stacks', cols: 29, rows: 21, keys: 2, gems: 14, wardens: 3, braid: 0.13, lantern: 4.7 },
  { name: 'Depth 3 — The Cartographer\'s Vault', cols: 35, rows: 25, keys: 3, gems: 18, wardens: 4, braid: 0.11, lantern: 4.2 },
];

export const PLAYER = {
  radius: 0.3, // in tiles
  speed: 4.3, // tiles per second
  sprintSpeed: 6.6,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  hearts: 3,
};

export const SCORE = { gem: 50, key: 150, depthClear: 500, wardenHit: -100, chalkFree: 0 };
export const WARDEN_TIME_PENALTY = 10; // seconds added when a warden catches you
export const DEFAULT_SEED = 20261212;
