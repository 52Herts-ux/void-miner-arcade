// VOID MINER — tuning constants. One place for every number the game
// balances on, so a tweak never means hunting through logic.

export const VIEW = {
  width: 1280,
  height: 800,
  // Playfield margin: the HUD strip lives at the top of the canvas.
  hudHeight: 64,
};

export const DRONE = {
  radius: 16,
  accel: 1500, // px per second^2 while a thrust key is held
  maxSpeed: 420, // px per second
  damping: 2.6, // velocity *= exp(-damping * dt) when no thrust
  fireCooldown: 0.16, // seconds between shots
  bulletSpeed: 720,
  invulnerableSeconds: 2.0, // after taking a hit
  shieldSeconds: 8.0, // timed shield pickup duration
};

export const ASTEROID = {
  // Spawned per wave: base count + perWave * (wave - 1).
  baseCount: 5,
  perWave: 2,
  maxCount: 26,
  // Speed grows with the wave number, capped so the field stays fair.
  baseSpeed: 55,
  speedPerWave: 9,
  maxSpeed: 210,
  // Radius by size tier: 2 = large, 1 = medium, 0 = small.
  radius: [14, 26, 44],
  score: [50, 100, 150],
  // A large asteroid breaks into this many medium ones, a medium into small.
  splitInto: 2,
  // An asteroid that comes this close without touching the drone pays out.
  nearMissDistance: 52,
  nearMissScore: 25,
};

export const CRYSTAL = {
  radius: 10,
  baseScore: 100,
  // Pickup chain: each crystal collected within the combo window raises
  // the multiplier by one step, up to the cap. Taking a hit resets it.
  comboWindowSeconds: 4.0,
  comboSteps: [1, 2, 3, 4, 5],
  // Crystals drift off after this long so the field never clutters.
  lifetimeSeconds: 14,
  // Chance a destroyed asteroid drops a crystal, by asteroid tier.
  dropChance: [0.35, 0.55, 0.8],
};

export const PICKUP = {
  shieldRadius: 14,
  // One shield pickup may appear per wave, after this many seconds in.
  shieldAtSeconds: 18,
};

export const WAVE = {
  clearBonus: 500,
  clearBonusPerWave: 100,
  bannerSeconds: 2.2,
};

export const LIVES = 3;

export const COLORS = {
  background: '#05060f',
  star: '#cdd6ff',
  drone: '#37f4e4',
  droneCore: '#e8fffc',
  bullet: '#ffe45e',
  crystal: '#ff5df2',
  crystalCore: '#ffffff',
  asteroid: '#8d7d6b',
  asteroidRim: '#d8c9b8',
  danger: '#ff3b4e',
  shield: '#4da6ff',
  hudText: '#eaf2ff',
  hudDim: '#8fa3c8',
  title: '#37f4e4',
  gameOver: '#ff3b4e',
  waveBanner: '#ffe45e',
};
