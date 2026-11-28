// ═══════════════════════════════════════════════════════════
// LE FUNAMBULE - Renderer
// ═══════════════════════════════════════════════════════════
import { GameState, FallingObject, Particle } from "./engine";

// ─── Pre-computed background ────────────────────────────────
interface Star { x: number; y: number; r: number; phase: number; speed: number; }
let stars: Star[] = [];
let bgReady = false;

function ensureBg(w: number, h: number) {
  if (bgReady) return;
  stars = Array.from({ length: 90 }, () => ({
    x:     Math.random() * w,
    y:     Math.random() * h * 0.75,
    r:     Math.random() * 1.6 + 0.3,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.025 + 0.008,
  }));
  bgReady = true;
}

// ─── Utility ────────────────────────────────────────────────
function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)];
}
function lighten(hex: string, amt: number) {
  const [r,g,b] = hexToRgb(hex);
  return `rgb(${Math.min(255,r+amt)},${Math.min(255,g+amt)},${Math.min(255,b+amt)})`;
}
function darken(hex: string, amt: number) {
  const [r,g,b] = hexToRgb(hex);
  return `rgb(${Math.max(0,r-amt)},${Math.max(0,g-amt)},${Math.max(0,b-amt)})`;
}

// ═══════════════════════════════════════════════════════════
// MAIN RENDER
// ═══════════════════════════════════════════════════════════
export function renderGame(ctx: CanvasRenderingContext2D, state: GameState, t: number) {
  const { width: W, height: H } = state;
  ctx.clearRect(0, 0, W, H);
  ensureBg(W, H);

  ctx.save();
  ctx.translate(state.shakeX, state.shakeY);

  drawBackground(ctx, state, t);

  // Hit flash overlay (before game elements so it punches through)
  if (state.hitFlashTimer > 0) {
    const a = (state.hitFlashTimer / 180) * 0.22;
    ctx.fillStyle = state.hitFlashIsBomb ? `rgba(255,80,0,${a})` : `rgba(255,255,200,${a})`;
    ctx.fillRect(0, 0, W, H);
  }

  drawWindGusts(ctx, state);
  drawInputHalo(ctx, state);
  drawTightrope(ctx, state, t);
  drawWarningMarkers(ctx, state);

  for (const obj of state.objects) drawFallingObject(ctx, obj, t);

  drawAcrobat(ctx, state, t);
  drawParticles(ctx, state.particles);

  ctx.restore();
}

// ─── Background ─────────────────────────────────────────────
function drawBackground(ctx: CanvasRenderingContext2D, state: GameState, t: number) {
  const { width: W, height: H } = state;

  // Sky gradient - shifts slightly with danger level
  const tilt = Math.abs(state.angle) / (Math.PI / 4);
  const r1   = Math.floor(10 + tilt * 30);
  const b1   = Math.floor(26 - tilt * 8);
  const sky  = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0,   `rgb(${r1},${r1 > 15 ? 5 : 10},${b1})`);
  sky.addColorStop(0.45,`#111133`);
  sky.addColorStop(0.75,`#1a1040`);
  sky.addColorStop(1,   `#0d0820`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars twinkle
  for (const s of stars) {
    const a = 0.4 + Math.sin(t * s.speed + s.phase) * 0.35;
    ctx.globalAlpha = Math.max(0.1, a);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Warm spotlight circle around acrobat position
  const cx = state.pivotX, cy = state.pivotY - state.acrobatLength * 0.1;
  const spot = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.65);
  spot.addColorStop(0,   `rgba(255,230,160,0.07)`);
  spot.addColorStop(0.5, `rgba(255,180,80,0.03)`);
  spot.addColorStop(1,   `rgba(0,0,0,0)`);
  ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);

  // Curtains
  for (const [side, dir] of [[0, 1], [W, -1]] as [number, number][]) {
    const g = ctx.createLinearGradient(side, 0, side + dir * W * 0.17, 0);
    g.addColorStop(0,   `rgba(55,15,25,0.92)`);
    g.addColorStop(0.4, `rgba(70,20,32,0.65)`);
    g.addColorStop(1,   `rgba(0,0,0,0)`);
    ctx.fillStyle = g;
    ctx.fillRect(side + (dir < 0 ? dir * W * 0.17 : 0), 0, W * 0.17, H);
    // Curtain fringe
    const fringeX = side + (dir > 0 ? W * 0.17 : -W * 0.17);
    ctx.strokeStyle = "rgba(180,100,40,0.3)";
    ctx.lineWidth = 1.5;
    for (let fy = 0; fy < H; fy += 18) {
      ctx.beginPath();
      ctx.moveTo(fringeX, fy);
      ctx.lineTo(fringeX + dir * 6, fy + 9);
      ctx.lineTo(fringeX, fy + 18);
      ctx.stroke();
    }
  }

  // Grand valance (decorative arch at top)
  ctx.fillStyle = "rgba(55,15,25,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let x = 0; x <= W; x += W / 8) {
    const wave = 28 + Math.sin((x / W) * Math.PI * 8 + t * 0.0005) * 6;
    ctx.lineTo(x, wave);
  }
  ctx.lineTo(W, 0); ctx.closePath(); ctx.fill();

  // Gold trim on valance
  ctx.strokeStyle = "rgba(200,150,50,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += W / 8) {
    const wave = 28 + Math.sin((x / W) * Math.PI * 8 + t * 0.0005) * 6;
    x === 0 ? ctx.moveTo(x, wave) : ctx.lineTo(x, wave);
  }
  ctx.stroke();
}

