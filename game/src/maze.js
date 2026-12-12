// Maze generation and route-finding. A court is carved with a recursive
// backtracker, then a share of its walls is knocked through ("braiding") so
// the labyrinth has loops: a wrong turn costs oil and time, but a dead end
// is rarely a full retrace. The exit, sun shards, oil flasks and thorn
// patches are placed by breadth-first distance from the start, so the
// shards sit in far dead ends and the route is a real decision.

import { DIRECTIONS } from './config.js';
import { makeRandom, randomInt, shuffled } from './random.js';

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// walls[i] is a 4-bit mask in DIRECTIONS order: bit set means the wall stands.
export function hasWall(maze, x, y, direction) {
  return (maze.walls[cellIndex(maze, x, y)] & (1 << direction.wall)) !== 0;
}

export function openNeighbours(maze, x, y) {
  const result = [];
  for (const direction of DIRECTIONS) {
    const nx = x + direction.dx;
    const ny = y + direction.dy;
    if (inBounds(maze, nx, ny) && !hasWall(maze, x, y, direction)) {
      result.push({ x: nx, y: ny, direction });
    }
  }
  return result;
}

function carvePassages(maze, random) {
  const visited = new Uint8Array(maze.cols * maze.rows);
  const stack = [{ x: 0, y: maze.rows - 1 }];
  visited[cellIndex(maze, 0, maze.rows - 1)] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const direction of DIRECTIONS) {
      const nx = current.x + direction.dx;
      const ny = current.y + direction.dy;
      if (inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)]) {
        options.push({ nx, ny, direction });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[randomInt(random, options.length)];
    maze.walls[cellIndex(maze, current.x, current.y)] &= ~(1 << pick.direction.wall);
    maze.walls[cellIndex(maze, pick.nx, pick.ny)] &= ~(1 << pick.direction.opposite);
    visited[cellIndex(maze, pick.nx, pick.ny)] = 1;
    stack.push({ x: pick.nx, y: pick.ny });
  }
}

function braidLoops(maze, random, share) {
  const candidates = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      for (const direction of [DIRECTIONS[1], DIRECTIONS[2]]) {
        const nx = x + direction.dx;
        const ny = y + direction.dy;
        if (inBounds(maze, nx, ny) && hasWall(maze, x, y, direction)) {
          candidates.push({ x, y, nx, ny, direction });
        }
      }
    }
  }
  const knockThrough = Math.floor(candidates.length * share);
  for (const wall of shuffled(random, candidates).slice(0, knockThrough)) {
    maze.walls[cellIndex(maze, wall.x, wall.y)] &= ~(1 << wall.direction.wall);
    maze.walls[cellIndex(maze, wall.nx, wall.ny)] &= ~(1 << wall.direction.opposite);
  }
}

// Breadth-first distances (in steps) from one cell to every reachable cell.
export function distancesFrom(maze, startX, startY) {
  const distance = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  distance[cellIndex(maze, startX, startY)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const here = distance[cellIndex(maze, current.x, current.y)];
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const index = cellIndex(maze, next.x, next.y);
      if (distance[index] === -1) {
        distance[index] = here + 1;
        queue.push(next);
      }
    }
  }
  return distance;
}

// The shortest walking route between two cells, as a list of cells to enter.
export function routeBetween(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [];
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: fromX, y: fromY }];
  cameFrom[cellIndex(maze, fromX, fromY)] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.x === toX && current.y === toY) break;
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const index = cellIndex(maze, next.x, next.y);
      if (cameFrom[index] === -2) {
        cameFrom[index] = cellIndex(maze, current.x, current.y);
        queue.push(next);
      }
    }
  }
  if (cameFrom[cellIndex(maze, toX, toY)] === -2) return null;
  const route = [];
  let index = cellIndex(maze, toX, toY);
  while (index !== -1) {
    route.push({ x: index % maze.cols, y: Math.floor(index / maze.cols) });
    index = cameFrom[index];
  }
  route.reverse();
  route.shift(); // drop the cell we already stand on
  return route;
}

function isDeadEnd(maze, x, y) {
  return openNeighbours(maze, x, y).length === 1;
}

function farApartPicks(maze, random, distance, count, taken, preferDeadEnds) {
  const cells = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const index = cellIndex(maze, x, y);
      if (!taken.has(index) && distance[index] > 4) {
        cells.push({ x, y, far: distance[index], dead: isDeadEnd(maze, x, y) });
      }
    }
  }
  const pool = shuffled(random, cells).sort((a, b) => {
    if (preferDeadEnds && a.dead !== b.dead) return a.dead ? -1 : 1;
    return b.far - a.far;
  });
  const picks = [];
  for (const cell of pool) {
    if (picks.length >= count) break;
    const crowded = picks.some(
      (pick) => Math.abs(pick.x - cell.x) + Math.abs(pick.y - cell.y) < 5,
    );
    if (!crowded) {
      picks.push({ x: cell.x, y: cell.y });
      taken.add(cellIndex(maze, cell.x, cell.y));
    }
  }
  // Relax the spacing rule rather than come up short on a small court.
  for (const cell of pool) {
    if (picks.length >= count) break;
    if (!taken.has(cellIndex(maze, cell.x, cell.y))) {
      picks.push({ x: cell.x, y: cell.y });
      taken.add(cellIndex(maze, cell.x, cell.y));
    }
  }
  return picks;
}

// Build one court: walls, start, exit gate, and everything worth finding.
export function generateCourt(court, seed) {
  const random = makeRandom(seed);
  const maze = {
    cols: court.cols,
    rows: court.rows,
    walls: new Uint8Array(court.cols * court.rows).fill(0b1111),
  };
  carvePassages(maze, random);
  braidLoops(maze, random, court.braid);

  const start = { x: 0, y: court.rows - 1 };
  const distance = distancesFrom(maze, start.x, start.y);

  // The exit gate stands on the cell farthest to walk to from the start.
  let exit = { x: court.cols - 1, y: 0 };
  let exitDistance = -1;
  for (let y = 0; y < court.rows; y += 1) {
    for (let x = 0; x < court.cols; x += 1) {
      const far = distance[cellIndex(maze, x, y)];
      if (far > exitDistance) {
        exitDistance = far;
        exit = { x, y };
      }
    }
  }

  const taken = new Set([
    cellIndex(maze, start.x, start.y),
    cellIndex(maze, exit.x, exit.y),
  ]);
  const shards = farApartPicks(maze, random, distance, court.shards, taken, true);
  const oilFlasks = farApartPicks(maze, random, distance, court.oilFlasks, taken, false);
  const thorns = farApartPicks(maze, random, distance, court.thorns, taken, true);

  // Par time: walk the shard detours and the exit route at a brisk pace,
  // with slack for reading the map. It prices the time bonus, nothing else.
  let parSteps = exitDistance;
  for (const shard of shards) parSteps += distance[cellIndex(maze, shard.x, shard.y)] * 0.55;
  const parSeconds = Math.round(parSteps / 3.4) + 25;

  return { maze, start, exit, exitDistance, shards, oilFlasks, thorns, parSeconds };
}
