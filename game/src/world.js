// VOID MINER — the game itself: state, waves, collisions, scoring.
//
// States: 'title' -> 'playing' -> 'gameover' -> 'playing' (R restarts).
// The world owns the score, lives, wave, combo and every list of entities.
// Rendering reads this state and draws it; it never mutates it.

import {
  ASTEROID,
  COLORS,
  CRYSTAL,
  DRONE,
  LIVES,
  PICKUP,
  VIEW,
  WAVE,
} from './config.js';
import {
  createAsteroid,
  createBurst,
  createCrystal,
  createDrone,
  createFloatText,
  createShieldPickup,
  spawnAsteroidAtEdge,
  updateAsteroid,
  updateBullet,
  updateCrystal,
  updateDrone,
  updateFloatText,
  updateParticle,
} from './entities.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  return {
    rng,
    state: 'title',
    time: 0,
    wave: 1,
    waveTime: 0,
    score: 0,
    lives: LIVES,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    crystalsCollected: 0,
    asteroidsDestroyed: 0,
    nearMisses: 0,
    shieldSpawnedThisWave: false,
    banner: '',
    bannerUntil: 0,
    drone: createDrone(),
    asteroids: [],
    crystals: [],
    bullets: [],
    pickups: [],
    particles: [],
    floatTexts: [],
    shake: 0,
    // The nearest asteroid to the drone, recomputed each frame so the
    // renderer can highlight the closest threat.
    nearestThreat: null,
    // Set by the staging helper; the loop skips updates while it is set.
    frozen: false,
    // Last run's summary, shown on the game-over screen.
    finalStats: null,
  };
}

function startWave(world) {
  const count = Math.min(
    ASTEROID.maxCount,
    ASTEROID.baseCount + ASTEROID.perWave * (world.wave - 1),
  );
  world.asteroids = [];
  for (let i = 0; i < count; i++) {
    // The first wave is all large rocks; later waves mix in medium ones.
    const tier = world.wave === 1 || world.rng.next() < 0.7 ? 2 : 1;
    world.asteroids.push(spawnAsteroidAtEdge(world.rng, tier, world.wave));
  }
  world.waveTime = 0;
  world.shieldSpawnedThisWave = false;
  world.banner = `WAVE ${world.wave}`;
  world.bannerUntil = world.time + WAVE.bannerSeconds;
}

export function startGame(world, audio) {
  const fresh = createWorld((Math.random() * 0xffffffff) >>> 0);
  // Keep the same object identity (the renderer holds a reference) and
  // copy the fresh run's fields over it.
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  world.state = 'playing';
  world.drone = createDrone();
  startWave(world);
  if (audio) audio.waveClear();
}

function endGame(world, audio) {
  world.state = 'gameover';
  world.finalStats = {
    score: world.score,
    wave: world.wave,
    crystals: world.crystalsCollected,
    asteroids: world.asteroidsDestroyed,
    bestCombo: world.bestCombo,
  };
  if (audio) audio.gameOver();
}

function award(world, points, x, y, label) {
  world.score += points;
  if (x !== undefined) {
    world.floatTexts.push(createFloatText(x, y, label ?? `+${points}`, COLORS.hudText));
  }
}

function breakAsteroid(world, asteroid, audio) {
  world.asteroidsDestroyed += 1;
  award(world, ASTEROID.score[asteroid.tier]);
  world.particles.push(
    ...createBurst(world.rng, asteroid.x, asteroid.y, COLORS.asteroidRim, asteroid.tier === 2 ? 16 : 10, 220),
  );
  if (audio) audio.explosion(asteroid.tier === 2);
  // A rock may drop a crystal; bigger rocks drop more often.
  if (world.rng.next() < CRYSTAL.dropChance[asteroid.tier]) {
    world.crystals.push(createCrystal(world.rng, asteroid.x, asteroid.y));
  }
  // Large and medium rocks split into two smaller ones.
  if (asteroid.tier > 0) {
    for (let i = 0; i < ASTEROID.splitInto; i++) {
      const child = createAsteroid(world.rng, asteroid.tier - 1, asteroid.x, asteroid.y, world.wave);
      const kick = world.rng.angle();
      child.vx = Math.cos(kick) * 120;
      child.vy = Math.sin(kick) * 120;
      world.asteroids.push(child);
    }
  }
}

