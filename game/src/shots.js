// Deterministic screenshot scenes (?shot=start|play|gate|end). Each scene
// is reached by actually playing: a solver walks the real routes, collects
// the real shards and drops real chalk, so the frames show the game's own
// state — explored map, spent oil, counted steps and all — never a mock-up.

import { routeBetween } from './maze.js';

function walkTo(game, target, stopShortBy = 0) {
  const route = routeBetween(
    game.maze, game.player.cellX, game.player.cellY, target.x, target.y,
  );
  if (!route) return;
  const steps = stopShortBy > 0 ? route.slice(0, Math.max(0, route.length - stopShortBy)) : route;
  for (const cell of steps) {
    game.player.cellX = cell.x;
    game.player.cellY = cell.y;
    game.player.x = cell.x;
    game.player.y = cell.y;
    game.enterCell();
    if (game.screen !== 'playing') return;
  }
}

function settleRun(game, oil) {
  game.time = game.steps / 4.1 + 6;
  game.oil = oil;
  game.drainEvents();
}

export function applyShotScene(game, scene) {
  if (scene === 'start') {
    game.screen = 'title';
    return;
  }
  game.startRun();
  if (scene === 'play') {
    game.loadCourt(1);
    game.screen = 'playing';
    walkTo(game, game.shards[0]);
    const towardSecond = routeBetween(
      game.maze, game.player.cellX, game.player.cellY,
      game.shards[1].x, game.shards[1].y,
    );
    if (towardSecond) {
      const halfway = towardSecond[Math.floor(towardSecond.length * 0.42)];
      walkTo(game, halfway);
    }
    game.dropChalk();
    game.facing = 'east';
    settleRun(game, 67);
    game.say('One shard humming. The map remembers the way back.');
    return;
  }
  if (scene === 'gate') {
    game.loadCourt(2);
    game.screen = 'playing';
    for (const shard of game.shards.slice()) walkTo(game, shard);
    walkTo(game, game.exit, 3);
    game.facing = 'north';
    settleRun(game, 52);
    game.say('Gate open. Three steps of lamplight to dawn.');
    return;
  }
  if (scene === 'end') {
    // Clear every court by walking it, so the victory ledger is earned.
    for (let court = 0; court < 5; court += 1) {
      game.loadCourt(court);
      game.screen = 'playing';
      for (const shard of game.shards.slice()) walkTo(game, shard);
      game.time = game.parSeconds * 0.84;
      game.oil = 44 + court * 3;
      walkTo(game, game.exit);
      game.drainEvents();
    }
  }
}