// ─── Tightrope ──────────────────────────────────────────────
function drawTightrope(ctx: CanvasRenderingContext2D, state: GameState, t: number) {
  const { pivotX, pivotY, width: W, acrobatLength } = state;

  // Rope sag: a very gentle catenary using quadratic curve
  const sagY = pivotY + 3 * Math.abs(Math.sin(t * 0.0003));

  // Shadow
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, sagY + 3); ctx.lineTo(W, sagY + 3); ctx.stroke();

  // Rope glow
  ctx.strokeStyle = "rgba(255,210,130,0.18)";
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(0, sagY); ctx.lineTo(W, sagY); ctx.stroke();

  // Main rope
  ctx.strokeStyle = "#c8a060"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, sagY); ctx.lineTo(W, sagY); ctx.stroke();

  // Highlight
  ctx.strokeStyle = "rgba(255,240,190,0.55)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, sagY - 1); ctx.lineTo(W, sagY - 1); ctx.stroke();

  // Pivot marker - the pivot point itself glows when stressed
  const stress = Math.min(1, Math.abs(state.angularVelocity) * 0.35);
  const pivotGlow = ctx.createRadialGradient(pivotX, pivotY, 0, pivotX, pivotY, 18);
  pivotGlow.addColorStop(0, `rgba(255,${Math.floor(220 - stress * 120)},100,${0.35 + stress * 0.4})`);
  pivotGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = pivotGlow;
  ctx.beginPath(); ctx.arc(pivotX, pivotY, 18, 0, Math.PI * 2); ctx.fill();

  // Posts
  const postH = 70;
  for (const px of [W * 0.075, W * 0.925]) {
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(px - 7, sagY - 4, 14, postH + 4);
    const pg = ctx.createLinearGradient(px - 6, 0, px + 6, 0);
    pg.addColorStop(0, "#4a2e0a"); pg.addColorStop(0.3, "#c8905a");
    pg.addColorStop(0.5, "#f0d080"); pg.addColorStop(0.7, "#c8905a");
    pg.addColorStop(1, "#4a2e0a");
    ctx.fillStyle = pg; ctx.fillRect(px - 6, sagY - 3, 12, postH);
    // Ornament ball
    const bg = ctx.createRadialGradient(px - 3, sagY - 10, 0, px, sagY - 3, 10);
    bg.addColorStop(0, "#fff8d0"); bg.addColorStop(1, "#a07020");
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(px, sagY - 3, 9, 0, Math.PI * 2); ctx.fill();
    // Rope tie
    ctx.strokeStyle = "#a07020"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, sagY, 4, 0, Math.PI * 2); ctx.stroke();
  }

  // Danger zone arcs on rope - show when heavily tilted
  const tilt = Math.abs(state.angle) / (Math.PI / 4);
  if (tilt > 0.4) {
    const side = state.angle > 0 ? 1 : -1;
    const dangerX = pivotX + side * acrobatLength * 0.5 * Math.min(1, tilt);
    const dg = ctx.createRadialGradient(dangerX, pivotY, 0, dangerX, pivotY, 30);
    dg.addColorStop(0, `rgba(255,50,50,${(tilt - 0.4) * 0.5})`);
    dg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.arc(dangerX, pivotY, 30, 0, Math.PI * 2); ctx.fill();
  }
}