function collectCrystal(world, crystal, audio) {
  world.combo += 1;
  world.comboTimer = CRYSTAL.comboWindowSeconds;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  world.crystalsCollected += 1;
  const step = CRYSTAL.comboSteps[Math.min(world.combo, CRYSTAL.comboSteps.length) - 1];
  const points = CRYSTAL.baseScore * step;
  award(world, points, crystal.x, crystal.y - 14, `+${points}${world.combo > 1 ? ` x${step}` : ''}`);
  world.particles.push(...createBurst(world.rng, crystal.x, crystal.y, COLORS.crystal, 8, 140));
  if (audio) audio.pickup(world.combo);
}

function damageDrone(world, audio) {
  const now = world.time;
  if (now < world.drone.invulnerableUntil) return;
  if (now < world.drone.shieldUntil) {
    // The shield eats the hit and pops; the combo survives.
    world.drone.shieldUntil = 0;
    world.shake = 0.35;
    world.particles.push(...createBurst(world.rng, world.drone.x, world.drone.y, COLORS.shield, 18, 260));
    if (audio) audio.hit();
    return;
  }
  world.lives -= 1;
  world.combo = 0;
  world.comboTimer = 0;
  world.shake = 0.5;
  world.drone.invulnerableUntil = now + DRONE.invulnerableSeconds;
  world.particles.push(...createBurst(world.rng, world.drone.x, world.drone.y, COLORS.drone, 24, 300));
  world.particles.push(...createBurst(world.rng, world.drone.x, world.drone.y, COLORS.danger, 12, 200));
  if (audio) audio.hit();
  if (world.lives <= 0) {
    endGame(world, audio);
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function updatePlaying(world, input, audio, dt) {
  const drone = world.drone;
  const now = world.time;

  updateDrone(drone, input, dt, now, (bullet) => {
    world.bullets.push(bullet);
    if (audio) audio.shoot();
  });

  // The shield pickup arrives once per wave, partway through it.
  if (!world.shieldSpawnedThisWave && world.waveTime > PICKUP.shieldAtSeconds) {
    world.shieldSpawnedThisWave = true;
    world.pickups.push(
      createShieldPickup(world.rng, world.rng.range(120, VIEW.width - 120), world.rng.range(160, VIEW.height - 160)),
    );
  }

  for (const asteroid of world.asteroids) updateAsteroid(asteroid, dt);
  for (const crystal of world.crystals) updateCrystal(crystal, dt);
  world.crystals = world.crystals.filter((c) => c.age < CRYSTAL.lifetimeSeconds);

  // Bullets: move, age out, hit asteroids.
  for (const bullet of world.bullets) updateBullet(bullet, dt);
  world.bullets = world.bullets.filter(
    (b) => b.life > 0 && b.x > -20 && b.x < VIEW.width + 20 && b.y > VIEW.hudHeight - 20 && b.y < VIEW.height + 20,
  );
  const deadAsteroids = new Set();
  const spentBullets = new Set();
  for (const bullet of world.bullets) {
    for (const asteroid of world.asteroids) {
      if (deadAsteroids.has(asteroid)) continue;
      if (distance(bullet, asteroid) < asteroid.radius + bullet.radius) {
        deadAsteroids.add(asteroid);
        spentBullets.add(bullet);
        break;
      }
    }
  }
  if (deadAsteroids.size > 0) {
    for (const asteroid of deadAsteroids) breakAsteroid(world, asteroid, audio);
    world.asteroids = world.asteroids.filter((a) => !deadAsteroids.has(a));
    world.bullets = world.bullets.filter((b) => !spentBullets.has(b));
  }

  // Combo clock: the chain only lives while pickups keep coming.
  if (world.combo > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }

  // Crystals: collected on touch, with the combo multiplier applied.
  const eaten = new Set();
  for (const crystal of world.crystals) {
    if (distance(crystal, drone) < crystal.radius + drone.radius) {
      eaten.add(crystal);
      collectCrystal(world, crystal, audio);
    }
  }
  if (eaten.size > 0) world.crystals = world.crystals.filter((c) => !eaten.has(c));

  // Shield pickup on touch.
  const taken = new Set();
  for (const pickup of world.pickups) {
    if (distance(pickup, drone) < pickup.radius + drone.radius) {
      taken.add(pickup);
      drone.shieldUntil = now + DRONE.shieldSeconds;
      world.floatTexts.push(createFloatText(drone.x, drone.y - 28, 'SHIELD!', COLORS.shield));
      if (audio) audio.shield();
    }
  }
  if (taken.size > 0) world.pickups = world.pickups.filter((p) => !taken.has(p));

  // Asteroids vs the drone: near-miss bonus first, then the hit.
  world.nearestThreat = null;
  let nearestDistance = Infinity;
  for (const asteroid of world.asteroids) {
    const d = distance(asteroid, drone);
    if (d < nearestDistance) {
      nearestDistance = d;
      world.nearestThreat = asteroid;
    }
    const touch = asteroid.radius + drone.radius;
    if (d < touch) {
      damageDrone(world, audio);
      if (world.state !== 'playing') return; // the hit ended the game
      // Shove the rock away so one hit cannot chain into another.
      const push = Math.atan2(asteroid.y - drone.y, asteroid.x - drone.x);
      asteroid.vx = Math.cos(push) * 160;
      asteroid.vy = Math.sin(push) * 160;
    } else if (!asteroid.nearMissPaid && d < touch + ASTEROID.nearMissDistance) {
      asteroid.nearMissPaid = true;
      world.nearMisses += 1;
      award(world, ASTEROID.nearMissScore, drone.x, drone.y - 26, `NEAR MISS +${ASTEROID.nearMissScore}`);
      if (audio) audio.nearMiss();
    }
  }

  // Wave cleared: bonus, banner, next wave.
  if (world.asteroids.length === 0) {
    const bonus = WAVE.clearBonus + WAVE.clearBonusPerWave * world.wave;
    award(world, bonus);
    world.floatTexts.push(
      createFloatText(VIEW.width / 2, VIEW.height / 2 - 60, `WAVE ${world.wave} CLEAR  +${bonus}`, COLORS.waveBanner),
    );
    world.wave += 1;
    if (audio) audio.waveClear();
    startWave(world);
  }

  // Particles and floating text age out.
  for (const particle of world.particles) updateParticle(particle, dt);
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const text of world.floatTexts) updateFloatText(text, dt);
  world.floatTexts = world.floatTexts.filter((t) => t.life > 0);
  world.shake = Math.max(0, world.shake - dt * 1.4);
  world.waveTime += dt;
}

export function updateWorld(world, input, audio, dt) {
  if (world.frozen) return;
  world.time += dt;
  if (world.state === 'title') {
    // The title screen idles over a drifting field so it looks alive.
    if (world.asteroids.length === 0) {
      for (let i = 0; i < 6; i++) {
        world.asteroids.push(spawnAsteroidAtEdge(world.rng, world.rng.pick([0, 1, 2]), 1));
      }
    }
    for (const asteroid of world.asteroids) updateAsteroid(asteroid, dt);
    if (input.consume('Enter') || input.consume('Space')) {
      startGame(world, audio);
    }
    return;
  }
  if (world.state === 'playing') {
    updatePlaying(world, input, audio, dt);
    return;
  }
  if (world.state === 'gameover') {
    for (const particle of world.particles) updateParticle(particle, dt);
    world.particles = world.particles.filter((p) => p.life > 0);
    if (input.consume('KeyR') || input.consume('Enter') || input.consume('Space')) {
      startGame(world, audio);
    }
  }
}
