// Emberwick Labyrinth — boot, the frame loop, and wiring between input,
// state, rendering and sound. The game itself lives in state.js; this file
// only keeps time and translates clicks into intentions.

import { VIEW } from './config.js';
import { LanternAudio } from './audio.js';
import { Input } from './input.js';
import { cameraFor, drawScene, overlayButton, panelButtons } from './render.js';
import { applyShotScene } from './shots.js';
import { EmberwickGame } from './state.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const context = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 1207;
const game = new EmberwickGame(seed);
const audio = new LanternAudio();
let bestScore = 0;
try {
  bestScore = Number(window.localStorage.getItem('emberwick-best')) || 0;
} catch {
  bestScore = 0;
}

const shot = params.get('shot');
if (shot) applyShotScene(game, shot);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW.width * ratio);
  canvas.height = Math.round(VIEW.height * ratio);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function rememberBest() {
  if (game.totalScore > bestScore) {
    bestScore = game.totalScore;
    try {
      window.localStorage.setItem('emberwick-best', String(bestScore));
    } catch {
      // A private window may refuse storage; the run still counts.
    }
  }
}

function handleAction(action) {
  audio.ensureStarted();
  if (action === 'mute') {
    audio.toggleMute();
    return;
  }
  if (action === 'confirm') {
    if (game.screen === 'title' || game.screen === 'victory') game.startRun();
    else if (game.screen === 'courtClear') game.nextCourt();
    else if (game.screen === 'gameOver') game.retryCourt();
    else if (game.screen === 'paused') game.screen = 'playing';
    return;
  }
  if (action === 'pause') {
    if (game.screen === 'playing') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'playing';
    return;
  }
  if (action === 'restart') {
    if (game.screen === 'playing' || game.screen === 'paused' || game.screen === 'gameOver') {
      game.retryCourt();
    }
    return;
  }
  if (action === 'chalk') game.dropChalk();
  if (action === 'flare') game.throwFlare();
}

function inside(point, rect) {
  return rect && point.x >= rect.x && point.x <= rect.x + rect.w
    && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function handleClick(x, y) {
  audio.ensureStarted();
  const point = { x, y };
  const overlay = overlayButton(game.screen);
  if (inside(point, overlay)) {
    if (overlay.id === 'start' || overlay.id === 'again') game.startRun();
    else if (overlay.id === 'next') game.nextCourt();
    else if (overlay.id === 'retry') game.retryCourt();
    else if (overlay.id === 'resume') game.screen = 'playing';
    return;
  }
  for (const button of panelButtons()) {
    if (!inside(point, button)) continue;
    if (button.id === 'title') {
      game.screen = 'title';
      game.loadCourt(0);
    } else {
      handleAction(button.id);
    }
    return;
  }
  if (game.screen === 'playing' && x < VIEW.mazeWidth) {
    const camera = cameraFor(game);
    const cellX = Math.floor((x - camera.x) / VIEW.cell);
    const cellY = Math.floor((y - camera.y) / VIEW.cell);
    if (cellX >= 0 && cellY >= 0 && cellX < game.maze.cols && cellY < game.maze.rows) {
      game.walkTo(cellX, cellY);
    }
  }
}

const input = new Input(canvas, { onAction: handleAction, onClick: handleClick });

let lastFrame = performance.now();
let statusClock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!shot) game.update(dt, input.snapshot());
  for (const event of game.drainEvents()) {
    audio.play(event.type);
    if (event.type === 'clear' || event.type === 'victory') rememberBest();
  }
  drawScene(context, game, now, { muted: audio.muted, bestScore });
  statusClock += dt;
  if (statusClock > 1) {
    statusClock = 0;
    statusLine.textContent = `${game.court().name}. ${game.shardsHeld} of `
      + `${game.court().shards} sun shards. Lantern oil ${Math.ceil(game.oil)}. `
      + `Gate ${game.gateOpen ? 'open' : 'sealed'}.`;
  }
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
