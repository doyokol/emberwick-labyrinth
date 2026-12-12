// The whole game as a state machine with no DOM in it: courts, the lantern,
// tools, wisps, scoring and screens. main.js feeds it input and time;
// render.js only reads it. That split is what lets the logic be simulated
// headlessly — a solver walks every court in the test harness.

import { COURTS, LANTERN, MOVE, SCORE, TOOLS } from './config.js';
import { cellIndex, generateCourt, hasWall, openNeighbours, routeBetween } from './maze.js';
import { makeRandom, randomInt } from './random.js';

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function makeWalker(x, y) {
  return { cellX: x, cellY: y, x, y, fromX: x, fromY: y, toX: x, toY: y, moving: false, progress: 0 };
}

export class EmberwickGame {
  constructor(seedBase = 1207) {
    this.seedBase = seedBase;
    this.screen = 'title';
    this.courtIndex = 0;
    this.totalScore = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.courtResults = [];
    this.events = [];
    this.log = [];
    this.loadCourt(0);
  }

  court() {
    return COURTS[this.courtIndex];
  }

  loadCourt(index) {
    this.courtIndex = index;
    const court = this.court();
    const built = generateCourt(court, this.seedBase + index * 7919);
    this.maze = built.maze;
    this.start = built.start;
    this.exit = built.exit;
    this.exitDistance = built.exitDistance;
    this.parSeconds = built.parSeconds;
    this.shards = built.shards.map((shard) => ({ ...shard, taken: false }));
    this.oilFlasks = built.oilFlasks.map((flask) => ({ ...flask, taken: false }));
    this.thorns = new Set(built.thorns.map((thorn) => cellIndex(this.maze, thorn.x, thorn.y)));
    this.player = makeWalker(built.start.x, built.start.y);
    this.facing = 'east';
    this.route = [];
    this.explored = new Set();
    this.chalkMarks = new Set();
    this.chalkLeft = TOOLS.chalkPerCourt;
    this.flaresLeft = TOOLS.flaresPerCourt;
    this.flareSecondsLeft = 0;
    this.oil = LANTERN.maxOil;
    this.time = 0;
    this.steps = 0;
    this.shardsHeld = 0;
    this.gateOpen = false;
    this.invulnerableFor = 0;
    this.bumpFor = 0;
    this.shakeFor = 0;
    this.clearStats = null;
    this.random = makeRandom(this.seedBase * 31 + index * 104729);
    this.wisps = [];
    for (let i = 0; i < court.wisps; i += 1) {
      const spot = this.randomFarCell(9);
      const wisp = makeWalker(spot.x, spot.y);
      wisp.pauseFor = i * 0.7;
      wisp.lastX = spot.x;
      wisp.lastY = spot.y;
      this.wisps.push(wisp);
    }
    this.revealAroundPlayer();
  }

  randomFarCell(minDistance) {
    for (let tries = 0; tries < 200; tries += 1) {
      const x = randomInt(this.random, this.maze.cols);
      const y = randomInt(this.random, this.maze.rows);
      const far = Math.abs(x - this.player.cellX) + Math.abs(y - this.player.cellY);
      if (far >= minDistance && !(x === this.exit.x && y === this.exit.y)) return { x, y };
    }
    return { x: this.maze.cols - 1, y: 0 };
  }

  startRun() {
    this.totalScore = 0;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.courtResults = [];
    this.log = [];
    this.loadCourt(0);
    this.screen = 'playing';
    this.say(`${this.court().name}. Find ${this.court().shards} sun shards to unseal the gate.`);
    this.events.push({ type: 'start' });
  }

  retryCourt() {
    this.loadCourt(this.courtIndex);
    this.screen = 'playing';
    this.say('The lantern is lit again. Same maze, fresh oil.');
    this.events.push({ type: 'start' });
  }

  nextCourt() {
    if (this.courtIndex + 1 >= COURTS.length) {
      this.screen = 'victory';
      this.events.push({ type: 'victory' });
      return;
    }
    this.loadCourt(this.courtIndex + 1);
    this.screen = 'playing';
    this.say(`${this.court().name}. The dark gets deeper.`);
    this.events.push({ type: 'start' });
  }

  say(text) {
    this.log.push(text);
    if (this.log.length > 5) this.log.shift();
  }

  sightRadius() {
    if (this.flareSecondsLeft > 0) return LANTERN.flareRadius;
    const share = Math.max(0, this.oil) / LANTERN.maxOil;
    return LANTERN.dyingRadius + (LANTERN.fullRadius - LANTERN.dyingRadius) * share;
  }

