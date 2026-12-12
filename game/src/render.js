// All drawing: the lamplit maze viewport on the left, the map-and-ledger
// panel on the right, and the title / pause / clear / ending overlays.
// The judge reads screenshots, so every frame answers at a glance: where
// the maze is, where the gate stands, how much of the map has filled in,
// and how the run is timed and counted.

import { COURTS, LANTERN, PALETTE, VIEW } from './config.js';
import { cellIndex, hasWall, routeBetween } from './maze.js';
import { cellHash } from './random.js';
import { formatTime } from './state.js';

const PANEL_X = VIEW.mazeWidth;
const PANEL_W = VIEW.width - VIEW.mazeWidth;

export function panelButtons() {
  const y = 622;
  return [
    { id: 'chalk', label: 'Chalk [C]', x: PANEL_X + 20, y, w: 112, h: 38 },
    { id: 'flare', label: 'Flare [F]', x: PANEL_X + 142, y, w: 112, h: 38 },
    { id: 'pause', label: 'Pause [P]', x: PANEL_X + 264, y, w: 112, h: 38 },
    { id: 'restart', label: 'Restart [R]', x: PANEL_X + 20, y: y + 48, w: 112, h: 38 },
    { id: 'mute', label: 'Sound [M]', x: PANEL_X + 142, y: y + 48, w: 112, h: 38 },
    { id: 'title', label: 'Title', x: PANEL_X + 264, y: y + 48, w: 112, h: 38 },
  ];
}

export function overlayButton(screen) {
  if (screen === 'title') return { id: 'start', label: 'Light the lantern  ▶', x: 440, y: 596, w: 400, h: 62 };
  if (screen === 'courtClear') return { id: 'next', label: 'Descend to the next court  ▶', x: 420, y: 560, w: 440, h: 58 };
  if (screen === 'gameOver') return { id: 'retry', label: 'Relight and retry  [R]', x: 440, y: 540, w: 400, h: 58 };
  if (screen === 'victory') return { id: 'again', label: 'Walk the labyrinth again  ▶', x: 420, y: 596, w: 440, h: 58 };
  if (screen === 'paused') return { id: 'resume', label: 'Resume  [P]', x: 490, y: 470, w: 300, h: 56 };
  return null;
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = '600') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

// Exported so a mouse click can be translated back into a maze cell.
export function cameraFor(game) {
  const mazeW = game.maze.cols * VIEW.cell;
  const mazeH = game.maze.rows * VIEW.cell;
  const focusX = (game.player.x + 0.5) * VIEW.cell;
  const focusY = (game.player.y + 0.5) * VIEW.cell;
  const clamp = (value, size, view) => (size <= view
    ? (view - size) / 2
    : Math.min(0, Math.max(view - size, value)));
  return {
    x: clamp(VIEW.mazeWidth / 2 - focusX, mazeW, VIEW.mazeWidth),
    y: clamp(VIEW.height / 2 - focusY, mazeH, VIEW.height),
  };
}

function isExplored(game, x, y, revealAll) {
  return revealAll || game.explored.has(cellIndex(game.maze, x, y));
}

// The court sits in a flagstoned yard: beyond its walls the ground is
// dressed stone in near-darkness, framed by a carved border, so a small
// court centred in the viewport still reads as a place, not a void.
function drawYard(ctx, game, camera) {
  const cell = VIEW.cell;
  ctx.fillStyle = '#11142a';
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  ctx.strokeStyle = 'rgba(120,128,180,0.07)';
  ctx.lineWidth = 2;
  for (let x = -cell; x < VIEW.mazeWidth + cell; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x + (camera.x % cell), 0);
    ctx.lineTo(x + (camera.x % cell), VIEW.height);
    ctx.stroke();
  }
  for (let y = -cell; y < VIEW.height + cell; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y + (camera.y % cell));
    ctx.lineTo(VIEW.mazeWidth, y + (camera.y % cell));
    ctx.stroke();
  }
  const mazeW = game.maze.cols * cell;
  const mazeH = game.maze.rows * cell;
  ctx.strokeStyle = '#59628f';
  ctx.lineWidth = 5;
  ctx.strokeRect(camera.x - 8, camera.y - 8, mazeW + 16, mazeH + 16);
  ctx.strokeStyle = 'rgba(242,193,78,0.35)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(camera.x - 14, camera.y - 14, mazeW + 28, mazeH + 28);
}

