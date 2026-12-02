// VOID MINER — bootstrap and the frame loop.
//
// Wires the canvas, input, audio, world and renderer together and runs a
// fixed-step update (60 Hz) with a render every animation frame. The loop
// clamps the frame delta so a tab that was hidden cannot jump the sim.

import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { makeRng } from './random.js';
import { createRenderer } from './render.js';
import { createStagedWorld } from './shots.js';
import { updateWorld } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const audio = createAudio();
const input = createInput(canvas);
const world = createStagedWorld();
const renderer = createRenderer(canvas, makeRng(20261203));

// First gesture unlocks audio (browsers require one) and starts the game
// from the title screen; M toggles mute at any time.
window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (event.code === 'KeyM') audio.toggleMute();
});
canvas.addEventListener('pointerdown', () => audio.unlock());

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  accumulator += delta;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    updateWorld(world, input, audio, STEP);
    accumulator -= STEP;
    steps += 1;
  }
  if (steps === 5) accumulator = 0; // never spiral after a long stall
  renderer.render(world);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
