// Emberwick Labyrinth — tuning knobs in one place: the five courts, the
// lantern economy, movement speeds and the palette every renderer shares.

export const VIEW = {
  width: 1280,
  height: 800,
  mazeWidth: 884, // left viewport; the right 396px is the panel
  cell: 50, // world pixels per maze cell
};

export const COURTS = [
  { name: 'Court I — The Moss Gate', cols: 15, rows: 11, shards: 2, wisps: 1, oilFlasks: 2, thorns: 2, braid: 0.10 },
  { name: 'Court II — The Sunken Stair', cols: 19, rows: 13, shards: 3, wisps: 2, oilFlasks: 3, thorns: 4, braid: 0.12 },
  { name: 'Court III — The Bell Hollow', cols: 23, rows: 15, shards: 3, wisps: 3, oilFlasks: 3, thorns: 6, braid: 0.13 },
  { name: 'Court IV — The Thorn Gallery', cols: 27, rows: 17, shards: 4, wisps: 4, oilFlasks: 4, thorns: 8, braid: 0.14 },
  { name: 'Court V — The Ember Heart', cols: 31, rows: 19, shards: 4, wisps: 5, oilFlasks: 5, thorns: 10, braid: 0.15 },
];

export const LANTERN = {
  maxOil: 100,
  drainPerSecond: 0.62,
  sprintDrainPerSecond: 1.9,
  stepCost: 0.05,
  flaskRefill: 34,
  wispHitCost: 16,
  thornCost: 7,
  fullRadius: 4.6, // sight radius in cells on a full lantern
  dyingRadius: 2.1, // sight radius as the oil runs out
  flareRadius: 7.5,
  flareSeconds: 4,
};

export const TOOLS = {
  chalkPerCourt: 14,
  flaresPerCourt: 3,
};

export const MOVE = {
  cellsPerSecond: 6.2,
  sprintCellsPerSecond: 9.4,
  wispCellsPerSecond: 2.6,
  invulnerableSeconds: 1.6,
};

export const SCORE = {
  shard: 150,
  courtClear: 400,
  oilLeftPerPoint: 4,
  underParPerSecond: 6,
  chalkSaved: 5,
};

export const PALETTE = {
  night: '#0d1020',
  panel: '#171b30',
  panelEdge: '#2b3157',
  ink: '#e8e4d8',
  dimInk: '#9aa0bd',
  gold: '#f2c14e',
  ember: '#ff9a3d',
  flame: '#ffd97a',
  moss: '#5f8f5a',
  stone: '#4d557f',
  stoneDark: '#333a5e',
  floor: '#2e3460',
  floorAlt: '#2a3057',
  wisp: '#8fd8ff',
  danger: '#ff6b6b',
  chalk: '#f4f1e6',
};

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];
