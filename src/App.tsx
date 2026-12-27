import { useRef, useEffect, useCallback, useState } from "react";
import { createGameState, updateGameState, resetIdCounter, GameState } from "./game/engine";
import { renderGame, renderHUD, renderStartScreen, renderGameOverOverlay, renderOnboarding } from "./game/renderer";
import {
  startMusic, stopMusic,
  playHitSound, playHeavyHitSound, playBombSound,
  playGameOverSound, playLevelUpSound, playStartSound,
  playCreakSound, toggleMute,
} from "./game/audio";

// ─── Creak throttle ─────────────────────────────────────────
let lastCreakTime = 0;

export default function App() {
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const stateRef       = useRef<GameState | null>(null);
  const rafRef         = useRef<number>(0);
  const lastTRef       = useRef<number>(0);
  const prevLevelRef   = useRef<number>(1);
  const prevAudioRef   = useRef<string>("none");

  const [muted,    setMuted]    = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [phase,    setPhase]    = useState<"start" | "playing" | "gameover">("start");

  // ── Resize ──────────────────────────────────────────────────
  useEffect(() => {
    const resize = () => {
      const c = canvasRef.current; if (!c) return;
      const p = c.parentElement; if (!p) return;
      const r = p.getBoundingClientRect();
      c.width  = r.width;
      c.height = r.height;
      const gs = stateRef.current;
      if (gs) {
        gs.width         = c.width;
        gs.height        = c.height;
        gs.pivotX        = c.width / 2;
        gs.pivotY        = c.height * 0.72;
        gs.acrobatLength = Math.min(c.height * 0.30, 210);
      }
    };
    window.addEventListener("resize", resize);
    resize();
    return () => window.removeEventListener("resize", resize);
  }, []);

  // ── Game loop ───────────────────────────────────────────────
  const loop = useCallback((t: number) => {
    const c = canvasRef.current; if (!c) { rafRef.current = requestAnimationFrame(loop); return; }
    const ctx2 = c.getContext("2d"); if (!ctx2) { rafRef.current = requestAnimationFrame(loop); return; }
    const s = stateRef.current; if (!s) { rafRef.current = requestAnimationFrame(loop); return; }

    if (lastTRef.current === 0) lastTRef.current = t;
    const dt = Math.min(t - lastTRef.current, 80); // cap at 80ms to avoid spiral
    lastTRef.current = t;

    // ── Physics update ────────────────────────────────────────
    if (s.running && !s.paused) {
      const next = updateGameState(s, dt);
      stateRef.current = next;

      // ── Level up audio ──────────────────────────────────────
      if (next.level > prevLevelRef.current) {
        prevLevelRef.current = next.level;
        playLevelUpSound();
      }

      // ── Hit audio (read audioEvent signal) ─────────────────
      if (next.audioEvent !== "none" && next.audioEvent !== prevAudioRef.current) {
        const i = next.audioEventIntensity;
        if      (next.audioEvent === "bomb")      playBombSound();
        else if (next.audioEvent === "heavyhit")  playHeavyHitSound(i);
        else                                       playHitSound(i);
      }
      prevAudioRef.current = next.audioEvent;

      // ── Creak when near fall ────────────────────────────────
      const absTilt = Math.abs(next.angle) / (Math.PI / 4);
      if (absTilt > 0.6) {
        const now = performance.now();
        const gap = 350 - absTilt * 200; // creak faster when more tilted
        if (now - lastCreakTime > gap) {
          lastCreakTime = now;
          playCreakSound(absTilt - 0.5);
        }
      }

      // ── Game over ───────────────────────────────────────────
      if (next.gameOver) {
        stopMusic();
        playGameOverSound();
        localStorage.setItem('funambuleRecord', String(next.highScore));
        setPhase("gameover");
      }
    }

    // ── Render ────────────────────────────────────────────────
    const curS = stateRef.current!;
    if (!curS.gameStarted) {
      renderStartScreen(ctx2, c.width, c.height, t);
    } else if (curS.gameOver) {
      renderGame(ctx2, curS, t);
      renderHUD(ctx2, curS, c.width);
      renderGameOverOverlay(ctx2, c.width, c.height, curS);
    } else {
      renderGame(ctx2, curS, t);
      renderHUD(ctx2, curS, c.width);
      if (curS.onboardActive) renderOnboarding(ctx2, c.width, c.height, curS);
      if (curS.paused) renderPause(ctx2, c.width, c.height);
    }

    rafRef.current = requestAnimationFrame(loop);
  }, []);

  // ── Init & start loop ───────────────────────────────────────
  useEffect(() => {
    const c = canvasRef.current; if (!c) return;
    c.width  = window.innerWidth;
    c.height = window.innerHeight;
    resetIdCounter();
    stateRef.current = createGameState(c.width, c.height);
    stateRef.current.highScore = Number(localStorage.getItem('funambuleRecord') || 0);
    prevLevelRef.current = 1;
    rafRef.current = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(rafRef.current); stopMusic(); };
  }, [loop]);

  // ── Keyboard ────────────────────────────────────────────────
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const s = stateRef.current; if (!s) return;
      if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"," "].includes(e.key)) e.preventDefault();

      if (e.key === "ArrowLeft")  s.leftPressed  = true;
      if (e.key === "ArrowRight") s.rightPressed = true;

      if (e.key === " " || e.key === "Enter") {
        if (!s.gameStarted) {
          startGame();
        } else if (s.gameOver) {
          restartGame();
        } else if (s.paused) {
          s.paused = false; setIsPaused(false);
        }
      }
      if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        if (s.gameStarted && !s.gameOver) { s.paused = !s.paused; setIsPaused(s.paused); }
      }
      if (e.key === "m" || e.key === "M") {
        const m = toggleMute(); setMuted(m);
      }
    };
    const up = (e: KeyboardEvent) => {
      const s = stateRef.current; if (!s) return;
      if (e.key === "ArrowLeft")  s.leftPressed  = false;
      if (e.key === "ArrowRight") s.rightPressed = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup",   up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  // ── Helpers ────────────────────────────────────────────────
  const startGame = () => {
    const c = canvasRef.current; if (!c) return;
    resetIdCounter();
    const s = createGameState(c.width, c.height);
    s.gameStarted = true; s.running = true;
    s.highScore = Number(localStorage.getItem('funambuleRecord') || 0);
    stateRef.current = s;
    prevLevelRef.current = 1;
    prevAudioRef.current = "none";
    lastTRef.current = 0;
    startMusic(); playStartSound();
    setPhase("playing");
  };

  const restartGame = () => {
    const c = canvasRef.current; if (!c) return;
    const prev = stateRef.current;
    resetIdCounter();
    const s = createGameState(c.width, c.height);
    s.gameStarted = true; s.running = true;
    s.highScore = Math.max(prev ? Math.max(prev.highScore, prev.score) : 0, Number(localStorage.getItem('funambuleRecord') || 0));
    stateRef.current = s;
    prevLevelRef.current = 1;
    prevAudioRef.current = "none";
    lastTRef.current = 0;
    startMusic(); playStartSound();
    setPhase("playing");
  };

  // ── Touch input ─────────────────────────────────────────────
  const setLeft  = (v: boolean) => { if (stateRef.current) stateRef.current.leftPressed  = v; };
  const setRight = (v: boolean) => { if (stateRef.current) stateRef.current.rightPressed = v; };

  const handleStartTouch = () => {
    const s = stateRef.current; if (!s) return;
    if (!s.gameStarted) startGame();
    else if (s.gameOver) restartGame();
    else if (s.paused) { s.paused = false; setIsPaused(false); }
  };

  return (
    <div className="relative overflow-hidden bg-[#070712]" style={{ width: "100vw", height: "100vh" }}>
      {/* Canvas fills viewport */}
      <p id="funambule-aide" className="sr-only">
        Le Funambule, jeu d'équilibre. Utilisez les flèches gauche et droite
        pour contrebalancer, Espace ou Entrée pour commencer et rejouer,
        P ou Échap pour mettre en pause.
      </p>
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        style={{ touchAction: "none" }}
        aria-label="Le Funambule, jeu d'équilibre sur un fil"
        aria-describedby="funambule-aide"
      />

      {/* ─── Touch zones (full height, left/right halves) ─── */}
      {phase === "playing" && (
        <>
          {/* Left zone */}
          <div
            className="fixed inset-y-0 left-0 w-1/2 z-10"
            style={{ touchAction: "none" }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setLeft(true); }}
            onPointerUp={() => setLeft(false)}
            onPointerCancel={() => setLeft(false)}
            onPointerLeave={() => setLeft(false)}
          />
          {/* Right zone */}
          <div
            className="fixed inset-y-0 right-0 w-1/2 z-10"
            style={{ touchAction: "none" }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setRight(true); }}
            onPointerUp={() => setRight(false)}
            onPointerCancel={() => setRight(false)}
            onPointerLeave={() => setRight(false)}
          />

          {/* Mobile hint badges */}
          <div className="pointer-events-none fixed bottom-6 left-1/2 z-20 -translate-x-1/2 flex gap-28 sm:hidden">
            {[["⬅", "left"], ["➡", "right"]].map(([icon, side]) => (
              <div key={side}
                className="flex h-14 w-14 items-center justify-center rounded-full text-2xl"
                style={{ background: "rgba(255,255,255,0.06)", backdropFilter: "blur(4px)", border: "1px solid rgba(255,255,255,0.1)" }}>
                {icon}
              </div>
            ))}
          </div>
        </>
      )}

      {/* ─── Tap-anywhere to start/restart on mobile ─── */}
      {(phase === "start" || phase === "gameover") && (
        <div className="fixed inset-0 z-10" style={{ touchAction: "none" }}
          onPointerDown={handleStartTouch} />
      )}

      {/* ─── Pause button ─── */}
      {phase === "playing" && (
        <button
          className="fixed z-20 rounded-full p-2.5 transition-all"
          style={{
            top: "56px", right: "52px",
            background: "rgba(5,2,15,0.6)",
            border: "1px solid rgba(200,160,60,0.25)",
            color: "rgba(255,255,255,0.7)",
          }}
          title="Pause (P)"
          aria-label={isPaused ? "Reprendre la partie" : "Mettre la partie en pause"}
          onClick={() => {
            const s = stateRef.current;
            if (s && s.gameStarted && !s.gameOver) {
              s.paused = !s.paused; setIsPaused(s.paused);
            }
          }}
        >
          {isPaused
            ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
          }
        </button>
      )}

      {/* ─── Mute button ─── */}
      <button
        className="fixed z-20 rounded-full p-2.5 transition-all"
        style={{
          top: "56px", right: "12px",
          background: "rgba(5,2,15,0.6)",
          border: "1px solid rgba(200,160,60,0.25)",
          color: "rgba(255,255,255,0.7)",
        }}
        title={muted ? "Activer le son" : "Couper le son"}
        aria-label={muted ? "Activer le son" : "Couper le son"}
        onClick={() => { const m = toggleMute(); setMuted(m); }}
      >
        {muted
          ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>
            </svg>
          : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 010 14.14"/><path d="M15.54 8.46a5 5 0 010 7.07"/>
            </svg>
        }
      </button>

      {/* ─── Attribution ─── */}
      <div className="pointer-events-none fixed bottom-2 left-0 z-10 w-full text-center">
        <span style={{ fontSize: "11px", color: "rgba(255,255,255,0.34)", fontFamily: "sans-serif" }}>
          Le Funambule, par Hylst avec l'aide d'une IA · Graphismes générés par IA
        </span>
      </div>
    </div>
  );
}

