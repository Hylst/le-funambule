// ═══════════════════════════════════════════════════════════
// LE FUNAMBULE - Physics Engine
// ═══════════════════════════════════════════════════════════

// ─── Types ──────────────────────────────────────────────────
export type ObjectType = "circle" | "square" | "weight" | "bomb" | "star";

export interface FallingObject {
  id: number;
  type: ObjectType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  mass: number;
  color: string;
  rotation: number;
  rotSpeed: number;
  hit: boolean;
  hitTimer: number;   // countdown after hit for removal (ms)
  _passedRope: boolean;
  warning: boolean;   // shows a danger marker before reaching the rope
}

export interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;    // seconds remaining
  maxLife: number;
  color: string;
  size: number;
  type: "spark" | "dust" | "smoke" | "star";
}

export interface WindState {
  strength: number;       // current, -1..1
  targetStrength: number;
  changeTimer: number;
  gusts: WindGust[];
}

export interface WindGust {
  x: number; y: number;
  vx: number;
  life: number;
  length: number;
  alpha: number;
}

export interface GameState {
  // ── Physics ────────────────────────────────────────────
  angle: number;           // radians - 0 = perfectly upright
  angularVelocity: number; // rad/s

  // grace window: reduces angular velocity right after start & after hit
  graceTimer: number;      // ms - while > 0, extra damping
  shockAbsorber: number;   // 0..1 - multiplier on incoming torque (1 = full, 0 = absorbed)

  // ── Geometry ───────────────────────────────────────────
  pivotX: number;
  pivotY: number;
  acrobatLength: number;
  acrobatTopX: number;
  acrobatTopY: number;

  // ── Objects ────────────────────────────────────────────
  objects: FallingObject[];
  particles: Particle[];

  // ── Wind ───────────────────────────────────────────────
  wind: WindState;

  // ── Game state ─────────────────────────────────────────
  running: boolean;
  paused: boolean;
  gameOver: boolean;
  gameStarted: boolean;
  survivedTime: number; // ms
  level: number;
  score: number;
  highScore: number;

  // ── Spawning ───────────────────────────────────────────
  spawnTimer: number;
  spawnInterval: number;
  waveCount: number;

  // ── Input ──────────────────────────────────────────────
  leftPressed: boolean;
  rightPressed: boolean;
  // analog - set by gamepad or touch, -1..1
  leftAnalog: number;
  rightAnalog: number;

  // ── Canvas ─────────────────────────────────────────────
  width: number;
  height: number;

  // ── Feedback ───────────────────────────────────────────
  shakeX: number;
  shakeY: number;
  shakeDecay: number;
  hitFlashTimer: number;    // ms
  hitFlashIsBomb: boolean;
  levelUpTimer: number;     // ms
  comboCount: number;
  comboTimer: number;
  maxCombo: number;
  objectsDodged: number;

  // ── Audio signals (consumed by App) ────────────────────
  audioEvent: "none" | "hit" | "bomb" | "heavyhit";
  audioEventIntensity: number;

  // ── Onboarding ──────────────────────────────────────────
  onboardActive: boolean;
  onboardStep: string;
  onboardTimer: number;
}

// ─── Constants ──────────────────────────────────────────────
const GRAVITY_TORQUE     = 0.115;   // how strongly gravity pulls on tilt
const ANGULAR_DAMPING    = 2.8;     // natural friction (s⁻¹)
const CTRL_TORQUE        = 0.55;    // key press torque strength
const FALL_ANGLE         = Math.PI / 4;   // 45° → game over

// Stability: at launch & after each shock, we give extra damping for a short window
const GRACE_DURATION_START = 2500;  // ms of grace at game start
const GRACE_DURATION_HIT   = 600;   // ms of grace right after each hit
const GRACE_EXTRA_DAMPING  = 6.0;   // extra damping factor during grace

const WIND_BASE_INTERVAL   = 3500;
const WIND_BASE_PUSH       = 120;   // px/s²

const SPAWN_INITIAL        = 1800;

const FALL_SPEED_BASE_MIN  = 130;
const FALL_SPEED_BASE_MAX  = 220;

const COMBO_TIMEOUT        = 2200;

// ─── Helpers ────────────────────────────────────────────────
let _nextId = 1;
export const resetIdCounter = () => { _nextId = 1; };

