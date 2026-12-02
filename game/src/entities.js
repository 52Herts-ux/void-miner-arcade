// VOID MINER — entity factories and per-frame updates.
//
// Entities are plain objects; each factory takes the world's RNG so the
// staged screenshots can seed the exact same field. No entity knows about
// the game rules: world.js decides collisions, scoring and waves.

import { ASTEROID, CRYSTAL, DRONE, PICKUP, VIEW } from './config.js';

// ---- Drone ---------------------------------------------------------------

export function createDrone() {
  return {
    kind: 'drone',
    x: VIEW.width / 2,
    y: VIEW.height / 2 + 120,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose points up
    radius: DRONE.radius,
    fireTimer: 0,
    invulnerableUntil: 0,
    shieldUntil: 0,
    thrusting: false,
  };
}

export function updateDrone(drone, input, dt, now, onShoot) {
  const thrust = input.thrust;
  drone.thrusting = thrust !== null;
  if (thrust) {
    drone.vx += thrust.x * DRONE.accel * dt;
    drone.vy += thrust.y * DRONE.accel * dt;
  } else if (input.mouse.active && performance.now() - input.mouse.movedAt < 2500) {
    // The mouse steers: the drone chases the pointer when it moved lately
    // and no thrust key is held. Keyboard always wins over the mouse.
    const dx = input.mouse.x - drone.x;
    const dy = input.mouse.y - drone.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 24) {
      const pull = Math.min(1, dist / 160);
      drone.vx += (dx / dist) * DRONE.accel * 0.7 * pull * dt;
      drone.vy += (dy / dist) * DRONE.accel * 0.7 * pull * dt;
      drone.thrusting = true;
    }
  }
  const drag = Math.exp(-DRONE.damping * dt);
  drone.vx *= drag;
  drone.vy *= drag;
  const speed = Math.hypot(drone.vx, drone.vy);
  if (speed > DRONE.maxSpeed) {
    drone.vx = (drone.vx / speed) * DRONE.maxSpeed;
    drone.vy = (drone.vy / speed) * DRONE.maxSpeed;
  }
  drone.x += drone.vx * dt;
  drone.y += drone.vy * dt;
  // The drone is clamped to the field, HUD strip excluded.
  drone.x = Math.max(DRONE.radius, Math.min(VIEW.width - DRONE.radius, drone.x));
  drone.y = Math.max(VIEW.hudHeight + DRONE.radius, Math.min(VIEW.height - DRONE.radius, drone.y));
  // The nose follows the direction of travel; while idle it stays put.
  if (speed > 30) drone.angle = Math.atan2(drone.vy, drone.vx);

  drone.fireTimer -= dt;
  if (input.firing && drone.fireTimer <= 0) {
    drone.fireTimer = DRONE.fireCooldown;
    onShoot({
      kind: 'bullet',
      x: drone.x + Math.cos(drone.angle) * (DRONE.radius + 6),
      y: drone.y + Math.sin(drone.angle) * (DRONE.radius + 6),
      vx: Math.cos(drone.angle) * DRONE.bulletSpeed,
      vy: Math.sin(drone.angle) * DRONE.bulletSpeed,
      radius: 4,
      life: 0.9,
    });
  }
}

// ---- Asteroids -----------------------------------------------------------

export function createAsteroid(rng, tier, x, y, wave) {
  const speed = Math.min(
    ASTEROID.maxSpeed,
    ASTEROID.baseSpeed + ASTEROID.speedPerWave * (wave - 1) + rng.range(0, 30),
  );
  const heading = rng.angle();
  // An irregular polygon: 9 vertices, each pulled in or out a little.
  const vertices = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    vertices.push(rng.range(0.72, 1.12));
  }
  return {
    kind: 'asteroid',
    tier, // 2 large, 1 medium, 0 small
    x,
    y,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    radius: ASTEROID.radius[tier],
    angle: rng.angle(),
    spin: rng.range(-1.4, 1.4),
    vertices,
    nearMissPaid: false,
  };
}

