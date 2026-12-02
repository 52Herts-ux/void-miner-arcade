// VOID MINER — staged scenes for the entry's screenshots.
//
// ?shot=start|play|intense|gameover (with ?seed=N) builds a fixed scene
// from the game's own code and freezes the simulation, so a screenshot
// shows exactly that state. Nothing here draws outside the game: it only
// sets up world state and lets the normal renderer paint it.
//
//   start    — the title screen over a drifting field
//   play     — mid-play: score, hull and wave all on the HUD
//   intense  — a hot moment: combo chain, shield up, crystals everywhere
//   gameover — the game-over screen with a final score

import { COLORS, VIEW } from './config.js';
import { createAsteroid, createCrystal, createFloatText, createShieldPickup } from './entities.js';
import { createWorld } from './world.js';

function scatterAsteroids(world, count, tiers) {
  for (let i = 0; i < count; i++) {
    const tier = tiers[i % tiers.length];
    const asteroid = createAsteroid(
      world.rng,
      tier,
      world.rng.range(80, VIEW.width - 80),
      world.rng.range(140, VIEW.height - 80),
      world.wave,
    );
    // Staged rocks drift slowly so the frozen frame reads calmly.
    asteroid.vx *= 0.4;
    asteroid.vy *= 0.4;
    world.asteroids.push(asteroid);
  }
}

function scatterCrystals(world, count) {
  for (let i = 0; i < count; i++) {
    world.crystals.push(
      createCrystal(world.rng, world.rng.range(120, VIEW.width - 120), world.rng.range(160, VIEW.height - 120)),
    );
  }
}

export function stageShot(world, shot) {
  if (shot === 'start') {
    world.state = 'title';
    world.time = 3.2; // a little star drift, title blink mid-cycle
    scatterAsteroids(world, 6, [2, 1, 0, 2, 1, 2]);
    scatterCrystals(world, 4);
    world.frozen = true;
    return true;
  }

  if (shot === 'play') {
    world.state = 'playing';
    world.time = 47.5;
    world.score = 2840;
    world.wave = 3;
    world.lives = 3;
    world.combo = 0;
    world.drone.x = VIEW.width / 2 - 40;
    world.drone.y = VIEW.height - 220;
    world.drone.angle = -Math.PI / 2;
    world.drone.vx = 120;
    world.drone.vy = -60;
    world.drone.thrusting = true;
    scatterAsteroids(world, 9, [2, 1, 2, 0, 1, 2, 0, 1, 2]);
    scatterCrystals(world, 5);
    // One bullet mid-flight and a burst where a rock just died.
    world.bullets.push({
      kind: 'bullet',
      x: world.drone.x + 30,
      y: world.drone.y - 90,
      vx: 0,
      vy: -720,
      radius: 4,
      life: 0.9,
    });
    world.floatTexts.push(createFloatText(world.drone.x + 120, world.drone.y - 140, '+200', COLORS.hudText));
    world.frozen = true;
    return true;
  }

  if (shot === 'intense') {
    world.state = 'playing';
    world.time = 96.0;
    world.score = 12750;
    world.wave = 5;
    world.lives = 2;
    world.combo = 4;
    world.comboTimer = 2.8;
    world.bestCombo = 4;
    world.drone.x = VIEW.width / 2;
    world.drone.y = VIEW.height - 260;
    world.drone.angle = -Math.PI / 2 + 0.35;
    world.drone.thrusting = true;
    world.drone.shieldUntil = world.time + 5;
    scatterAsteroids(world, 12, [2, 1, 0, 2, 1, 0, 2, 1, 2, 0, 1, 2]);
    scatterCrystals(world, 8);
    // The nearest rock sits close to the drone: the red threat ring shows.
    const threat = createAsteroid(world.rng, 1, world.drone.x + 150, world.drone.y - 120, world.wave);
    threat.vx = -40;
    threat.vy = 30;
    world.asteroids.push(threat);
    world.nearestThreat = threat;
    world.pickups.push(createShieldPickup(world.rng, world.drone.x - 260, world.drone.y - 60));
    world.floatTexts.push(createFloatText(world.drone.x - 40, world.drone.y - 120, '+400 x4', COLORS.crystal));
    world.floatTexts.push(createFloatText(world.drone.x + 90, world.drone.y - 200, 'NEAR MISS +25', COLORS.hudText));
    world.frozen = true;
    return true;
  }

  if (shot === 'gameover') {
    world.state = 'gameover';
    world.time = 132.0;
    world.score = 15840;
    world.wave = 6;
    world.lives = 0;
    world.finalStats = {
      score: 15840,
      wave: 6,
      crystals: 41,
      asteroids: 58,
      bestCombo: 5,
    };
    scatterAsteroids(world, 5, [2, 1, 2, 0, 1]);
    scatterCrystals(world, 3);
    world.frozen = true;
    return true;
  }

  return false;
}

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') ?? '1', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}

export function createStagedWorld() {
  const { shot, seed } = shotFromUrl();
  const world = createWorld(seed);
  if (shot) stageShot(world, shot);
  return world;
}