// ─── Warning markers (falling objects approaching) ───────────
function drawWarningMarkers(ctx: CanvasRenderingContext2D, state: GameState) {
  const { pivotY } = state;
  for (const obj of state.objects) {
    if (obj.hit || !obj.warning) continue;
    const closeness = Math.max(0, 1 - (obj.y - (-60)) / (pivotY + 60));
    if (closeness < 0.1) continue;
    const alpha = closeness * 0.7;
    // Triangle warning below HUD for each dangerous incoming object
    const warnY = 90 + (obj.type === "bomb" ? 0 : 0);
    ctx.fillStyle = obj.type === "bomb" ? `rgba(255,50,0,${alpha})` : `rgba(255,200,50,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(obj.x, warnY);
    ctx.lineTo(obj.x - 10, warnY - 16);
    ctx.lineTo(obj.x + 10, warnY - 16);
    ctx.closePath(); ctx.fill();
    // Small shadow indicator on rope
    ctx.fillStyle = `rgba(0,0,0,${alpha * 0.5})`;
    ctx.beginPath(); ctx.ellipse(obj.x, pivotY + 4, obj.size * 0.7, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// ─── Wind gusts ─────────────────────────────────────────────
function drawWindGusts(ctx: CanvasRenderingContext2D, state: GameState) {
  ctx.save(); ctx.lineCap = "round";
  for (const g of state.wind.gusts) {
    ctx.globalAlpha = g.alpha * 0.35;
    ctx.strokeStyle = "#aaddff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x + (g.vx > 0 ? -g.length : g.length), g.y + Math.sin(g.x * 0.02) * 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.restore();
}

// ─── Input halo on screen edges ────────────────────────────
function drawInputHalo(ctx: CanvasRenderingContext2D, state: GameState) {
  const { width: W, height: H, leftPressed, rightPressed } = state;
  const drawHalo = (fromX: number, toX: number) => {
    const g = ctx.createLinearGradient(fromX, 0, toX, 0);
    g.addColorStop(0,   "rgba(200,220,255,0.12)");
    g.addColorStop(0.6, "rgba(200,220,255,0.04)");
    g.addColorStop(1,   "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(fromX, toX), 0, Math.abs(toX - fromX), H);
  };
  if (leftPressed)  drawHalo(0,   140);
  if (rightPressed) drawHalo(W, W - 140);
}

// ─── Acrobat ────────────────────────────────────────────────
function drawAcrobat(ctx: CanvasRenderingContext2D, state: GameState, t: number) {
  const { pivotX, pivotY, acrobatLength, angle, angularVelocity } = state;
  const half = acrobatLength / 2;

  const topX = pivotX + Math.sin(angle) * half;
  const topY = pivotY - Math.cos(angle) * half;
  const botX = pivotX - Math.sin(angle) * half;
  const botY = pivotY + Math.cos(angle) * half;

  const tiltRatio = angle / (Math.PI / 4);          // -1..1
  const absTilt   = Math.abs(tiltRatio);
  const speed     = Math.abs(angularVelocity);
  const isScared  = absTilt > 0.55 || speed > 1.2;
  const isPanic   = absTilt > 0.8  || speed > 2.0;

  // ── Pole (draw first so body goes on top) ────────────────
  const poleAnchorX = topX + Math.sin(angle) * acrobatLength * 0.22;
  const poleAnchorY = topY + Math.cos(angle) * acrobatLength * 0.22 * 0.3 + acrobatLength * 0.25;

  const poleHalf  = Math.min(70, 42 + speed * 4);
  const poleTilt  = -angle * 0.35 - angularVelocity * 0.14;
  const poleDx    = Math.cos(poleTilt) * poleHalf;
  const poleDy    = Math.sin(poleTilt) * poleHalf;
  const poleDip   = 8 + speed * 6;

  // Pole shadow
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(poleAnchorX - poleDx + 3, poleAnchorY - poleDy + poleDip + 3);
  ctx.quadraticCurveTo(poleAnchorX + 3, poleAnchorY + 3 - poleDip, poleAnchorX + poleDx + 3, poleAnchorY + poleDy + poleDip + 3);
  ctx.stroke();

  // Pole wood
  const poleGrad = ctx.createLinearGradient(poleAnchorX - poleDx, 0, poleAnchorX + poleDx, 0);
  poleGrad.addColorStop(0, "#7a5030"); poleGrad.addColorStop(0.5, "#c89060"); poleGrad.addColorStop(1, "#7a5030");
  ctx.strokeStyle = poleGrad; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(poleAnchorX - poleDx, poleAnchorY - poleDy + poleDip);
  ctx.quadraticCurveTo(poleAnchorX, poleAnchorY - poleDip, poleAnchorX + poleDx, poleAnchorY + poleDy + poleDip);
  ctx.stroke();

  // Pole end weights
  for (const m of [-1, 1]) {
    const wx = poleAnchorX + m * poleDx;
    const wy = poleAnchorY + m * poleDy + poleDip;
    const wg = ctx.createRadialGradient(wx - 2, wy - 2, 0, wx, wy, 7);
    wg.addColorStop(0, "#ffe870"); wg.addColorStop(1, "#a07818");
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.arc(wx, wy, 5 + Math.min(3, speed), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#604010"; ctx.lineWidth = 1.5; ctx.stroke();
  }

  // ── Body ─────────────────────────────────────────────────
  // Shadow
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 12; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(botX + 5, botY + 5); ctx.lineTo(topX + 5, topY + 5); ctx.stroke();

  // Glow when graced / at start
  if (state.graceTimer > 0) {
    const ga = Math.min(0.5, state.graceTimer / GRACE_DURATION);
    ctx.shadowColor = `rgba(100,150,255,${ga})`;
    ctx.shadowBlur  = 20;
  }

  // Body gradient
  const bg = ctx.createLinearGradient(botX, botY, topX, topY);
  bg.addColorStop(0,   "#1e1e3a");
  bg.addColorStop(0.4, "#4a4a8a");
  bg.addColorStop(0.7, "#7272b0");
  bg.addColorStop(1,   "#9090d0");
  ctx.strokeStyle = bg; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(botX, botY); ctx.lineTo(topX, topY); ctx.stroke();
  ctx.shadowBlur = 0;

  // Highlight stripe
  ctx.strokeStyle = "rgba(200,210,255,0.45)"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(botX + 1.5, botY - 0.5); ctx.lineTo(topX + 1.5, topY - 0.5); ctx.stroke();

  // ── Feet on rope ─────────────────────────────────────────
  const footG = ctx.createRadialGradient(botX - 1, botY - 1, 0, botX, botY, 8);
  footG.addColorStop(0, "#8a6040"); footG.addColorStop(1, "#3a1808");
  ctx.fillStyle = footG;
  ctx.beginPath(); ctx.arc(botX, botY, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1a0800"; ctx.lineWidth = 1.5; ctx.stroke();

  // ── Head ─────────────────────────────────────────────────
  const headR = 13;
  const hg = ctx.createRadialGradient(topX - 4, topY - 5, 0, topX, topY, headR);
  hg.addColorStop(0, "#f8e0c0"); hg.addColorStop(0.7, "#e8c098"); hg.addColorStop(1, "#c09060");
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(topX, topY, headR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#b08040"; ctx.lineWidth = 1.5; ctx.stroke();

  // ── Top hat ──────────────────────────────────────────────
  ctx.save();
  ctx.translate(topX, topY);
  ctx.rotate(angle * 0.7 + angularVelocity * 0.05);
  ctx.fillStyle = "#1a0f00";
  ctx.fillRect(-9, -headR - 15, 18, 14);
  ctx.fillRect(-13, -headR - 3, 26, 3);
  // Hat band
  ctx.fillStyle = "#c8a820";
  ctx.fillRect(-9, -headR - 7, 18, 3);
  ctx.restore();

  // ── Face ─────────────────────────────────────────────────
  const faceX = topX + Math.sin(angle) * 3;
  const faceY = topY - Math.cos(angle) * 3;

  // Eyes
  const eyeR = isScared ? 3.8 : 2.8;
  const eyeOffset = isScared ? 1 : 0;
  for (const ex of [-4, 4]) {
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(faceX + ex, faceY - 2, eyeR + eyeOffset, 0, Math.PI * 2); ctx.fill();
    // Pupil tracks the lean direction
    const pupilDx = Math.sign(tiltRatio) * (isScared ? 1.5 : 0.8);
    ctx.fillStyle = "#0a0a18";
    ctx.beginPath(); ctx.arc(faceX + ex + pupilDx, faceY - 2, eyeR * 0.6, 0, Math.PI * 2); ctx.fill();
    // Eye shine
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath(); ctx.arc(faceX + ex + pupilDx - 1, faceY - 3, 1, 0, Math.PI * 2); ctx.fill();
  }

  // Eyebrows - arch up when scared
  ctx.strokeStyle = "#6a4020"; ctx.lineWidth = isPanic ? 2 : 1.5;
  for (const m of [-1, 1]) {
    ctx.beginPath();
    const bx = faceX + m * 4;
    const archUp = isScared ? (m > 0 ? -2 : 2) : 0;
    ctx.moveTo(bx - 3, faceY - 8 + archUp * 0.5);
    ctx.lineTo(bx + 3, faceY - 9 - archUp);
    ctx.stroke();
  }

  // Mouth
  ctx.strokeStyle = "#b06040"; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (isPanic) {
    // Open O mouth
    ctx.arc(faceX, faceY + 4, 4, 0, Math.PI * 2);
  } else if (isScared) {
    // Wavy scared
    ctx.moveTo(faceX - 4, faceY + 5);
    ctx.bezierCurveTo(faceX - 2, faceY + 4, faceX + 2, faceY + 7, faceX + 4, faceY + 5);
  } else {
    // Neutral smile
    ctx.arc(faceX, faceY + 3, 3.5, 0.2, Math.PI - 0.2);
  }
  ctx.stroke();

  // Moustache
  ctx.fillStyle = "#6a4020";
  ctx.beginPath();
  ctx.ellipse(faceX - 2.5, faceY + 1, 4, 2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(faceX + 2.5, faceY + 1, 4, 2,  0.2, 0, Math.PI * 2);
  ctx.fill();

  // Sweat drops when panicking
  if (isPanic) {
    ctx.fillStyle = "rgba(100,180,255,0.85)";
    const sw = t * 0.003;
    for (const [sx, sy] of [[topX - 16, topY - 4], [topX + 15, topY - 2]] as [number,number][]) {
      const drip = (Math.sin(sw + sx) + 1) * 0.5 * 8;
      ctx.beginPath();
      ctx.ellipse(sx, sy + drip, 2.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// constant export for grace visual (re-used above)
const GRACE_DURATION = 2500;

// ─── Falling objects ────────────────────────────────────────
function drawFallingObject(ctx: CanvasRenderingContext2D, obj: FallingObject, t: number) {
  // Motion trail
  if (!obj.hit && obj.vy > 80) {
    const trailLen = obj.vy * 0.12;
    const [r, g, b] = hexToRgb(obj.color);
    const ta = obj.type === "bomb" ? 0.28 : 0.14;
    const tg = ctx.createLinearGradient(obj.x, obj.y, obj.x - obj.vx * 0.1, obj.y - trailLen);
    tg.addColorStop(0, `rgba(${r},${g},${b},${ta})`);
    tg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = tg;
    ctx.beginPath();
    const tw = obj.size * 0.65;
    ctx.ellipse(obj.x, obj.y - trailLen / 2, tw, trailLen / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(obj.x, obj.y);

  // Hit shrink/fade
  if (obj.hit) {
    const f = Math.max(0, obj.hitTimer / 260);
    ctx.globalAlpha = f;
    ctx.scale(1 + (1 - f) * 0.6, 1 + (1 - f) * 0.6);
  }

  ctx.rotate(obj.rotation);
  ctx.shadowColor = obj.color;
  ctx.shadowBlur  = obj.type === "bomb" ? 18 : 10;

  switch (obj.type) {
    case "circle": drawCircleObj(ctx, obj); break;
    case "square": drawSquareObj(ctx, obj); break;
    case "weight": drawWeightObj(ctx, obj); break;
    case "bomb":   drawBombObj(ctx, obj, t); break;
    case "star":   drawStarObj(ctx, obj, t); break;
  }

  ctx.restore();
}

function drawCircleObj(ctx: CanvasRenderingContext2D, obj: FallingObject) {
  const r = obj.size;
  const g = ctx.createRadialGradient(-r*0.3, -r*0.35, 0, 0, 0, r);
  g.addColorStop(0, lighten(obj.color, 55));
  g.addColorStop(0.6, obj.color);
  g.addColorStop(1, darken(obj.color, 50));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  // Inner ring
  ctx.strokeStyle = darken(obj.color, 30); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = darken(obj.color, 60); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
}

function drawSquareObj(ctx: CanvasRenderingContext2D, obj: FallingObject) {
  const s = obj.size;
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, lighten(obj.color, 40)); g.addColorStop(0.5, obj.color); g.addColorStop(1, darken(obj.color, 40));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(-s, -s, s * 2, s * 2, 5); ctx.fill();
  ctx.strokeStyle = darken(obj.color, 60); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-s, -s, s * 2, s * 2, 5); ctx.stroke();
  // Cross detail
  ctx.strokeStyle = `rgba(255,255,255,0.2)`; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-s + 4, 0); ctx.lineTo(s - 4, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -s + 4); ctx.lineTo(0, s - 4); ctx.stroke();
}

function drawWeightObj(ctx: CanvasRenderingContext2D, obj: FallingObject) {
  const s = obj.size;
  // Bar
  const bg = ctx.createLinearGradient(0, -s * 0.4, 0, s * 0.4);
  bg.addColorStop(0, "#666"); bg.addColorStop(0.5, "#999"); bg.addColorStop(1, "#444");
  ctx.fillStyle = bg; ctx.fillRect(-s * 1.25, -s * 0.4, s * 2.5, s * 0.8);
  ctx.strokeStyle = "#222"; ctx.lineWidth = 1.5; ctx.strokeRect(-s * 1.25, -s * 0.4, s * 2.5, s * 0.8);
  // Plates
  for (const ex of [-1, 1]) {
    const pg = ctx.createLinearGradient(ex * s * 0.8, 0, ex * s * 1.7, 0);
    pg.addColorStop(0, "#555"); pg.addColorStop(0.5, "#888"); pg.addColorStop(1, "#333");
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.roundRect(ex * s * 0.8 + (ex < 0 ? -s * 0.9 : 0), -s * 0.85, s * 0.9, s * 1.7, 5);
    ctx.fill();
    ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5; ctx.stroke();
    // Weight label line
    ctx.strokeStyle = "rgba(255,255,255,0.15)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(ex * s * 1.25, 0, s * 0.35, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawBombObj(ctx: CanvasRenderingContext2D, obj: FallingObject, t: number) {
  const r = obj.size;
  const tick = (t * 0.006 + obj.id) % 1;

  // Body
  const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 0, 0, 0, r);
  g.addColorStop(0, "#5a5a5a"); g.addColorStop(0.7, "#222"); g.addColorStop(1, "#111");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.stroke();

  // Stripe band
  ctx.strokeStyle = "rgba(255,80,0,0.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.75, -Math.PI / 3, Math.PI / 3); ctx.stroke();

  // Fuse
  const fa = -Math.PI / 3.5;
  const fx0 = Math.cos(fa) * r, fy0 = Math.sin(fa) * r;
  ctx.strokeStyle = "#8B5010"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(fx0, fy0);
  ctx.quadraticCurveTo(fx0 + 7, fy0 - r * 0.6, fx0 + 3, fy0 - r * 1.15);
  ctx.stroke();

  // Spark - rapid flicker
  const sFlicker = 0.6 + Math.sin(t * 0.04 + obj.id * 5) * 0.4;
  const sPulse   = Math.abs(Math.sin(t * 0.025 + obj.id * 3));
  ctx.fillStyle   = `rgba(255,${Math.floor(160 + sPulse * 80)},30,${sFlicker})`;
  ctx.shadowColor = "#FF4500"; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(fx0 + 3 + Math.sin(t * 0.05) * 2, fy0 - r * 1.15 - 2, 4 + sPulse * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Danger symbol
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = `${r * 0.85}px sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("☠", 0, 2);

  // Ticking ring pulse
  ctx.strokeStyle = `rgba(255,60,0,${tick < 0.5 ? tick * 2 : (1 - tick) * 2})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r + tick * 10, 0, Math.PI * 2); ctx.stroke();
}

function drawStarObj(ctx: CanvasRenderingContext2D, obj: FallingObject, t: number) {
  const r = obj.size;
  const spikes = 5;
  const spin = t * 0.002;

  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, lighten(obj.color, 60));
  g.addColorStop(0.5, obj.color);
  g.addColorStop(1, darken(obj.color, 30));

  ctx.fillStyle = g;
  ctx.shadowColor = obj.color; ctx.shadowBlur = 15;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 + spin;
    const rad = i % 2 === 0 ? r : r * 0.42;
    i === 0 ? ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
            : ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = darken(obj.color, 40); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.shadowBlur = 0;
}

// ─── Particles ──────────────────────────────────────────────
function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  ctx.save();
  for (const p of particles) {
    if (p.life <= 0) continue;
    const a = Math.max(0, p.life / p.maxLife);
    const [r, g, b] = hexToRgb(p.color);

    if (p.type === "smoke") {
      ctx.globalAlpha = a * 0.45;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + (1 - a) * 2), 0, Math.PI * 2); ctx.fill();
    } else if (p.type === "dust") {
      ctx.globalAlpha = a * 0.7;
      ctx.fillStyle = `rgba(${r},${g},${b},1)`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2); ctx.fill();
    } else {
      // spark / star - bright with shadow glow
      ctx.globalAlpha = a;
      ctx.shadowColor = p.color; ctx.shadowBlur = 6;
      ctx.fillStyle   = `rgba(${r},${g},${b},1)`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * Math.sqrt(a), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════
// HUD
// ═══════════════════════════════════════════════════════════
export function renderHUD(ctx: CanvasRenderingContext2D, state: GameState, W: number) {
  const H_HUD = 48;

  // HUD backdrop - frosted glass look
  ctx.fillStyle = "rgba(5,2,15,0.68)";
  ctx.fillRect(0, 0, W, H_HUD);
  ctx.strokeStyle = "rgba(200,160,60,0.2)";
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, H_HUD); ctx.lineTo(W, H_HUD); ctx.stroke();

  const pad = 14;

  // ── Timer ─────────────────────────────────────────────────
  const secs = (state.survivedTime / 1000).toFixed(1);
  ctx.fillStyle = "#ffffff"; ctx.textAlign = "left";
  ctx.font = `bold 19px 'Courier New', monospace`;
  ctx.fillText(`⏱ ${secs}s`, pad, 31);

  // ── Level + bar ───────────────────────────────────────────
  ctx.fillStyle = "#FFD93D"; ctx.textAlign = "center";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText(`NIVEAU ${state.level}`, W / 2, 18);

  // Level progress bar
  const levelProg = (state.survivedTime % 18000) / 18000;
  const barW = Math.min(160, W * 0.28);
  const barX = (W - barW) / 2;
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath(); ctx.roundRect(barX, 23, barW, 5, 3); ctx.fill();
  const fg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  fg.addColorStop(0, "#FFD93D"); fg.addColorStop(1, "#FF8C42");
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.roundRect(barX, 23, barW * levelProg, 5, 3); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.font = "10px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`+${Math.ceil(18 - (state.survivedTime % 18000) / 1000)}s`, W / 2, 42);

  // ── Score ─────────────────────────────────────────────────
  ctx.fillStyle = "#4ECDC4"; ctx.textAlign = "right";
  ctx.font = "bold 16px 'Courier New', monospace";
  ctx.fillText(`${state.score}`, W - pad, 30);
  ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.font = "10px sans-serif";
  ctx.fillText("SCORE", W - pad, 43);

  // ── Combo ─────────────────────────────────────────────────
  if (state.comboCount > 1) {
    const ca = Math.min(1, state.comboTimer / 600);
    ctx.globalAlpha = ca;
    ctx.fillStyle = "#FF8C42"; ctx.font = `bold ${16 + Math.min(10, state.comboCount)}px sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(`× ${state.comboCount} COMBO`, W - pad, 62);
    ctx.globalAlpha = 1;
  }

  // ── Wind indicator ────────────────────────────────────────
  drawWindHUD(ctx, state, W);

  // ── Tilt bar ─────────────────────────────────────────────
  drawTiltBar(ctx, state, W);

  // ── Level-up flash ────────────────────────────────────────
  if (state.levelUpTimer > 0 && state.level > 1) {
    const a = Math.min(1, state.levelUpTimer / 600);
    const y = 90 + (1 - state.levelUpTimer / 2500) * 20;
    ctx.globalAlpha = a;
    ctx.fillStyle = "#FFD93D";
    ctx.shadowColor = "#FFD93D"; ctx.shadowBlur = 20;
    ctx.font = `bold ${20 + a * 8}px 'Georgia', serif`;
    ctx.textAlign = "center";
    ctx.fillText(`⬆ NIVEAU ${state.level} ! ⬆`, W / 2, y);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }

  // ── Grace indicator ───────────────────────────────────────
  if (state.graceTimer > 200) {
    const ga = Math.min(1, state.graceTimer / 800);
    ctx.globalAlpha = ga * 0.7;
    ctx.fillStyle = "#8888ff";
    ctx.font = "11px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("~ stabilisation ~", W / 2, H_HUD + 16);
    ctx.globalAlpha = 1;
  }
}