// ─── Pause overlay (rendered on canvas) ─────────────────────
function renderPause(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(0, 0, W, H);

  const pW = Math.min(500, W * 0.9);
  const pH = Math.min(480, H * 0.85);
  const pX = (W - pW) / 2;
  const pY = (H - pH) / 2;

  // Panel background
  ctx.fillStyle = "rgba(20,8,35,0.96)";
  ctx.beginPath();
  ctx.roundRect(pX, pY, pW, pH, 16);
  ctx.fill();

  // Glowing border
  ctx.strokeStyle = "rgba(255,200,80,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pX, pY, pW, pH, 16);
  ctx.stroke();

  // Title
  ctx.fillStyle = "#FFD93D";
  ctx.shadowColor = "rgba(255,220,100,0.6)";
  ctx.shadowBlur = 20;
  ctx.font = "bold 36px 'Georgia', serif";
  ctx.textAlign = "center";
  ctx.fillText("⏸ PAUSE", W / 2, pY + 48);
  ctx.shadowBlur = 0;

  // Divider
  ctx.strokeStyle = "rgba(255,200,80,0.3)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pX + 20, pY + 65);
  ctx.lineTo(pX + pW - 20, pY + 65);
  ctx.stroke();

  // Rules section
  const startY = pY + 90;
  const lineH = 24;
  let currentY = startY;

  ctx.fillStyle = "#4ECDC4";
  ctx.font = "bold 16px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("🎯 Objectif", pX + 30, currentY);
  currentY += lineH;

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "14px sans-serif";
  ctx.fillText("Restez en équilibre sur le fil !", pX + 50, currentY);
  currentY += lineH * 1.5;

  // Controls section
  ctx.fillStyle = "#FFD93D";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("🎮 Contrôles", pX + 30, currentY);
  currentY += lineH;

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "14px sans-serif";
  const controls = [
    ["⬅ ➡", "Flèches gauche/droite"],
    ["📱", "Touchez l'écran à gauche/droite"],
    ["P / ESC", "Pause"],
    ["M", "Muet"],
  ];
  controls.forEach(([key, desc]) => {
    ctx.fillStyle = "#FFD93D";
    ctx.fillText(key, pX + 50, currentY);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(desc, pX + 130, currentY);
    currentY += lineH;
  });

  currentY += lineH * 0.5;

  // Tips section
  ctx.fillStyle = "#FF8C42";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("💡 Conseils", pX + 30, currentY);
  currentY += lineH;

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "13px sans-serif";
  const tips = [
    "• Contrebalancez avec les flèches pour rester droit",
    "• Attention au vent (💨) qui dévie les objets",
    "• Les bombes (☠️) explosent violemment !",
    "• Gardez la barre de tilt dans le vert ⚖️",
  ];
  tips.forEach((tip) => {
    ctx.fillText(tip, pX + 50, currentY);
    currentY += lineH * 0.85;
  });

  // Resume prompt
  const pulse = 0.7 + Math.sin(performance.now() * 0.003) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "#FFD93D";
  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Appuyez sur P, ESC ou touchez pour reprendre", W / 2, pY + pH - 30);
  ctx.globalAlpha = 1;
}
