// VOID MINER — everything drawn on the canvas.
//
// One render pass per frame: the starfield, the entities, the particles,
// then the HUD (score at the top, lives in a corner, wave number), then
// the title or game-over screen when the state calls for one. The nearest
// threat — the asteroid closest to the drone — always gets a red ring, so
// the eye finds the danger first.

import { COLORS, DRONE, LIVES, VIEW } from './config.js';

function makeStars(rng, count, width, height) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng.next() * width,
      y: rng.next() * height,
      radius: rng.next() < 0.85 ? 1 : 2,
      depth: rng.range(0.15, 0.6), // parallax: far stars drift slower
      twinkle: rng.range(0, Math.PI * 2),
    });
  }
  return stars;
}

export function createRenderer(canvas, rng) {
  const ctx = canvas.getContext('2d');
  const stars = makeStars(rng, 130, VIEW.width, VIEW.height);
  const nebulae = [];
  for (let i = 0; i < 4; i++) {
    nebulae.push({
      x: rng.range(0, VIEW.width),
      y: rng.range(0, VIEW.height),
      radius: rng.range(180, 320),
      hue: rng.pick(['#1a1440', '#0d2b45', '#3d1140', '#0a3340']),
    });
  }

  function drawBackground(time) {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const nebula of nebulae) {
      const gradient = ctx.createRadialGradient(
        nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius,
      );
      gradient.addColorStop(0, nebula.hue);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    for (const star of stars) {
      const drift = (time * 6 * star.depth) % VIEW.width;
      const x = (star.x - drift + VIEW.width) % VIEW.width;
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + star.twinkle));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = COLORS.star;
      ctx.beginPath();
      ctx.arc(x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawDrone(world) {
    const drone = world.drone;
    const now = world.time;
    // Blinking while invulnerable after a hit: the player sees the grace.
    if (now < drone.invulnerableUntil && Math.floor(now * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(drone.x, drone.y);
    ctx.rotate(drone.angle);
    // Engine flame while thrusting.
    if (drone.thrusting) {
      const flicker = 14 + Math.random() * 12;
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(-DRONE.radius - 2, -6);
      ctx.lineTo(-DRONE.radius - 2 - flicker, 0);
      ctx.lineTo(-DRONE.radius - 2, 6);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a chunky mining drone with a drill nose and side pods.
    ctx.fillStyle = COLORS.drone;
    ctx.beginPath();
    ctx.moveTo(DRONE.radius + 6, 0);
    ctx.lineTo(2, -11);
    ctx.lineTo(-DRONE.radius, -13);
    ctx.lineTo(-DRONE.radius - 4, -6);
    ctx.lineTo(-DRONE.radius - 4, 6);
    ctx.lineTo(-DRONE.radius, 13);
    ctx.lineTo(2, 11);
    ctx.closePath();
    ctx.fill();
    // Drill nose.
    ctx.fillStyle = '#c8fff8';
    ctx.beginPath();
    ctx.moveTo(DRONE.radius + 6, 0);
    ctx.lineTo(DRONE.radius - 2, -4);
    ctx.lineTo(DRONE.radius - 2, 4);
    ctx.closePath();
    ctx.fill();
    // Cockpit.
    ctx.fillStyle = COLORS.droneCore;
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Shield ring while the shield is up.
    if (now < drone.shieldUntil) {
      ctx.strokeStyle = COLORS.shield;
      ctx.globalAlpha = 0.65 + 0.3 * Math.sin(now * 6);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drone.x, drone.y, DRONE.radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawAsteroid(asteroid, isThreat) {
    ctx.save();
    ctx.translate(asteroid.x, asteroid.y);
    ctx.rotate(asteroid.angle);
    ctx.beginPath();
    const count = asteroid.vertices.length;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = asteroid.radius * asteroid.vertices[i];
      if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fillStyle = COLORS.asteroid;
    ctx.fill();
    ctx.strokeStyle = COLORS.asteroidRim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Craters: two dark pits so the rock reads as a rock, not a blob.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(-asteroid.radius * 0.3, -asteroid.radius * 0.2, asteroid.radius * 0.22, 0, Math.PI * 2);
    ctx.arc(asteroid.radius * 0.35, asteroid.radius * 0.3, asteroid.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The nearest threat wears a pulsing red ring: danger you can find.
    if (isThreat) {
      ctx.strokeStyle = COLORS.danger;
      ctx.globalAlpha = 0.55 + 0.4 * Math.sin(performance.now() / 140);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(asteroid.x, asteroid.y, asteroid.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawCrystal(crystal) {
    const pulse = 1 + 0.16 * Math.sin(crystal.pulse);
    const r = crystal.radius * pulse;
    // Glow halo, then the diamond, then a white core.
    const glow = ctx.createRadialGradient(crystal.x, crystal.y, 0, crystal.x, crystal.y, r * 2.6);
    glow.addColorStop(0, 'rgba(255,93,242,0.5)');
    glow.addColorStop(1, 'rgba(255,93,242,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(crystal.x, crystal.y, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(crystal.x, crystal.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.crystal;
    ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.restore();
    ctx.fillStyle = COLORS.crystalCore;
    ctx.beginPath();
    ctx.arc(crystal.x, crystal.y, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPickup(pickup) {
    const pulse = 1 + 0.2 * Math.sin(pickup.pulse);
    ctx.strokeStyle = COLORS.shield;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y, pickup.radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.shield;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', pickup.x, pickup.y + 1);
  }

  function drawHud(world) {
    // Top strip: score dead centre at the top, wave on the left, hull
    // (lives) on the right — every frame, every state that plays.
    ctx.fillStyle = 'rgba(5,6,15,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.hudHeight);
    ctx.strokeStyle = 'rgba(143,163,200,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.hudHeight - 0.5);
    ctx.lineTo(VIEW.width, VIEW.hudHeight - 0.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`WAVE ${world.wave}`, 24, 24);
    ctx.font = '13px sans-serif';
    ctx.fillText('VOID MINER', 24, 46);

    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('SCORE', VIEW.width / 2, 18);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 30px monospace';
    ctx.fillText(String(world.score).padStart(6, '0'), VIEW.width / 2, 44);

    // Hull: one drone wedge per remaining life in the top-right corner.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('HULL', VIEW.width - 24, 18);
    for (let i = 0; i < LIVES; i++) {
      const x = VIEW.width - 34 - i * 30;
      const y = 44;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = i < world.lives ? COLORS.drone : 'rgba(143,163,200,0.25)';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Combo meter under the score while a chain is alive.
    if (world.combo > 1) {
      const step = Math.min(world.combo, 5);
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.crystal;
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`COMBO x${step}`, VIEW.width / 2, VIEW.hudHeight + 22);
      ctx.fillStyle = 'rgba(255,93,242,0.3)';
      ctx.fillRect(VIEW.width / 2 - 60, VIEW.hudHeight + 34, 120, 4);
      ctx.fillStyle = COLORS.crystal;
      ctx.fillRect(VIEW.width / 2 - 60, VIEW.hudHeight + 34, 120 * (world.comboTimer / 4), 4);
    }

    // Shield timer, bottom-left, while the shield is up.
    if (world.time < world.drone.shieldUntil) {
      const left = Math.ceil(world.drone.shieldUntil - world.time);
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.shield;
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`SHIELD ${left}s`, 24, VIEW.height - 24);
    }
  }

  function drawBanner(world) {
    if (world.time >= world.bannerUntil || !world.banner) return;
    const remain = world.bannerUntil - world.time;
    ctx.globalAlpha = Math.min(1, remain);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.waveBanner;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(world.banner, VIEW.width / 2, VIEW.height / 2 - 40);
    ctx.globalAlpha = 1;
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(5,6,15,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.title;
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('VOID MINER', VIEW.width / 2, 250);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '20px sans-serif';
    ctx.fillText('Pilot your drone through the asteroid field. Mine the crystals. Do not die.', VIEW.width / 2, 305);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('WASD / ARROWS — FLY      SPACE / CLICK — FIRE      M — MUTE', VIEW.width / 2, 380);
    ctx.fillStyle = COLORS.crystal;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Chain crystals without a hit to raise your combo — risk pays.', VIEW.width / 2, 425);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 26px sans-serif';
    const blink = 0.55 + 0.45 * Math.sin(world.time * 4);
    ctx.globalAlpha = blink;
    ctx.fillText('PRESS ENTER OR SPACE TO LAUNCH', VIEW.width / 2, 500);
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '15px sans-serif';
    ctx.fillText('3 hull. Near misses pay +25. A shield drifts by once a wave.', VIEW.width / 2, 545);
  }

  function drawGameOver(world) {
    ctx.fillStyle = 'rgba(5,6,15,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const stats = world.finalStats ?? { score: world.score, wave: world.wave, crystals: 0, asteroids: 0, bestCombo: 0 };
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gameOver;
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('GAME OVER', VIEW.width / 2, 240);
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('FINAL SCORE', VIEW.width / 2, 300);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 64px monospace';
    ctx.fillText(String(stats.score).padStart(6, '0'), VIEW.width / 2, 360);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '20px sans-serif';
    ctx.fillText(
      `Reached wave ${stats.wave}  ·  ${stats.crystals} crystals mined  ·  ${stats.asteroids} asteroids shattered  ·  best combo x${Math.min(stats.bestCombo, 5)}`,
      VIEW.width / 2,
      420,
    );
    const blink = 0.55 + 0.45 * Math.sin(world.time * 4);
    ctx.globalAlpha = blink;
    ctx.fillStyle = COLORS.waveBanner;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('PRESS R TO FLY AGAIN', VIEW.width / 2, 490);
    ctx.globalAlpha = 1;
  }

  function render(world) {
    ctx.save();
    // Screen shake on hits: a small random offset that decays in world.js.
    if (world.shake > 0) {
      const mag = world.shake * 14;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawBackground(world.time);
    for (const crystal of world.crystals) drawCrystal(crystal);
    for (const pickup of world.pickups) drawPickup(pickup);
    for (const asteroid of world.asteroids) {
      drawAsteroid(asteroid, world.state === 'playing' && world.nearestThreat === asteroid);
    }
    for (const bullet of world.bullets) {
      ctx.fillStyle = COLORS.bullet;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const particle of world.particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const text of world.floatTexts) {
      ctx.globalAlpha = Math.max(0, text.life / text.maxLife);
      ctx.fillStyle = text.color;
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text.text, text.x, text.y);
    }
    ctx.globalAlpha = 1;
    if (world.state !== 'title') drawDrone(world);
    ctx.restore();

    drawHud(world);
    drawBanner(world);
    if (world.state === 'title') drawTitle(world);
    if (world.state === 'gameover') drawGameOver(world);
  }

  return { render };
}