function drawWindHUD(ctx: CanvasRenderingContext2D, state: GameState, W: number) {
  const { wind } = state;
  const strength = Math.abs(wind.strength);
  if (strength < 0.04) return;

  const dir = Math.sign(wind.strength);
  const label = strength < 0.3 ? "brise" : strength < 0.65 ? "vent" : "rafale!";
  const color = strength < 0.3 ? "rgba(160,200,255,0.8)"
              : strength < 0.65 ? "rgba(255,200,80,0.9)"
              : "rgba(255,80,50,1.0)";
  const arrowLen = 18 + strength * 40;
  const cx = W / 2, cy = 70;

  ctx.strokeStyle = color; ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 3]); ctx.lineDashOffset = -(Date.now() * 0.04) % 9;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + dir * arrowLen, cy); ctx.stroke();
  ctx.setLineDash([]);

  // Arrowhead
  ctx.fillStyle = color;
  const tip = cx + dir * arrowLen;
  ctx.beginPath(); ctx.moveTo(tip, cy); ctx.lineTo(tip - dir * 10, cy - 7); ctx.lineTo(tip - dir * 10, cy + 7); ctx.closePath(); ctx.fill();

  ctx.fillStyle = color; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`💨 ${label}`, cx, cy - 12);
}

function drawTiltBar(ctx: CanvasRenderingContext2D, state: GameState, W: number) {
  const barW = Math.min(220, W * 0.42);
  const barH = 7;
  const barX = (W - barW) / 2;
  const barY = 78;

  // Track
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, barH / 2); ctx.fill();

  // Fill - gradient based on tilt
  const tilt = state.angle / (Math.PI / 4); // -1..1
  const absT = Math.abs(tilt);
  const barFill = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barFill.addColorStop(0, `rgba(255,60,60,${absT > 0.7 ? 0.9 : 0.4})`);
  barFill.addColorStop(0.5, `rgba(80,220,80,${1 - absT * 0.5})`);
  barFill.addColorStop(1, `rgba(255,60,60,${absT > 0.7 ? 0.9 : 0.4})`);
  ctx.fillStyle = barFill;
  ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, barH / 2); ctx.fill();

  // Needle
  const cx = W / 2 + tilt * (barW / 2);
  const needleR = 7;
  const needleC = absT < 0.5 ? "#6eff6e" : absT < 0.8 ? "#ffee44" : "#ff4444";
  // Outer ring pulse on danger
  if (absT > 0.6) {
    const pulse = 0.5 + Math.sin(Date.now() * 0.008) * 0.5;
    ctx.strokeStyle = `rgba(255,60,60,${pulse * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, barY + barH / 2, needleR + 3, 0, Math.PI * 2); ctx.stroke();
  }
  const ng = ctx.createRadialGradient(cx - 2, barY - 1, 0, cx, barY + barH / 2, needleR);
  ng.addColorStop(0, "#ffffff"); ng.addColorStop(1, needleC);
  ctx.fillStyle = ng;
  ctx.beginPath(); ctx.arc(cx, barY + barH / 2, needleR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 1.5; ctx.stroke();

  // Center tick
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(W / 2 - 1, barY - 2, 2, barH + 4);
}

// ═══════════════════════════════════════════════════════════
// START SCREEN
// ═══════════════════════════════════════════════════════════
export function renderStartScreen(
  ctx: CanvasRenderingContext2D,
  W: number, H: number, t: number
) {
  ensureBg(W, H);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#070712"); sky.addColorStop(0.5, "#0e0e28"); sky.addColorStop(1, "#120818");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  // Stars
  for (const s of stars) {
    const a = 0.4 + Math.sin(t * s.speed + s.phase) * 0.35;
    ctx.globalAlpha = Math.max(0.1, a);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Curtains
  for (const [side, dir] of [[0, 1], [W, -1]] as [number, number][]) {
    const g = ctx.createLinearGradient(side, 0, side + dir * W * 0.22, 0);
    g.addColorStop(0, "rgba(55,15,25,0.96)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(side + (dir < 0 ? dir * W * 0.22 : 0), 0, W * 0.22, H);
  }

  // Animated preview acrobat
  const preX = W / 2;
  const preY = H * 0.50;
  const preLen = Math.min(H * 0.28, 180);
  const waveA  = Math.sin(t * 0.0008) * 0.12;

  // Rope
  ctx.strokeStyle = "#c8a060"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(W * 0.1, preY); ctx.lineTo(W * 0.9, preY); ctx.stroke();

  // Preview acrobat (simplified)
  const pTopX = preX + Math.sin(waveA) * preLen * 0.5;
  const pTopY = preY - Math.cos(waveA) * preLen * 0.5;
  const pBotX = preX - Math.sin(waveA) * preLen * 0.5;
  const pBotY = preY + Math.cos(waveA) * preLen * 0.5;

  ctx.strokeStyle = "rgba(140,140,220,0.8)"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(pBotX, pBotY); ctx.lineTo(pTopX, pTopY); ctx.stroke();
  ctx.fillStyle = "#f0d0a0";
  ctx.beginPath(); ctx.arc(pTopX, pTopY, 10, 0, Math.PI * 2); ctx.fill();

  // Title
  const titleY = H * 0.20;
  ctx.shadowColor = "rgba(255,200,60,0.8)"; ctx.shadowBlur = 35;
  ctx.fillStyle = "#FFD93D";
  ctx.font = `bold ${Math.max(32, Math.floor(H * 0.075))}px 'Georgia', serif`;
  ctx.textAlign = "center";
  ctx.fillText("Le Funambule", W / 2, titleY);
  ctx.shadowBlur = 0;

  ctx.fillStyle = "rgba(255,220,140,0.65)";
  ctx.font = `${Math.max(14, Math.floor(H * 0.022))}px 'Georgia', serif`;
  ctx.fillText("L'Art de l'Équilibre", W / 2, titleY + H * 0.048);

  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.font = `${Math.max(11, Math.floor(H * 0.015))}px sans-serif`;
  ctx.fillText("par Hylst avec l'aide d'une IA", W / 2, titleY + H * 0.085);

  // Instructions panel
  const instY  = H * 0.70;
  ctx.fillStyle = "rgba(10,5,25,0.7)";
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, instY - 20, 380, 160, 14); ctx.fill();
  ctx.strokeStyle = "rgba(200,150,50,0.3)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, instY - 20, 380, 160, 14); ctx.stroke();

  const lines: [string, string][] = [
    ["⬅ ➡", "Flèches / Clic gauche-droite pour l'équilibre"],
    ["💨", "Le vent dévie les objets - restez vigilant"],
    ["☠",  "Les bombes disloquent violemment l'équilibre"],
    ["P",  "Pause  •  M = muet"],
  ];
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = `${Math.max(12, Math.floor(H * 0.018))}px sans-serif`;
  lines.forEach(([icon, text], i) => {
    ctx.textAlign = "left"; ctx.fillStyle = "#FFD93D";
    ctx.fillText(icon, W / 2 - 170, instY + i * 32);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(text, W / 2 - 130, instY + i * 32);
  });

  // Start prompt
  const pulse = 0.65 + Math.sin(t * 0.0045) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#FFD93D";
  ctx.shadowColor = "#FFD93D"; ctx.shadowBlur = 18;
  ctx.font = `bold ${Math.max(16, Math.floor(H * 0.027))}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("── Appuyez sur ESPACE ou touchez l'écran ──", W / 2, H * 0.94);
  ctx.shadowBlur = 0; ctx.globalAlpha = 1;
}