// Spawn just outside a random edge, drifting into the field.
export function spawnAsteroidAtEdge(rng, tier, wave) {
  const edge = rng.int(0, 3);
  const margin = 60;
  let x;
  let y;
  if (edge === 0) {
    x = rng.range(0, VIEW.width);
    y = VIEW.hudHeight - margin;
  } else if (edge === 1) {
    x = rng.range(0, VIEW.width);
    y = VIEW.height + margin;
  } else if (edge === 2) {
    x = -margin;
    y = rng.range(VIEW.hudHeight, VIEW.height);
  } else {
    x = VIEW.width + margin;
    y = rng.range(VIEW.hudHeight, VIEW.height);
  }
  return createAsteroid(rng, tier, x, y, wave);
}

export function updateAsteroid(asteroid, dt) {
  asteroid.x += asteroid.vx * dt;
  asteroid.y += asteroid.vy * dt;
  asteroid.angle += asteroid.spin * dt;
  // Asteroids bounce off the field edges so the threat stays on screen.
  if (asteroid.x < asteroid.radius) {
    asteroid.x = asteroid.radius;
    asteroid.vx = Math.abs(asteroid.vx);
  } else if (asteroid.x > VIEW.width - asteroid.radius) {
    asteroid.x = VIEW.width - asteroid.radius;
    asteroid.vx = -Math.abs(asteroid.vx);
  }
  if (asteroid.y < VIEW.hudHeight + asteroid.radius) {
    asteroid.y = VIEW.hudHeight + asteroid.radius;
    asteroid.vy = Math.abs(asteroid.vy);
  } else if (asteroid.y > VIEW.height - asteroid.radius) {
    asteroid.y = VIEW.height - asteroid.radius;
    asteroid.vy = -Math.abs(asteroid.vy);
  }
}

// ---- Crystals ------------------------------------------------------------

export function createCrystal(rng, x, y) {
  return {
    kind: 'crystal',
    x,
    y,
    vx: rng.range(-24, 24),
    vy: rng.range(-24, 24),
    radius: CRYSTAL.radius,
    age: 0,
    pulse: rng.range(0, Math.PI * 2),
  };
}

export function updateCrystal(crystal, dt) {
  crystal.age += dt;
  crystal.pulse += dt * 5;
  crystal.x += crystal.vx * dt;
  crystal.y += crystal.vy * dt;
  crystal.x = Math.max(CRYSTAL.radius, Math.min(VIEW.width - CRYSTAL.radius, crystal.x));
  crystal.y = Math.max(VIEW.hudHeight + CRYSTAL.radius, Math.min(VIEW.height - CRYSTAL.radius, crystal.y));
}

// ---- Shield pickup -------------------------------------------------------

export function createShieldPickup(rng, x, y) {
  return {
    kind: 'shield',
    x,
    y,
    radius: PICKUP.shieldRadius,
    pulse: rng.range(0, Math.PI * 2),
  };
}

// ---- Bullets -------------------------------------------------------------

export function updateBullet(bullet, dt) {
  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;
  bullet.life -= dt;
}

// ---- Particles and floating text -----------------------------------------

export function createBurst(rng, x, y, color, count, speed) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = rng.angle();
    const v = rng.range(speed * 0.3, speed);
    particles.push({
      kind: 'particle',
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      radius: rng.range(1.5, 4),
      color,
      life: rng.range(0.35, 0.8),
      maxLife: 0.8,
    });
  }
  return particles;
}

export function updateParticle(particle, dt) {
  particle.x += particle.vx * dt;
  particle.y += particle.vy * dt;
  particle.vx *= Math.exp(-2.2 * dt);
  particle.vy *= Math.exp(-2.2 * dt);
  particle.life -= dt;
}

export function createFloatText(x, y, text, color) {
  return { kind: 'floatText', x, y, text, color, life: 1.1, maxLife: 1.1 };
}

export function updateFloatText(item, dt) {
  item.y -= 34 * dt;
  item.life -= dt;
}