  revealAroundPlayer() {
    const radius = this.sightRadius();
    const reach = Math.ceil(radius);
    for (let y = this.player.cellY - reach; y <= this.player.cellY + reach; y += 1) {
      for (let x = this.player.cellX - reach; x <= this.player.cellX + reach; x += 1) {
        if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) continue;
        const dx = x - this.player.cellX;
        const dy = y - this.player.cellY;
        if (dx * dx + dy * dy <= radius * radius) {
          this.explored.add(cellIndex(this.maze, x, y));
        }
      }
    }
  }

  exploredShare() {
    return this.explored.size / (this.maze.cols * this.maze.rows);
  }

  // Ask the bearer to walk to a cell (mouse click). Only explored ground is
  // fair game: the route never plans through darkness the player has not seen.
  walkTo(x, y) {
    if (this.screen !== 'playing') return false;
    if (!this.explored.has(cellIndex(this.maze, x, y))) return false;
    const route = routeBetween(this.maze, this.player.cellX, this.player.cellY, x, y);
    if (!route || route.length === 0) return false;
    this.route = route;
    return true;
  }

  dropChalk() {
    if (this.screen !== 'playing') return;
    const index = cellIndex(this.maze, this.player.cellX, this.player.cellY);
    if (this.chalkMarks.has(index)) {
      this.chalkMarks.delete(index);
      this.chalkLeft += 1;
      this.say('Chalk mark rubbed out.');
      return;
    }
    if (this.chalkLeft <= 0) {
      this.say('No chalk left. Trust the map.');
      this.events.push({ type: 'denied' });
      return;
    }
    this.chalkMarks.add(index);
    this.chalkLeft -= 1;
    this.say('Chalk cross scratched on the flagstone.');
    this.events.push({ type: 'chalk' });
  }

  throwFlare() {
    if (this.screen !== 'playing') return;
    if (this.flaresLeft <= 0) {
      this.say('No flares left. The dark keeps its secrets.');
      this.events.push({ type: 'denied' });
      return;
    }
    this.flaresLeft -= 1;
    this.flareSecondsLeft = LANTERN.flareSeconds;
    this.revealAroundPlayer();
    this.say('Flare! The corridors stand revealed.');
    this.events.push({ type: 'flare' });
  }

  tryStep(direction) {
    const { cellX, cellY } = this.player;
    if (hasWall(this.maze, cellX, cellY, direction)) {
      if (this.bumpFor <= 0) {
        this.bumpFor = 0.22;
        this.events.push({ type: 'bump' });
      }
      return false;
    }
    this.facing = direction.name;
    this.beginMove(this.player, cellX + direction.dx, cellY + direction.dy);
    return true;
  }

  beginMove(walker, toX, toY) {
    walker.fromX = walker.cellX;
    walker.fromY = walker.cellY;
    walker.toX = toX;
    walker.toY = toY;
    walker.moving = true;
    walker.progress = 0;
  }

  advanceWalker(walker, dt, cellsPerSecond) {
    if (!walker.moving) return false;
    walker.progress += dt * cellsPerSecond;
    if (walker.progress >= 1) {
      walker.cellX = walker.toX;
      walker.cellY = walker.toY;
      walker.x = walker.cellX;
      walker.y = walker.cellY;
      walker.moving = false;
      walker.progress = 0;
      return true;
    }
    walker.x = walker.fromX + (walker.toX - walker.fromX) * walker.progress;
    walker.y = walker.fromY + (walker.toY - walker.fromY) * walker.progress;
    return false;
  }

  enterCell() {
    this.steps += 1;
    this.oil -= LANTERN.stepCost;
    const { cellX, cellY } = this.player;
    for (const shard of this.shards) {
      if (!shard.taken && shard.x === cellX && shard.y === cellY) {
        shard.taken = true;
        this.shardsHeld += 1;
        this.totalScore += SCORE.shard;
        this.say(`Sun shard ${this.shardsHeld} of ${this.court().shards}. It hums against the dark.`);
        this.events.push({ type: 'shard' });
        if (this.shardsHeld >= this.court().shards && !this.gateOpen) {
          this.gateOpen = true;
          this.say('The last shard clicks home — the exit gate unseals!');
          this.events.push({ type: 'gate' });
        }
      }
    }
    for (const flask of this.oilFlasks) {
      if (!flask.taken && flask.x === cellX && flask.y === cellY) {
        flask.taken = true;
        this.oil = Math.min(LANTERN.maxOil, this.oil + LANTERN.flaskRefill);
        this.say('Lantern oil. The flame stands taller.');
        this.events.push({ type: 'oil' });
      }
    }
    const index = cellIndex(this.maze, cellX, cellY);
    if (this.thorns.has(index)) {
      this.thorns.delete(index);
      this.oil -= LANTERN.thornCost;
      this.shakeFor = 0.3;
      this.say('Thorns! They drink a little lamplight.');
      this.events.push({ type: 'thorn' });
    }
    if (cellX === this.exit.x && cellY === this.exit.y) {
      if (this.gateOpen) {
        this.clearCourt();
      } else {
        this.say(`The gate is sealed. ${this.court().shards - this.shardsHeld} shard(s) still missing.`);
        this.events.push({ type: 'denied' });
      }
    }
    this.revealAroundPlayer();
  }

  clearCourt() {
    const timeBonus = Math.max(0, Math.round((this.parSeconds - this.time) * SCORE.underParPerSecond));
    const oilBonus = Math.round(Math.max(0, this.oil) * SCORE.oilLeftPerPoint);
    const chalkBonus = this.chalkLeft * SCORE.chalkSaved;
    const courtScore = SCORE.courtClear + timeBonus + oilBonus + chalkBonus;
    this.totalScore += courtScore;
    this.totalTime += this.time;
    this.totalSteps += this.steps;
    const stars = 1 + (this.time <= this.parSeconds ? 1 : 0) + (this.oil >= 35 ? 1 : 0);
    this.clearStats = {
      courtScore, timeBonus, oilBonus, chalkBonus, stars,
      time: this.time, steps: this.steps, oil: Math.max(0, Math.round(this.oil)),
      explored: Math.round(this.exploredShare() * 100),
    };
    this.courtResults.push(this.clearStats);
    this.screen = this.courtIndex + 1 >= COURTS.length ? 'victory' : 'courtClear';
    this.events.push({ type: this.screen === 'victory' ? 'victory' : 'clear' });
  }

  updateWisps(dt) {
    for (const wisp of this.wisps) {
      if (wisp.moving) {
        this.advanceWalker(wisp, dt, MOVE.wispCellsPerSecond);
        continue;
      }
      if (wisp.pauseFor > 0) {
        wisp.pauseFor -= dt;
        continue;
      }
      const options = openNeighbours(this.maze, wisp.cellX, wisp.cellY)
        .filter((next) => !(next.x === wisp.lastX && next.y === wisp.lastY));
      const pool = options.length > 0 ? options : openNeighbours(this.maze, wisp.cellX, wisp.cellY);
      if (pool.length === 0) continue;
      // Wisps drift toward lamplight when it is near: a corridor you lit is
      // a corridor they haunt, so lingering has a price.
      const nearPlayer = Math.abs(wisp.cellX - this.player.cellX)
        + Math.abs(wisp.cellY - this.player.cellY) <= 5;
      let pick = pool[randomInt(this.random, pool.length)];
      if (nearPlayer && this.random() < 0.65) {
        pick = pool.slice().sort((a, b) => {
          const da = Math.abs(a.x - this.player.cellX) + Math.abs(a.y - this.player.cellY);
          const db = Math.abs(b.x - this.player.cellX) + Math.abs(b.y - this.player.cellY);
          return da - db;
        })[0];
      }
      wisp.lastX = wisp.cellX;
      wisp.lastY = wisp.cellY;
      this.beginMove(wisp, pick.x, pick.y);
      if (this.random() < 0.18) wisp.pauseFor = 0.5 + this.random() * 0.8;
    }
  }

  checkWispTouch() {
    if (this.invulnerableFor > 0 || this.screen !== 'playing') return;
    for (const wisp of this.wisps) {
      const dx = wisp.x - this.player.x;
      const dy = wisp.y - this.player.y;
      if (dx * dx + dy * dy < 0.22) {
        this.oil -= LANTERN.wispHitCost;
        this.invulnerableFor = MOVE.invulnerableSeconds;
        this.shakeFor = 0.45;
        this.route = [];
        this.say('A wisp brushes the lantern — oil spills into the dark!');
        this.events.push({ type: 'wisp' });
        return;
      }
    }
  }

  // input: { direction|null, sprint } — direction is a DIRECTIONS entry.
  update(dt, input) {
    if (this.bumpFor > 0) this.bumpFor -= dt;
    if (this.shakeFor > 0) this.shakeFor -= dt;
    if (this.screen !== 'playing') return;

    this.time += dt;
    if (this.invulnerableFor > 0) this.invulnerableFor -= dt;
    if (this.flareSecondsLeft > 0) {
      this.flareSecondsLeft -= dt;
      this.revealAroundPlayer();
    }
    this.oil -= (input.sprint && this.player.moving
      ? LANTERN.sprintDrainPerSecond
      : LANTERN.drainPerSecond) * dt;

    if (this.player.moving) {
      const speed = input.sprint ? MOVE.sprintCellsPerSecond : MOVE.cellsPerSecond;
      if (this.advanceWalker(this.player, dt, speed)) this.enterCell();
    }
    if (this.screen !== 'playing') return; // the gate may have ended the court

    if (!this.player.moving) {
      if (input.direction) {
        this.route = [];
        this.tryStep(input.direction);
      } else if (this.route.length > 0) {
        const next = this.route[0];
        const dx = next.x - this.player.cellX;
        const dy = next.y - this.player.cellY;
        if (Math.abs(dx) + Math.abs(dy) === 1) {
          this.route.shift();
          this.facing = dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north';
          this.beginMove(this.player, next.x, next.y);
        } else {
          this.route = [];
        }
      }
    }

    this.updateWisps(dt);
    this.checkWispTouch();

    if (this.oil <= 0) {
      this.oil = 0;
      this.screen = 'gameOver';
      this.events.push({ type: 'gameOver' });
    }
  }

  drainEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }
}