// ═══════════════════════════════════════════════════════════
// GAME OVER OVERLAY
// ═══════════════════════════════════════════════════════════
export function renderGameOverOverlay(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  state: GameState
) {
  const { survivedTime, score, highScore, level, objectsDodged, maxCombo } = state;

  // Vignette
  ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(0, 0, W, H);

  // Panel
  const pW = Math.min(460, W * 0.9);
  const pH = 350;
  const pX = (W - pW) / 2;
  const pY = (H - pH) / 2;

  const pg = ctx.createLinearGradient(pX, pY, pX, pY + pH);
  pg.addColorStop(0, "rgba(28,8,42,0.97)"); pg.addColorStop(1, "rgba(12,4,22,0.97)");
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.roundRect(pX, pY, pW, pH, 18); ctx.fill();

  // Border glow
  ctx.strokeStyle = "rgba(255,200,80,0.55)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(pX, pY, pW, pH, 18); ctx.stroke();
  ctx.strokeStyle = "rgba(255,120,30,0.15)"; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.roundRect(pX + 5, pY + 5, pW - 10, pH - 10, 14); ctx.stroke();

  // Title
  ctx.fillStyle = "#FF6B6B";
  ctx.shadowColor = "rgba(255,80,80,0.6)"; ctx.shadowBlur = 25;
  ctx.font = `bold ${Math.floor(H * 0.05)}px 'Georgia', serif`;
  ctx.textAlign = "center";
  ctx.fillText("Chute !", W / 2, pY + 58);
  ctx.shadowBlur = 0;

  // Divider
  ctx.strokeStyle = "rgba(255,200,80,0.25)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pX + 30, pY + 72); ctx.lineTo(pX + pW - 30, pY + 72); ctx.stroke();

  // Stats - two columns
  const sY = pY + 95;
  const left  = pX + pW * 0.15;
  const right = pX + pW * 0.6;
  const rowH  = 30;

  const statsL: [string, string][] = [
    ["⏱", `${(survivedTime / 1000).toFixed(1)} s`],
    ["🏆", `${score} pts`],
    ["📈", `Niveau ${level}`],
  ];
  const statsR: [string, string][] = [
    ["🎯", `${objectsDodged} esquivés`],
    ["🔥", `Combo × ${maxCombo}`],
    ["💎", `Record: ${highScore}`],
  ];

  ctx.font = "15px 'Courier New', monospace";
  statsL.forEach(([icon, val], i) => {
    ctx.fillStyle = "#FFD93D"; ctx.textAlign = "left";
    ctx.fillText(icon, left, sY + i * rowH);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(val, left + 28, sY + i * rowH);
  });
  statsR.forEach(([icon, val], i) => {
    ctx.fillStyle = "#FFD93D"; ctx.textAlign = "left";
    ctx.fillText(icon, right, sY + i * rowH);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(val, right + 28, sY + i * rowH);
  });

  // Divider
  ctx.strokeStyle = "rgba(255,200,80,0.15)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pX + 30, sY + 3 * rowH + 8); ctx.lineTo(pX + pW - 30, sY + 3 * rowH + 8); ctx.stroke();

  // Rating
  const { text: ratingText, color: ratingColor } = getRating(survivedTime, maxCombo);
  ctx.fillStyle = ratingColor;
  ctx.font = "bold 16px 'Georgia', serif"; ctx.textAlign = "center";
  ctx.fillText(ratingText, W / 2, sY + 3 * rowH + 32);

  // Restart
  const pulse = 0.65 + Math.sin(Date.now() * 0.004) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#FFD93D"; ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("ESPACE · Toucher pour rejouer", W / 2, pY + pH - 28);
  ctx.globalAlpha = 1;
}