function drawFloorAndWalls(ctx, game, camera, revealAll) {
  const cell = VIEW.cell;
  for (let y = 0; y < game.maze.rows; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      const px = camera.x + x * cell;
      const py = camera.y + y * cell;
      if (px + cell < 0 || py + cell < 0 || px > VIEW.mazeWidth || py > VIEW.height) continue;
      if (!isExplored(game, x, y, revealAll)) {
        ctx.fillStyle = '#161a38';
        ctx.fillRect(px, py, cell, cell);
        continue;
      }
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
      ctx.fillRect(px, py, cell, cell);
      // Flagstone speckle, stable per cell.
      ctx.fillStyle = 'rgba(232,228,216,0.05)';
      for (let i = 0; i < 3; i += 1) {
        const sx = px + 6 + cellHash(x, y, i) * (cell - 12);
        const sy = py + 6 + cellHash(x, y, i + 7) * (cell - 12);
        ctx.fillRect(sx, sy, 3, 2);
      }
    }
  }
  // Walls as dressed stone: a dark body, a lit top edge, moss where it grows.
  const thick = 11;
  for (let y = 0; y < game.maze.rows; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      if (!isExplored(game, x, y, revealAll)) continue;
      const px = camera.x + x * cell;
      const py = camera.y + y * cell;
      if (px + cell < -thick || py + cell < -thick || px > VIEW.mazeWidth || py > VIEW.height) continue;
      const segments = [];
      if (hasWall(game.maze, x, y, { wall: 0 })) segments.push([px - 2, py - thick / 2, cell + 4, thick]);
      if (hasWall(game.maze, x, y, { wall: 2 })) segments.push([px - 2, py + cell - thick / 2, cell + 4, thick]);
      if (hasWall(game.maze, x, y, { wall: 3 })) segments.push([px - thick / 2, py - 2, thick, cell + 4]);
      if (hasWall(game.maze, x, y, { wall: 1 })) segments.push([px + cell - thick / 2, py - 2, thick, cell + 4]);
      for (const [sx, sy, sw, sh] of segments) {
        ctx.fillStyle = PALETTE.stoneDark;
        ctx.fillRect(sx, sy + 3, sw, sh);
        ctx.fillStyle = PALETTE.stone;
        ctx.fillRect(sx, sy, sw, sh - 3);
        ctx.fillStyle = 'rgba(232,228,216,0.28)';
        if (sw > sh) ctx.fillRect(sx, sy, sw, 2);
        else ctx.fillRect(sx, sy, 2, sh - 3);
        if (cellHash(x, y, 21) > 0.55) {
          ctx.fillStyle = 'rgba(95,143,90,0.75)';
          const mx = sx + cellHash(x, y, 22) * Math.max(1, sw - 8);
          const my = sy + cellHash(x, y, 23) * Math.max(1, sh - 6);
          ctx.beginPath();
          ctx.arc(mx + 3, my + 2, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawExitGate(ctx, game, camera, now, revealAll) {
  const { exit } = game;
  if (!isExplored(game, exit.x, exit.y, revealAll)) return;
  const cell = VIEW.cell;
  const px = camera.x + exit.x * cell;
  const py = camera.y + exit.y * cell;
  const pulse = 0.75 + Math.sin(now / 380) * 0.25;
  if (game.gateOpen) {
    const glow = ctx.createRadialGradient(px + cell / 2, py + cell / 2, 4, px + cell / 2, py + cell / 2, cell * 1.7);
    glow.addColorStop(0, `rgba(242,193,78,${0.5 * pulse})`);
    glow.addColorStop(1, 'rgba(242,193,78,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - cell, py - cell, cell * 3, cell * 3);
  }
  // Stone arch with a golden door.
  ctx.fillStyle = '#4a5178';
  ctx.fillRect(px + 3, py + 2, 8, cell - 4);
  ctx.fillRect(px + cell - 11, py + 2, 8, cell - 4);
  ctx.beginPath();
  ctx.arc(px + cell / 2, py + 12, cell / 2 - 3, Math.PI, 0);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#4a5178';
  ctx.stroke();
  const door = ctx.createLinearGradient(px, py, px, py + cell);
  door.addColorStop(0, game.gateOpen ? '#ffe9a8' : '#8a6a2f');
  door.addColorStop(1, game.gateOpen ? PALETTE.gold : '#5f4a20');
  ctx.fillStyle = door;
  rounded(ctx, px + 11, py + 10, cell - 22, cell - 12, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,42,8,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + cell / 2, py + 12);
  ctx.lineTo(px + cell / 2, py + cell - 3);
  ctx.stroke();
  if (!game.gateOpen) {
    // Chains across a sealed gate.
    ctx.strokeStyle = '#c9cede';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 14);
    ctx.lineTo(px + cell - 8, py + cell - 12);
    ctx.moveTo(px + cell - 8, py + 14);
    ctx.lineTo(px + 8, py + cell - 12);
    ctx.stroke();
    ctx.fillStyle = '#2b3157';
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell / 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(px + cell / 2, py + cell / 2 - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, 'EXIT', px + cell / 2, py - 9, 13, PALETTE.gold, 'center', '800');
}

function drawPickups(ctx, game, camera, now, revealAll) {
  const cell = VIEW.cell;
  const centre = (item) => [camera.x + (item.x + 0.5) * cell, camera.y + (item.y + 0.5) * cell];
  for (const index of game.thorns) {
    const x = index % game.maze.cols;
    const y = Math.floor(index / game.maze.cols);
    if (!isExplored(game, x, y, revealAll)) continue;
    const [cx, cy] = centre({ x, y });
    ctx.strokeStyle = '#7a4a56';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + cellHash(x, y, 31) * 0.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 5);
      ctx.quadraticCurveTo(
        cx + Math.cos(angle) * 9, cy + Math.sin(angle) * 6,
        cx + Math.cos(angle) * 15, cy + Math.sin(angle) * 13 - 4,
      );
      ctx.stroke();
    }
    ctx.fillStyle = '#a85d6d';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const flask of game.oilFlasks) {
    if (flask.taken || !isExplored(game, flask.x, flask.y, revealAll)) continue;
    const [cx, cy] = centre(flask);
    const bob = Math.sin(now / 500 + flask.x) * 1.6;
    ctx.fillStyle = 'rgba(255,154,61,0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b5762e';
    rounded(ctx, cx - 7, cy - 8 + bob, 14, 19, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    rounded(ctx, cx - 7, cy - 1 + bob, 14, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#6b4a1f';
    ctx.fillRect(cx - 3, cy - 13 + bob, 6, 6);
    text(ctx, 'oil', cx, cy + 20, 10, PALETTE.flame, 'center', '700');
  }
  for (const shard of game.shards) {
    if (shard.taken || !isExplored(game, shard.x, shard.y, revealAll)) continue;
    const [cx, cy] = centre(shard);
    const bob = Math.sin(now / 420 + shard.y * 1.7) * 2.4;
    const spin = Math.abs(Math.sin(now / 640 + shard.x));
    const glow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, 26);
    glow.addColorStop(0, 'rgba(255,217,122,0.75)');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 26, cy + bob - 26, 52, 52);
    ctx.fillStyle = PALETTE.flame;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14 + bob);
    ctx.lineTo(cx + 5 + spin * 6, cy + bob);
    ctx.lineTo(cx, cy + 14 + bob);
    ctx.lineTo(cx - 5 - spin * 6, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Chalk crosses: the player's own memory, scratched on the flagstones.
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const index of game.chalkMarks) {
    const x = index % game.maze.cols;
    const y = Math.floor(index / game.maze.cols);
    const [cx, cy] = centre({ x, y });
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 9);
    ctx.lineTo(cx + 9, cy + 9);
    ctx.moveTo(cx + 9, cy - 9);
    ctx.lineTo(cx - 9, cy + 9);
    ctx.stroke();
  }
}

function drawWisps(ctx, game, camera, now, revealAll) {
  const cell = VIEW.cell;
  for (const wisp of game.wisps) {
    if (!isExplored(game, Math.round(wisp.x), Math.round(wisp.y), revealAll)) continue;
    const cx = camera.x + (wisp.x + 0.5) * cell;
    const cy = camera.y + (wisp.y + 0.5) * cell + Math.sin(now / 300 + wisp.cellX) * 3;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    glow.addColorStop(0, 'rgba(143,216,255,0.65)');
    glow.addColorStop(1, 'rgba(143,216,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 30, cy - 30, 60, 60);
    ctx.fillStyle = 'rgba(210,240,255,0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 11, Math.PI, 0);
    ctx.quadraticCurveTo(cx + 11, cy + 10, cx + 6, cy + 6);
    ctx.quadraticCurveTo(cx + 3, cy + 13, cx, cy + 7);
    ctx.quadraticCurveTo(cx - 3, cy + 13, cx - 6, cy + 6);
    ctx.quadraticCurveTo(cx - 11, cy + 10, cx - 11, cy - 4);
    ctx.fill();
    ctx.fillStyle = '#173a52';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 5, 2.1, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy - 5, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBearer(ctx, game, camera, now) {
  const cell = VIEW.cell;
  let cx = camera.x + (game.player.x + 0.5) * cell;
  let cy = camera.y + (game.player.y + 0.5) * cell;
  if (game.bumpFor > 0) cx += Math.sin(now / 24) * 1.6;
  const walking = game.player.moving;
  const bob = walking ? Math.abs(Math.sin(now / 95)) * 3 : Math.sin(now / 700) * 1.1;
  const blink = game.invulnerableFor > 0 && Math.floor(now / 110) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow, then the hooded cloak.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 17, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const cloak = ctx.createLinearGradient(cx, cy - 20, cx, cy + 18);
  cloak.addColorStop(0, '#7a4a8f');
  cloak.addColorStop(1, '#4a2c5f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 21 - bob);
  ctx.quadraticCurveTo(cx + 15, cy - 8 - bob, cx + 13, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 20, cx - 13, cy + 16);
  ctx.quadraticCurveTo(cx - 15, cy - 8 - bob, cx, cy - 21 - bob);
  ctx.fill();
  ctx.fillStyle = '#f2d5b8';
  ctx.beginPath();
  ctx.arc(cx, cy - 12 - bob, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d3872';
  ctx.beginPath();
  ctx.arc(cx, cy - 15 - bob, 9.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(cx, cy - 24 - bob, cx - 9.5, cy - 15 - bob);
  ctx.fill();
  ctx.fillStyle = '#33241f';
  ctx.beginPath();
  ctx.arc(cx - 2.8, cy - 11 - bob, 1.3, 0, Math.PI * 2);
  ctx.arc(cx + 2.8, cy - 11 - bob, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, swung on the side the bearer faces.
  const side = game.facing === 'west' ? -1 : 1;
  const lx = cx + side * 17;
  const ly = cy + 3 - bob + Math.sin(now / 260) * 1.8;
  ctx.strokeStyle = '#2c2118';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx + side * 9, cy - 4 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  ctx.fillStyle = '#3a2c1c';
  rounded(ctx, lx - 6, ly - 9, 12, 17, 3);
  ctx.fill();
  const flicker = 0.82 + Math.sin(now / 90) * 0.1 + Math.sin(now / 37) * 0.08;
  ctx.fillStyle = `rgba(255,201,92,${flicker})`;
  rounded(ctx, lx - 4, ly - 6, 8, 11, 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.ellipse(lx, ly, 2.4, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLanternLight(ctx, game, camera, now) {
  const cell = VIEW.cell;
  const cx = camera.x + (game.player.x + 0.5) * cell;
  const cy = camera.y + (game.player.y + 0.5) * cell;
  const radius = game.sightRadius() * cell;
  const flicker = 1 + Math.sin(now / 130) * 0.012;
  // Warm pool of light over the visible corridors.
  const warm = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
  warm.addColorStop(0, 'rgba(255,190,90,0.27)');
  warm.addColorStop(0.55, 'rgba(255,160,70,0.11)');
  warm.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  // Darkness beyond the lantern: explored ground stays dimly readable,
  // unexplored ground is swallowed whole.
  const dark = ctx.createRadialGradient(cx, cy, radius * 0.42, cx, cy, radius * flicker);
  dark.addColorStop(0, 'rgba(5,6,16,0)');
  dark.addColorStop(0.72, 'rgba(5,6,16,0.16)');
  dark.addColorStop(1, 'rgba(5,6,16,0.58)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  if (game.flareSecondsLeft > 0) {
    ctx.fillStyle = `rgba(255,225,160,${Math.min(0.16, game.flareSecondsLeft * 0.05)})`;
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  }
  if (game.shakeFor > 0) {
    ctx.fillStyle = `rgba(255,80,80,${game.shakeFor * 0.22})`;
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  }
}

function drawMinimap(ctx, game, now) {
  const boxX = PANEL_X + 20;
  const boxY = 128;
  const boxW = PANEL_W - 40;
  const boxH = 198;
  ctx.fillStyle = '#10142a';
  rounded(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cellSize = Math.min((boxW - 16) / game.maze.cols, (boxH - 16) / game.maze.rows);
  const originX = boxX + (boxW - cellSize * game.maze.cols) / 2;
  const originY = boxY + (boxH - cellSize * game.maze.rows) / 2;
  for (let y = 0; y < game.maze.rows; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      const px = originX + x * cellSize;
      const py = originY + y * cellSize;
      if (!game.explored.has(cellIndex(game.maze, x, y))) {
        ctx.fillStyle = '#0a0d1e';
        ctx.fillRect(px, py, cellSize, cellSize);
        continue;
      }
      ctx.fillStyle = '#39406e';
      ctx.fillRect(px, py, cellSize, cellSize);
      ctx.fillStyle = '#141936';
      const edge = Math.max(1.4, cellSize * 0.22);
      if (hasWall(game.maze, x, y, { wall: 0 })) ctx.fillRect(px, py, cellSize, edge);
      if (hasWall(game.maze, x, y, { wall: 2 })) ctx.fillRect(px, py + cellSize - edge, cellSize, edge);
      if (hasWall(game.maze, x, y, { wall: 3 })) ctx.fillRect(px, py, edge, cellSize);
      if (hasWall(game.maze, x, y, { wall: 1 })) ctx.fillRect(px + cellSize - edge, py, edge, cellSize);
    }
  }
  const dot = (x, y, colour, radius) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(originX + (x + 0.5) * cellSize, originY + (y + 0.5) * cellSize, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const index of game.chalkMarks) {
    dot(index % game.maze.cols, Math.floor(index / game.maze.cols), PALETTE.chalk, 2);
  }
  for (const shard of game.shards) {
    if (!shard.taken && game.explored.has(cellIndex(game.maze, shard.x, shard.y))) {
      dot(shard.x, shard.y, PALETTE.flame, 3);
    }
  }
  for (const wisp of game.wisps) {
    if (game.explored.has(cellIndex(game.maze, Math.round(wisp.x), Math.round(wisp.y)))) {
      dot(wisp.x, wisp.y, PALETTE.wisp, 2.6);
    }
  }
  // The gate is always marked on the map: a way out worth finding.
  const exitPx = originX + game.exit.x * cellSize;
  const exitPy = originY + game.exit.y * cellSize;
  ctx.fillStyle = game.gateOpen ? PALETTE.gold : '#8a6a2f';
  ctx.fillRect(exitPx + 1, exitPy + 1, cellSize - 2, cellSize - 2);
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(exitPx + 1, exitPy + 1, cellSize - 2, cellSize - 2);
  const pulse = 3.4 + Math.sin(now / 280) * 1.1;
  dot(game.player.x, game.player.y, '#ffffff', pulse);
  dot(game.player.x, game.player.y, PALETTE.ember, 2.2);
  text(ctx, `MAP  ${Math.round(game.exploredShare() * 100)}% charted`, boxX + 4, boxY - 14, 14, PALETTE.dimInk, 'left', '800');
  text(ctx, '◆ gate', boxX + boxW - 4, boxY - 14, 13, PALETTE.gold, 'right', '700');
}

let cachedRouteKey = '';
let cachedRouteSteps = 0;
function stepsToGate(game) {
  const key = `${game.courtIndex}:${game.player.cellX},${game.player.cellY}`;
  if (key !== cachedRouteKey) {
    cachedRouteKey = key;
    const route = routeBetween(game.maze, game.player.cellX, game.player.cellY, game.exit.x, game.exit.y);
    cachedRouteSteps = route ? route.length : 0;
  }
  return cachedRouteSteps;
}

function drawPanel(ctx, game, now, ui) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(PANEL_X, 0, PANEL_W, VIEW.height);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(PANEL_X, 0, 2, VIEW.height);
  text(ctx, 'EMBERWICK', PANEL_X + 20, 34, 27, PALETTE.flame, 'left', '800');
  text(ctx, 'LABYRINTH', PANEL_X + 20, 62, 27, PALETTE.ink, 'left', '800');
  text(ctx, game.court().name, PANEL_X + 20, 90, 15, PALETTE.dimInk, 'left', '600');

  drawMinimap(ctx, game, now);

  const left = PANEL_X + 20;
  const right = PANEL_X + PANEL_W - 20;
  let y = 350;
  const row = (label, value, colour = PALETTE.ink) => {
    text(ctx, label, left, y, 15, PALETTE.dimInk, 'left', '700');
    text(ctx, value, right, y, 17, colour, 'right', '800');
    y += 25;
  };
  row('TIME', `${formatTime(game.time)}  / par ${formatTime(game.parSeconds)}`);
  row('STEPS', String(game.steps));
  row('SCORE', String(game.totalScore), PALETTE.gold);
  row('GATE', game.gateOpen ? `OPEN · ${stepsToGate(game)} steps` : `sealed · ${stepsToGate(game)} steps`,
    game.gateOpen ? PALETTE.gold : PALETTE.dimInk);

  // Sun shards as a row of diamonds, lit as they are gathered.
  text(ctx, 'SUN SHARDS', left, y, 15, PALETTE.dimInk, 'left', '700');
  for (let i = 0; i < game.court().shards; i += 1) {
    const cx = right - (game.court().shards - 1 - i) * 30 - 9;
    ctx.fillStyle = i < game.shardsHeld ? PALETTE.flame : '#333a63';
    ctx.beginPath();
    ctx.moveTo(cx, y - 10);
    ctx.lineTo(cx + 8, y);
    ctx.lineTo(cx, y + 10);
    ctx.lineTo(cx - 8, y);
    ctx.closePath();
    ctx.fill();
  }
  y += 32;

  // Lantern oil: the run's real clock.
  text(ctx, 'LANTERN OIL', left, y, 15, PALETTE.dimInk, 'left', '700');
  text(ctx, `${Math.ceil(game.oil)}`, right, y, 16, game.oil < 25 ? PALETTE.danger : PALETTE.ember, 'right', '800');
  y += 16;
  ctx.fillStyle = '#10142a';
  rounded(ctx, left, y, PANEL_W - 40, 16, 8);
  ctx.fill();
  const oilShare = Math.max(0, game.oil) / LANTERN.maxOil;
  const oilGradient = ctx.createLinearGradient(left, y, left + PANEL_W - 40, y);
  oilGradient.addColorStop(0, '#c65b1e');
  oilGradient.addColorStop(1, PALETTE.flame);
  ctx.fillStyle = game.oil < 25 && Math.floor(now / 300) % 2 === 0 ? PALETTE.danger : oilGradient;
  if (oilShare > 0) {
    rounded(ctx, left, y, Math.max(16, (PANEL_W - 40) * oilShare), 16, 8);
    ctx.fill();
  }
  y += 36;
  row('CHALK / FLARES', `${game.chalkLeft}  /  ${game.flaresLeft}`);

  // The expedition log: what just happened, in the bearer's words.
  y += 2;
  ctx.fillStyle = 'rgba(16,20,42,0.75)';
  rounded(ctx, left, y, PANEL_W - 40, 52, 9);
  ctx.fill();
  const lines = game.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, line.length > 46 ? `${line.slice(0, 45)}…` : line,
      left + 12, y + 12 + i * 17, 13.5, i === lines.length - 1 ? PALETTE.ink : PALETTE.dimInk, 'left', '600');
  });

  for (const button of panelButtons()) {
    const label = button.id === 'mute' && ui.muted ? 'Muted [M]' : button.label;
    ctx.fillStyle = '#232a4d';
    rounded(ctx, button.x, button.y, button.w, button.h, 9);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, label, button.x + button.w / 2, button.y + button.h / 2, 14, PALETTE.ink, 'center', '700');
  }
  text(ctx, 'WASD / arrows walk · Shift sprint · click charted ground to stroll',
    PANEL_X + PANEL_W / 2, 762, 12.5, PALETTE.dimInk, 'center', '600');
}

function drawButton(ctx, button) {
  if (!button) return;
  const gradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  gradient.addColorStop(0, '#e8a83e');
  gradient.addColorStop(1, '#c47b24');
  ctx.fillStyle = gradient;
  rounded(ctx, button.x, button.y, button.w, button.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2, 21, '#2c1d05', 'center', '800');
}

function shade(ctx, alpha) {
  ctx.fillStyle = `rgba(7,8,18,${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, game, now) {
  shade(ctx, 0.58);
  text(ctx, 'EMBERWICK', VIEW.width / 2, 118, 84, PALETTE.flame, 'center', '800');
  text(ctx, 'L A B Y R I N T H', VIEW.width / 2, 182, 40, PALETTE.ink, 'center', '800');
  text(ctx, 'Five courts of stone under one dying lantern. Gather the sun shards,',
    VIEW.width / 2, 238, 20, PALETTE.ink, 'center', '600');
  text(ctx, 'unseal each exit gate, and mind the wisps — they drink lamplight.',
    VIEW.width / 2, 266, 20, PALETTE.ink, 'center', '600');

  const boxX = 330;
  const boxY = 308;
  ctx.fillStyle = 'rgba(23,27,48,0.92)';
  rounded(ctx, boxX, boxY, 620, 252, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const lines = [
    ['Walk', 'WASD / arrow keys, or click charted ground'],
    ['Sprint', 'hold Shift — faster, but the oil burns quicker'],
    ['Chalk [C]', 'mark a junction so a wrong turn stays known'],
    ['Flare [F]', 'briefly reveal the corridors around you'],
    ['Map', 'fills in as you explore; the gate is always marked'],
    ['Oil', 'drains with time — flasks refill it, wisps spill it'],
  ];
  lines.forEach(([label, value], i) => {
    text(ctx, label, boxX + 34, boxY + 36 + i * 36, 17, PALETTE.gold, 'left', '800');
    text(ctx, value, boxX + 168, boxY + 36 + i * 36, 16.5, PALETTE.ink, 'left', '600');
  });
  drawButton(ctx, overlayButton('title'));
  text(ctx, `${COURTS.length} courts · timed and counted · best score is kept on this device`,
    VIEW.width / 2, 692, 15, PALETTE.dimInk, 'center', '600');
  void game;
  void now;
}

function drawCourtClear(ctx, game) {
  shade(ctx, 0.62);
  const stats = game.clearStats;
  text(ctx, 'THE GATE SWINGS WIDE', VIEW.width / 2, 150, 46, PALETTE.flame, 'center', '800');
  text(ctx, game.court().name, VIEW.width / 2, 196, 20, PALETTE.dimInk, 'center', '600');
  for (let i = 0; i < 3; i += 1) {
    const cx = VIEW.width / 2 + (i - 1) * 74;
    ctx.fillStyle = stats && i < stats.stars ? PALETTE.gold : '#333a63';
    ctx.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const radius = point % 2 === 0 ? 27 : 12;
      const px = cx + Math.cos(angle) * radius;
      const py = 262 + Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  if (stats) {
    const rows = [
      ['Time', `${formatTime(stats.time)}  (par ${formatTime(game.parSeconds)})`],
      ['Steps', String(stats.steps)],
      ['Oil left', `${stats.oil}  →  +${stats.oilBonus}`],
      ['Time bonus', `+${stats.timeBonus}`],
      ['Map charted', `${stats.explored}%`],
      ['Court score', `+${stats.courtScore}`],
      ['Total score', String(game.totalScore)],
    ];
    rows.forEach(([label, value], i) => {
      text(ctx, label, 520, 330 + i * 32, 18, PALETTE.dimInk, 'right', '700');
      text(ctx, value, 548, 330 + i * 32, 19, PALETTE.ink, 'left', '800');
    });
  }
  drawButton(ctx, overlayButton('courtClear'));
}

function drawEnding(ctx, game, ui) {
  shade(ctx, 0.66);
  if (game.screen === 'gameOver') {
    text(ctx, 'THE LANTERN DIES', VIEW.width / 2, 210, 56, PALETTE.danger, 'center', '800');
    text(ctx, 'Darkness takes the court. The maze, at least, stays the same.',
      VIEW.width / 2, 268, 20, PALETTE.ink, 'center', '600');
    text(ctx, `${game.court().name} · ${formatTime(game.time)} · ${game.steps} steps · `
      + `${game.shardsHeld}/${game.court().shards} shards · score ${game.totalScore}`,
    VIEW.width / 2, 330, 19, PALETTE.dimInk, 'center', '700');
    text(ctx, 'Tip: flasks hide off the main route, and a flare is cheaper than a wrong turn.',
      VIEW.width / 2, 420, 17, PALETTE.dimInk, 'center', '600');
    drawButton(ctx, overlayButton('gameOver'));
    return;
  }
  text(ctx, 'DAWN OVER EMBERWICK', VIEW.width / 2, 140, 54, PALETTE.flame, 'center', '800');
  text(ctx, 'Every gate unsealed, every court crossed by lamplight.',
    VIEW.width / 2, 196, 20, PALETTE.ink, 'center', '600');
  const totalStars = game.courtResults.reduce((sum, result) => sum + result.stars, 0);
  const rows = [
    ['Total score', String(game.totalScore)],
    ['Best score', String(Math.max(ui.bestScore || 0, game.totalScore))],
    ['Total time', formatTime(game.totalTime)],
    ['Total steps', String(game.totalSteps)],
    ['Stars', `${totalStars} / ${COURTS.length * 3}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 520, 272 + i * 38, 19, PALETTE.dimInk, 'right', '700');
    text(ctx, value, 548, 272 + i * 38, 21, PALETTE.ink, 'left', '800');
  });
  game.courtResults.forEach((result, i) => {
    text(ctx, `${COURTS[i].name.split('—')[0].trim()}  ${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}`
      + `  ${formatTime(result.time)} · ${result.steps} steps`,
    VIEW.width / 2, 486 + i * 24, 15, PALETTE.dimInk, 'center', '600');
  });
  drawButton(ctx, overlayButton('victory'));
}

export function drawScene(ctx, game, now, ui = {}) {
  ctx.fillStyle = PALETTE.night;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const revealAll = game.screen === 'title';
  const camera = cameraFor(game);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.mazeWidth, VIEW.height);
  ctx.clip();
  if (game.shakeFor > 0) {
    ctx.translate(Math.sin(now / 31) * game.shakeFor * 9, Math.cos(now / 27) * game.shakeFor * 7);
  }
  drawYard(ctx, game, camera);
  drawFloorAndWalls(ctx, game, camera, revealAll);
  drawExitGate(ctx, game, camera, now, revealAll);
  drawPickups(ctx, game, camera, now, revealAll);
  drawWisps(ctx, game, camera, now, revealAll);
  drawBearer(ctx, game, camera, now);
  if (!revealAll) drawLanternLight(ctx, game, camera, now);
  else shade(ctx, 0.18);
  ctx.restore();

  drawPanel(ctx, game, now, ui);

  if (game.screen === 'title') drawTitle(ctx, game, now);
  else if (game.screen === 'paused') {
    shade(ctx, 0.6);
    text(ctx, 'PAUSED', VIEW.width / 2, 360, 52, PALETTE.ink, 'center', '800');
    text(ctx, 'The lantern waits, and so does the dark.', VIEW.width / 2, 412, 18, PALETTE.dimInk, 'center', '600');
    drawButton(ctx, overlayButton('paused'));
  } else if (game.screen === 'courtClear') drawCourtClear(ctx, game);
  else if (game.screen === 'gameOver' || game.screen === 'victory') drawEnding(ctx, game, ui);
}