const rnd  = (lo: number, hi: number) => Math.random() * (hi - lo) + lo;
const rndI = (lo: number, hi: number) => Math.floor(rnd(lo, hi + 1));

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}
export function hexAlpha(hex: string, a: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

const PALETTE = [
  "#FF6B6B","#FF9F43","#FFD93D","#6BCB77",
  "#4ECDC4","#45B7D1","#A89CFF","#E056A0",
];

// ─── Create state ────────────────────────────────────────────
export function createGameState(w: number, h: number): GameState {
  const pivotX = w / 2;
  const pivotY = h * 0.72;
  const len    = Math.min(h * 0.30, 210);
  return {
    angle: 0, angularVelocity: 0,
    graceTimer: GRACE_DURATION_START,
    shockAbsorber: 0.5,          // absorb 50% of first hit
    pivotX, pivotY,
    acrobatLength: len,
    acrobatTopX: pivotX, acrobatTopY: pivotY - len / 2,
    objects: [], particles: [],
    wind: { strength: 0, targetStrength: 0, changeTimer: WIND_BASE_INTERVAL, gusts: [] },
    running: false, paused: false, gameOver: false, gameStarted: false,
    survivedTime: 0,
    level: 1, score: 0, highScore: 0,
    spawnTimer: SPAWN_INITIAL * 1.5, spawnInterval: SPAWN_INITIAL,
    waveCount: 0,
    leftPressed: false, rightPressed: false,
    leftAnalog: 0, rightAnalog: 0,
    width: w, height: h,
    shakeX: 0, shakeY: 0, shakeDecay: 0,
    hitFlashTimer: 0, hitFlashIsBomb: false,
    levelUpTimer: 0,
    comboCount: 0, comboTimer: 0, maxCombo: 0,
    objectsDodged: 0,
    audioEvent: "none", audioEventIntensity: 0,
    onboardActive: true,
    onboardStep: "welcome",
    onboardTimer: 0,
  };
}

// ─── Spawn ───────────────────────────────────────────────────
function spawnObject(s: GameState): FallingObject {
  const lvl = s.level;
  // Weighted type selection per level
  let type: ObjectType;
  const r = Math.random();
  if (lvl === 1)       type = r < 0.7 ? "circle" : "square";
  else if (lvl === 2)  type = r < 0.4 ? "circle" : r < 0.75 ? "square" : "weight";
  else if (lvl <= 4)   type = r < 0.3 ? "circle" : r < 0.55 ? "square" : r < 0.8 ? "weight" : "bomb";
  else                 type = r < 0.2 ? "circle" : r < 0.42 ? "square" : r < 0.65 ? "weight" : r < 0.85 ? "bomb" : "star";

  let size: number, mass: number;
  switch (type) {
    case "circle": size = rnd(16, 28); mass = size * 0.35; break;
    case "square": size = rnd(18, 32); mass = size * 0.50; break;
    case "weight": size = rnd(14, 22); mass = size * 2.00; break;
    case "bomb":   size = rnd(20, 34); mass = size * 0.80; break;
    case "star":   size = rnd(18, 28); mass = size * 0.55; break;
  }

  const color  = PALETTE[rndI(0, PALETTE.length - 1)];
  const boost  = Math.min(160, lvl * 12);
  const vy     = rnd(FALL_SPEED_BASE_MIN + boost, FALL_SPEED_BASE_MAX + boost * 1.4);

  // Never spawn directly above the funambule - force lateral spread at high levels
  let x = rnd(size + 20, s.width - size - 20);
  if (lvl >= 3 && Math.random() < 0.4) {
    // Aim deliberately left or right of acrobat (lever arm trick)
    const side = Math.random() < 0.5 ? -1 : 1;
    x = s.pivotX + side * rnd(s.acrobatLength * 0.25, s.acrobatLength * 0.55);
    x = Math.max(size + 10, Math.min(s.width - size - 10, x));
  }

  return {
    id: _nextId++,
    type, x, y: -size - rnd(0, 60),
    vx: 0, vy,
    size, mass, color,
    rotation: 0, rotSpeed: rnd(-4, 4),
    hit: false, hitTimer: 0,
    _passedRope: false,
    warning: false,
  };
}

// ─── Particles ───────────────────────────────────────────────
function emitParticles(
  out: Particle[], x: number, y: number,
  color: string, count: number,
  type: Particle["type"] = "spark",
  speedMult = 1.0
) {
  for (let i = 0; i < count; i++) {
    const angle = rnd(0, Math.PI * 2);
    const spd   = rnd(60, 340) * speedMult;
    out.push({
      x, y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - (type === "smoke" ? 80 : 0),
      life: rnd(0.25, type === "smoke" ? 1.4 : 0.85),
      maxLife: 0, // set below
      color, size: rnd(2, type === "smoke" ? 12 : 6),
      type,
    });
    out[out.length - 1].maxLife = out[out.length - 1].life;
  }
}

// ─── Update ──────────────────────────────────────────────────
export function updateGameState(state: GameState, dt: number): GameState {
  if (!state.running || state.gameOver || state.paused) return state;

  // Shallow-clone mutable fields
  const s: GameState = {
    ...state,
    wind: { ...state.wind, gusts: state.wind.gusts.map(g => ({ ...g })) },
    objects: state.objects.map(o => ({ ...o })),
    particles: state.particles.map(p => ({ ...p })),
  };

  const dtS = Math.min(dt / 1000, 0.05);

  // ── Reset audio event ────────────────────────────────────
  s.audioEvent = "none";
  s.audioEventIntensity = 0;

  // ── Time & level ─────────────────────────────────────────
  s.survivedTime += dt;
  const prevLevel = s.level;
  s.level = Math.floor(s.survivedTime / 18000) + 1; // level up every 18 s
  if (s.level > prevLevel) s.levelUpTimer = 2500;
  if (s.levelUpTimer > 0) s.levelUpTimer -= dt;

  s.spawnInterval = Math.max(220, SPAWN_INITIAL - (s.level - 1) * 130);
  s.score = Math.floor(s.survivedTime / 80) + s.maxCombo * 15;

  // ── Grace timer ──────────────────────────────────────────
  if (s.graceTimer > 0) s.graceTimer -= dt;

  // Shock absorber ramps up to 1.0 as grace expires (then locked at 1)
  if (s.graceTimer <= 0 && s.shockAbsorber < 1) {
    s.shockAbsorber = 1.0;
  }

  // ── Combo ────────────────────────────────────────────────
  if (s.comboTimer > 0) {
    s.comboTimer -= dt;
    if (s.comboTimer <= 0) s.comboCount = 0;
  }

  // ── Screen shake decay ───────────────────────────────────
  s.shakeDecay = Math.max(0, s.shakeDecay - dt * 0.018);
  s.shakeX = s.shakeDecay > 0 ? (Math.random() - 0.5) * s.shakeDecay * 2 : 0;
  s.shakeY = s.shakeDecay > 0 ? (Math.random() - 0.5) * s.shakeDecay * 2 : 0;

  // ── Hit flash ────────────────────────────────────────────
  if (s.hitFlashTimer > 0) s.hitFlashTimer -= dt;

  // ── Onboarding ───────────────────────────────────────────
  if (s.onboardActive) {
    s.onboardTimer += dt;
    // Advance onboarding steps based on time
    if (s.onboardTimer > 4000 && s.onboardStep === "welcome") {
      s.onboardStep = "controls";
      s.onboardTimer = 0;
    } else if (s.onboardTimer > 5000 && s.onboardStep === "controls") {
      s.onboardStep = "wind";
      s.onboardTimer = 0;
    } else if (s.onboardTimer > 4500 && s.onboardStep === "wind") {
      s.onboardStep = "objects";
      s.onboardTimer = 0;
    } else if (s.onboardTimer > 4500 && s.onboardStep === "objects") {
      s.onboardStep = "tilt";
      s.onboardTimer = 0;
    } else if (s.onboardTimer > 4000 && s.onboardStep === "tilt") {
      s.onboardActive = false;
      s.onboardStep = "done";
    }
  }

  // ── Wind ─────────────────────────────────────────────────
  s.wind.changeTimer -= dt;
  if (s.wind.changeTimer <= 0) {
    const maxWind = Math.min(1.2, 0.55 + (s.level - 1) * 0.08);
    s.wind.targetStrength = rnd(-maxWind, maxWind);
    s.wind.changeTimer = Math.max(1200, WIND_BASE_INTERVAL - (s.level - 1) * 200) + rnd(-400, 400);
  }
  s.wind.strength += (s.wind.targetStrength - s.wind.strength) * (1.5 * dtS);

  // Wind gusts
  for (const g of s.wind.gusts) {
    g.x  += g.vx * dtS;
    g.life -= dtS;
    g.alpha = Math.min(1, g.life * 3);
  }
  s.wind.gusts = s.wind.gusts.filter(g => g.life > 0);
  if (Math.abs(s.wind.strength) > 0.2 && Math.random() < Math.abs(s.wind.strength) * 0.25) {
    const dir = Math.sign(s.wind.strength);
    s.wind.gusts.push({
      x:      dir > 0 ? -rnd(0, 80) : s.width + rnd(0, 80),
      y:      rnd(60, s.height * 0.85),
      vx:     dir * rnd(180, 380) * Math.abs(s.wind.strength),
      life:   rnd(0.8, 2.4),
      length: rnd(30, 100),
      alpha:  1,
    });
  }

  // ── Physics - torque & angle ──────────────────────────────
  // Gravity: destabilising torque proportional to sin(angle)
  const gravTorque = Math.sin(s.angle) * GRAVITY_TORQUE;

  // Player input: digital + analog
  const leftInput  = s.leftPressed  ? 1.0 : Math.max(0, s.leftAnalog);
  const rightInput = s.rightPressed ? 1.0 : Math.max(0, s.rightAnalog);
  const netInput   = leftInput - rightInput;    // positive = tilt left
  const ctrlTorque = -netInput * CTRL_TORQUE;   // counter the gravity

  // Combine
  const netTorque = gravTorque + ctrlTorque;
  s.angularVelocity += netTorque * dtS;

  // Damping - extra during grace
  const extraDamp = s.graceTimer > 0
    ? GRACE_EXTRA_DAMPING * (s.graceTimer / GRACE_DURATION_START)
    : 0;
  s.angularVelocity *= Math.pow(1 - (ANGULAR_DAMPING + extraDamp) * dtS, 1);

  s.angle += s.angularVelocity * dtS;

  // ── Fall check ────────────────────────────────────────────
  if (Math.abs(s.angle) >= FALL_ANGLE) {
    s.angle    = Math.sign(s.angle) * FALL_ANGLE;
    s.gameOver = true;
    s.running  = false;
    if (s.score > s.highScore) s.highScore = s.score;
    return s;
  }

  // ── Acrobat geometry ─────────────────────────────────────
  const half = s.acrobatLength / 2;
  s.acrobatTopX = s.pivotX + Math.sin(s.angle) * half;
  s.acrobatTopY = s.pivotY - Math.cos(s.angle) * half;
  const acrobatBotX = s.pivotX - Math.sin(s.angle) * half;
  const acrobatBotY = s.pivotY + Math.cos(s.angle) * half;

  // ── Spawn objects ─────────────────────────────────────────
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    s.spawnTimer = s.spawnInterval + rnd(-180, 180);
    s.waveCount++;
    // At higher levels, fire 2 objects simultaneously occasionally
    const count = s.level >= 4 && Math.random() < 0.3 ? 2
                : s.level >= 7 && Math.random() < 0.5 ? 3 : 1;
    for (let i = 0; i < count; i++) s.objects.push(spawnObject(s));
  }

  // ── Update falling objects ────────────────────────────────
  for (const obj of s.objects) {
    if (obj.hit) {
      obj.hitTimer -= dt;
      continue;
    }
    // Wind push (objects slightly randomised per-frame for realism)
    obj.vx += s.wind.strength * WIND_BASE_PUSH * dtS * rnd(0.8, 1.2);
    obj.vx *= 1 - 0.4 * dtS; // horizontal drag

    obj.x        += obj.vx * dtS;
    obj.y        += obj.vy * dtS;
    obj.rotation += obj.rotSpeed * dtS;

    // Bounce off walls softly
    if (obj.x < obj.size)              { obj.x = obj.size;            obj.vx =  Math.abs(obj.vx) * 0.4; }
    if (obj.x > s.width - obj.size)   { obj.x = s.width - obj.size;  obj.vx = -Math.abs(obj.vx) * 0.4; }

    // Warning flag when approaching rope level
    if (!obj.warning && obj.y > s.acrobatTopY - 80) obj.warning = true;

    // Smoke trail for heavy weights
    if (obj.type === "weight" && Math.random() < 0.2) {
      emitParticles(s.particles, obj.x, obj.y - obj.size * 0.5, "#888", 1, "smoke", 0.2);
    }
    // Spark trail for bombs
    if (obj.type === "bomb" && Math.random() < 0.35) {
      emitParticles(s.particles, obj.x + rnd(-4, 4), obj.y - obj.size, "#FFD700", 1, "spark", 0.5);
    }
  }

  // ── Collision detection ───────────────────────────────────
  for (const obj of s.objects) {
    if (obj.hit) continue;

    const dist = segmentPointDist(
      obj.x, obj.y,
      s.acrobatTopX, s.acrobatTopY,
      acrobatBotX,   acrobatBotY
    );

    if (dist < obj.size + 5) {
      obj.hit      = true;
      obj.hitTimer = 260;

      // Vector from pivot to impact point (clamped to segment)
      const alongDx  = s.acrobatTopX - acrobatBotX;
      const alongDy  = s.acrobatTopY - acrobatBotY;
      const alongLen = Math.hypot(alongDx, alongDy);

      const t = Math.max(0, Math.min(1,
        ((obj.x - acrobatBotX) * alongDx + (obj.y - acrobatBotY) * alongDy) / (alongLen * alongLen)
      ));
      const hitX = acrobatBotX + t * alongDx;
      const hitY = acrobatBotY + t * alongDy;

      // Lever arm distance from pivot (0..0.5 of full length)
      const arm = Math.hypot(hitX - s.pivotX, hitY - s.pivotY);
      const r   = arm / (s.acrobatLength * 0.5); // 0..1

      // Perpendicular direction → torque sign
      const perpX = -alongDy / alongLen;
      const perpY =  alongDx / alongLen;
      const side  = (obj.x - s.pivotX) * perpX + (obj.y - s.pivotY) * perpY;
      const sign  = side > 0 ? -1 : 1;

      // Torque magnitude = F * r (mass * velocity * lever)
      const rawTorque = obj.mass * (obj.vy * 0.001) * (0.3 + r * 0.7);

      // Apply shock absorber (grace period after hit)
      const absorbed = rawTorque * s.shockAbsorber;
      s.angularVelocity += sign * absorbed;

      // Immediately grant a fresh grace window after each hit
      s.graceTimer    = GRACE_DURATION_HIT;
      s.shockAbsorber = 0.6;  // partially absorb next hit too

      // Shake & flash
      const shakeForce = obj.type === "bomb" ? 14 : Math.min(10, rawTorque * 18);
      s.shakeDecay     = shakeForce;
      s.hitFlashTimer  = 180;
      s.hitFlashIsBomb = obj.type === "bomb";

      // Particles
      const pColor = obj.type === "bomb" ? "#FFD700" : obj.color;
      if (obj.type === "bomb") {
        emitParticles(s.particles, obj.x, obj.y, "#FF4500", 30, "spark", 1.3);
        emitParticles(s.particles, obj.x, obj.y, "#FFD700", 20, "spark", 1.0);
        emitParticles(s.particles, obj.x, obj.y, "#FF8800", 15, "smoke", 0.5);
      } else if (obj.type === "weight") {
        emitParticles(s.particles, obj.x, obj.y, "#888",  10, "dust",  0.6);
        emitParticles(s.particles, obj.x, obj.y, pColor,  12, "spark", 0.8);
      } else {
        emitParticles(s.particles, obj.x, obj.y, pColor, 14, "spark", 0.9);
      }
      // Rope contact sparks at hit point
      emitParticles(s.particles, hitX, hitY, "#fff", 5, "spark", 0.4);

      // Combo
      s.comboCount++;
      s.comboTimer = COMBO_TIMEOUT;
      if (s.comboCount > s.maxCombo) s.maxCombo = s.comboCount;

      // Audio signal
      s.audioEvent = obj.type === "bomb" ? "bomb"
                   : obj.type === "weight" ? "heavyhit" : "hit";
      s.audioEventIntensity = Math.min(1, rawTorque * 1.5 + 0.3);
    }
  }

  // ── Rope-pass counter ────────────────────────────────────
  for (const obj of s.objects) {
    if (!obj.hit && !obj._passedRope && obj.y > s.pivotY + 20) {
      obj._passedRope = true;
      s.objectsDodged++;
    }
  }

  // ── Remove expired objects ────────────────────────────────
  s.objects = s.objects.filter(o => {
    if (!o.hit) return o.y < s.height + 100;
    return o.hitTimer > 0;
  });

  // ── Update particles ──────────────────────────────────────
  for (const p of s.particles) {
    p.x  += p.vx * dtS;
    p.y  += p.vy * dtS;
    p.vy += (p.type === "smoke" ? -60 : 280) * dtS; // smoke rises, sparks fall
    p.vx *= 1 - 1.5 * dtS;
    p.life -= dtS;
  }
  s.particles = s.particles.filter(p => p.life > 0);
  // Cap particle count to avoid slowdowns
  if (s.particles.length > 400) s.particles.splice(0, s.particles.length - 400);

  return s;
}

// ─── Geometry helper ────────────────────────────────────────
function segmentPointDist(
  px: number, py: number,
  ax: number, ay: number,
  bx: number, by: number
): number {
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