function getRating(ms: number, maxCombo: number): { text: string; color: string } {
  const s = ms / 1000;
  if (s < 8)  return { text: "🎪 Débutant du Cirque",      color: "#999" };
  if (s < 20) return { text: "🤹 Apprenti Funambule",       color: "#4ECDC4" };
  if (s < 40) return { text: "🎭 Équilibriste Confirmé",    color: "#FFD93D" };
  if (s < 70) return { text: "⭐ Maître du Fil",             color: "#FF8C42" };
  if (maxCombo >= 12) return { text: "👑 Légende du Cirque!", color: "#FF6B6B" };
  return { text: "🌟 Virtuose de l'Équilibre", color: "#E056A0" };
}

// ═══════════════════════════════════════════════════════════
// ONBOARDING HINT
// ═══════════════════════════════════════════════════════════
export function renderOnboarding(
  ctx: CanvasRenderingContext2D,
  W: number,
  _H: number,
  state: GameState
) {
  if (!state.onboardActive || state.onboardStep === "done") return;

  // Map step to message
  let icon = "", title = "", text = "";
  switch (state.onboardStep) {
    case "welcome":
      icon = "🎪";
      title = "Bienvenue !";
      text = "Gardez l'équilibre sur le fil";
      break;
    case "controls":
      icon = "🎮";
      title = "Contrôles";
      text = "Flèches ← → ou touchez l'écran à gauche/droite";
      break;
    case "wind":
      icon = "💨";
      title = "Attention au vent !";
      text = "Le vent dévie les objets qui tombent";
      break;
    case "objects":
      icon = "⚠️";
      title = "Objets";
      text = "Cercles, carrés, poids et bombes tombent du ciel";
      break;
    case "tilt":
      icon = "⚖️";
      title = "Équilibre";
      text = "Ne dépassez pas 45° d'inclinaison !";
      break;
  }

  if (!title) return;

  // Pulsing alpha
  const pulse = 0.7 + Math.sin(performance.now() * 0.003) * 0.3;
  ctx.globalAlpha = pulse;

  // Background card at top-center
  const cardW = Math.min(380, W * 0.85);
  const cardH = 90;
  const cardX = (W - cardW) / 2;
  const cardY = 110;

  // Card background
  ctx.fillStyle = "rgba(10, 5, 25, 0.92)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 12);
  ctx.fill();

  // Glowing border
  ctx.strokeStyle = "rgba(255, 220, 100, 0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 12);
  ctx.stroke();

  // Icon
  ctx.font = "36px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(icon, cardX + 18, cardY + cardH / 2);

  // Title
  ctx.font = "bold 18px sans-serif";
  ctx.fillStyle = "#FFD93D";
  ctx.fillText(title, cardX + 68, cardY + 30);

  // Text
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fillText(text, cardX + 68, cardY + 58);

  ctx.globalAlpha = 1;
  ctx.textBaseline = "alphabetic";
}
