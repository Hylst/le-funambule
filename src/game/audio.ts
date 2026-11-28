// ═══════════════════════════════════════════════════════════
// LE FUNAMBULE - Enhanced Audio Engine (Web Audio API)
// Rich procedural SFX + improved circus waltz music
// ═══════════════════════════════════════════════════════════

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let isMuted = false;
let musicPlaying = false;

// ─── Audio Context Setup ─────────────────────────────────────
function getCtx(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();

    // Master volume
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    masterGain.connect(audioCtx.destination);

    // Music bus
    musicGain = audioCtx.createGain();
    musicGain.gain.value = 0.18;
    musicGain.connect(masterGain);

    // SFX bus
    sfxGain = audioCtx.createGain();
    sfxGain.gain.value = 0.35;
    sfxGain.connect(masterGain);
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

// ─── Enhanced Circus Waltz Music ─────────────────────────────
// 3/4 waltz at 120 BPM (more upbeat)
const BPM = 120;
const BEAT = 60 / BPM; // 0.5s
const BAR = BEAT * 3; // 1.5s

// Chord progression: I - V - vi - IV (C - G - Am - F)
const CHORDS = [
  [261.63, 329.63, 392.00], // C major
  [196.00, 246.94, 293.66], // G major
  [220.00, 261.63, 329.63], // A minor
  [174.61, 220.00, 261.63], // F major
];

// Melody notes (C major scale, multiple octaves)
const MELODY = [
  523.25, 587.33, 659.25, 698.46, 783.99, // C5 D5 E5 F5 G5
  880.00, 987.77, 1046.50, // A5 B5 C6
];

// Bass pattern (root notes, one octave lower)
const BASS = [130.81, 98.00, 110.00, 87.31]; // C3 G2 A2 F2

export function startMusic() {
  if (musicPlaying) return;
  musicPlaying = true;
  scheduleMusic();
}

function scheduleMusic() {
  if (!musicPlaying) return;
  const ctx = getCtx();
  const mGain = musicGain;
  if (!mGain) return;

  const now = ctx.currentTime;

  // Schedule 4 bars (one full chord progression)
  for (let bar = 0; bar < 4; bar++) {
    const barTime = now + bar * BAR;
    const chord = CHORDS[bar];

    // ── Bass: strong on beat 1, softer on 2-3 ─────────────
    for (let beat = 0; beat < 3; beat++) {
      const t = barTime + beat * BEAT;
      const freq = BASS[bar];
      const vol = beat === 0 ? 0.15 : 0.08;

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(vol, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + BEAT * 0.9);

      osc.connect(env);
      env.connect(mGain);
      osc.start(t);
      osc.stop(t + BEAT);
    }

    // ── Chord: strum on beat 1, soft pad ───────────────────
    chord.forEach((freq, i) => {
      const t = barTime + i * 0.03; // slight strum effect

      // Main chord tone
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.04, t + 0.05);
      env.gain.linearRampToValueAtTime(0.025, t + BEAT * 2);
      env.gain.linearRampToValueAtTime(0, t + BAR);

      osc.connect(env);
      env.connect(mGain);
      osc.start(t);
      osc.stop(t + BAR);

      // Octave shimmer (every other chord tone)
      if (i % 2 === 0) {
        const osc2 = ctx.createOscillator();
        osc2.type = "sine";
        osc2.frequency.value = freq * 2;
        const env2 = ctx.createGain();
        env2.gain.setValueAtTime(0, t);
        env2.gain.linearRampToValueAtTime(0.015, t + 0.1);
        env2.gain.linearRampToValueAtTime(0, t + BAR);
        osc2.connect(env2);
        env2.connect(mGain);
        osc2.start(t);
        osc2.stop(t + BAR);
      }
    });

    // ── Melody: 2-4 notes per bar, syncopated ─────────────
    const noteCount = 2 + Math.floor(Math.random() * 3);
    for (let n = 0; n < noteCount; n++) {
      const noteIdx = Math.floor(Math.random() * MELODY.length);
      const freq = MELODY[noteIdx];
      const onset = barTime + n * (BAR / noteCount) + Math.random() * 0.1;
      const dur = BEAT * (0.5 + Math.random() * 0.8);

      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = freq;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, onset);
      env.gain.linearRampToValueAtTime(0.06, onset + 0.02);
      env.gain.linearRampToValueAtTime(0, onset + dur);

      osc.connect(env);
      env.connect(mGain);
      osc.start(onset);
      osc.stop(onset + dur);
    }

    // ── Percussion: waltz pattern (boom-tack-tack) ────────
    for (let beat = 0; beat < 3; beat++) {
      const t = barTime + beat * BEAT;
      const isBoom = beat === 0;

      // Noise burst
      const noiseLen = isBoom ? 0.08 : 0.05;
      const bufferSize = ctx.sampleRate * noiseLen;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = isBoom ? "lowpass" : "highpass";
      filter.frequency.value = isBoom ? 150 : 3000;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(isBoom ? 0.12 : 0.05, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.001, t + noiseLen);

      source.connect(filter);
      filter.connect(env);
      env.connect(mGain);
      source.start(t);
      source.stop(t + noiseLen);
    }
  }

  // Schedule next progression
  setTimeout(scheduleMusic, BAR * 4 * 1000 - 50);
}

export function stopMusic() {
  musicPlaying = false;
}

// ─── Enhanced Sound Effects ──────────────────────────────────

export function playHitSound(intensity: number) {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;
  const vol = Math.max(0.2, Math.min(1, intensity));

  // ── Impact thump (layered noise + tone) ───────────────────
  // Noise burst
  const noiseLen = 0.18;
  const bufferSize = ctx.sampleRate * noiseLen;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.03));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(400 + vol * 600, now);
  filter.frequency.exponentialRampToValueAtTime(80, now + noiseLen);

  const noiseEnv = ctx.createGain();
  noiseEnv.gain.setValueAtTime(vol * 0.4, now);
  noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + noiseLen);

  noise.connect(filter);
  filter.connect(noiseEnv);
  noiseEnv.connect(sfxGain);
  noise.start(now);

  // Tonal thump
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(80 + vol * 40, now);
  osc.frequency.exponentialRampToValueAtTime(30, now + 0.15);

  const oscEnv = ctx.createGain();
  oscEnv.gain.setValueAtTime(vol * 0.3, now);
  oscEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(oscEnv);
  oscEnv.connect(sfxGain);
  osc.start(now);
  osc.stop(now + 0.16);

  // ── Metallic ring (ping) ──────────────────────────────────
  const ring = ctx.createOscillator();
  ring.type = "sine";
  ring.frequency.value = 800 + vol * 400;

  const ringEnv = ctx.createGain();
  ringEnv.gain.setValueAtTime(vol * 0.08, now);
  ringEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  ring.connect(ringEnv);
  ringEnv.connect(sfxGain);
  ring.start(now);
  ring.stop(now + 0.13);
}

export function playHeavyHitSound(intensity: number) {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;
  const vol = Math.max(0.3, Math.min(1, intensity));

  // ── Deep boom (layered) ───────────────────────────────────
  // Sub bass
  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(60, now);
  sub.frequency.exponentialRampToValueAtTime(25, now + 0.4);

  const subEnv = ctx.createGain();
  subEnv.gain.setValueAtTime(vol * 0.5, now);
  subEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

  sub.connect(subEnv);
  subEnv.connect(sfxGain);
  sub.start(now);
  sub.stop(now + 0.41);

  // Low noise
  const noiseLen = 0.35;
  const bufferSize = ctx.sampleRate * noiseLen;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 300;

  const noiseEnv = ctx.createGain();
  noiseEnv.gain.setValueAtTime(vol * 0.6, now);
  noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + noiseLen);

  noise.connect(filter);
  filter.connect(noiseEnv);
  noiseEnv.connect(sfxGain);
  noise.start(now);

  // ── Metallic clang ────────────────────────────────────────
  const clang = ctx.createOscillator();
  clang.type = "triangle";
  clang.frequency.value = 440;

  const clangEnv = ctx.createGain();
  clangEnv.gain.setValueAtTime(vol * 0.15, now);
  clangEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

  clang.connect(clangEnv);
  clangEnv.connect(sfxGain);
  clang.start(now);
  clang.stop(now + 0.31);

  // Harmonic overtone
  const harmonic = ctx.createOscillator();
  harmonic.type = "sine";
  harmonic.frequency.value = 660;

  const harmEnv = ctx.createGain();
  harmEnv.gain.setValueAtTime(vol * 0.08, now + 0.01);
  harmEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

  harmonic.connect(harmEnv);
  harmEnv.connect(sfxGain);
  harmonic.start(now + 0.01);
  harmonic.stop(now + 0.26);
}

export function playBombSound() {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;

  // ── Explosion (multi-layered) ─────────────────────────────
  // High crack
  const crackLen = 0.08;
  const crackSize = ctx.sampleRate * crackLen;
  const crackBuffer = ctx.createBuffer(1, crackSize, ctx.sampleRate);
  const crackData = crackBuffer.getChannelData(0);
  for (let i = 0; i < crackSize; i++) {
    crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
  }

  const crack = ctx.createBufferSource();
  crack.buffer = crackBuffer;

  const crackFilter = ctx.createBiquadFilter();
  crackFilter.type = "highpass";
  crackFilter.frequency.value = 4000;

  const crackEnv = ctx.createGain();
  crackEnv.gain.setValueAtTime(0.8, now);
  crackEnv.gain.exponentialRampToValueAtTime(0.001, now + crackLen);

  crack.connect(crackFilter);
  crackFilter.connect(crackEnv);
  crackEnv.connect(sfxGain);
  crack.start(now);

  // Main blast noise
  const blastLen = 0.6;
  const blastSize = ctx.sampleRate * blastLen;
  const blastBuffer = ctx.createBuffer(1, blastSize, ctx.sampleRate);
  const blastData = blastBuffer.getChannelData(0);
  for (let i = 0; i < blastSize; i++) {
    blastData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.12));
  }

  const blast = ctx.createBufferSource();
  blast.buffer = blastBuffer;

  const blastFilter = ctx.createBiquadFilter();
  blastFilter.type = "lowpass";
  blastFilter.frequency.setValueAtTime(2500, now);
  blastFilter.frequency.exponentialRampToValueAtTime(80, now + 0.5);

  const blastEnv = ctx.createGain();
  blastEnv.gain.setValueAtTime(1.0, now);
  blastEnv.gain.exponentialRampToValueAtTime(0.001, now + blastLen);

  blast.connect(blastFilter);
  blastFilter.connect(blastEnv);
  blastEnv.connect(sfxGain);
  blast.start(now);

  // ── Sub rumble ────────────────────────────────────────────
  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(40, now);
  sub.frequency.exponentialRampToValueAtTime(20, now + 0.7);

  const subEnv = ctx.createGain();
  subEnv.gain.setValueAtTime(0.7, now);
  subEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

  sub.connect(subEnv);
  subEnv.connect(sfxGain);
  sub.start(now);
  sub.stop(now + 0.71);

  // ── Pitch-drop whistle ────────────────────────────────────
  const whistle = ctx.createOscillator();
  whistle.type = "sine";
  whistle.frequency.setValueAtTime(1200, now);
  whistle.frequency.exponentialRampToValueAtTime(80, now + 0.4);

  const whistleEnv = ctx.createGain();
  whistleEnv.gain.setValueAtTime(0.18, now);
  whistleEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

  whistle.connect(whistleEnv);
  whistleEnv.connect(sfxGain);
  whistle.start(now);
  whistle.stop(now + 0.41);
}

export function playGameOverSound() {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;

  // ── Descending minor arpeggio (Cm) ────────────────────────
  const notes = [440, 415.3, 369.99, 329.63, 261.63];
  notes.forEach((freq, i) => {
    const t = now + i * 0.2;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.2, t + 0.03);
    env.gain.linearRampToValueAtTime(0, t + 0.5);

    osc.connect(env);
    env.connect(sfxGain!);
    osc.start(t);
    osc.stop(t + 0.51);

    // Octave below
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = freq * 0.5;

    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0, t);
    subEnv.gain.linearRampToValueAtTime(0.08, t + 0.03);
    subEnv.gain.linearRampToValueAtTime(0, t + 0.45);

    sub.connect(subEnv);
    subEnv.connect(sfxGain!);
    sub.start(t);
    sub.stop(t + 0.46);
  });

  // ── Cymbal crash ──────────────────────────────────────────
  const crashLen = 1.5;
  const crashSize = ctx.sampleRate * crashLen;
  const crashBuffer = ctx.createBuffer(1, crashSize, ctx.sampleRate);
  const crashData = crashBuffer.getChannelData(0);
  for (let i = 0; i < crashSize; i++) {
    crashData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.3));
  }

  const crash = ctx.createBufferSource();
  crash.buffer = crashBuffer;

  const crashFilter = ctx.createBiquadFilter();
  crashFilter.type = "highpass";
  crashFilter.frequency.value = 5000;

  const crashEnv = ctx.createGain();
  crashEnv.gain.setValueAtTime(0.15, now);
  crashEnv.gain.exponentialRampToValueAtTime(0.001, now + crashLen);

  crash.connect(crashFilter);
  crashFilter.connect(crashEnv);
  crashEnv.connect(sfxGain);
  crash.start(now);
}

export function playLevelUpSound() {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;

  // ── Triumphant fanfare (C major arpeggio up) ──────────────
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const t = now + i * 0.1;

    // Main tone
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = freq;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.1, t + 0.015);
    env.gain.linearRampToValueAtTime(0, t + 0.3);

    osc.connect(env);
    env.connect(sfxGain!);
    osc.start(t);
    osc.stop(t + 0.31);

    // Sub octave
    const sub = ctx.createOscillator();
    sub.type = "triangle";
    sub.frequency.value = freq * 0.5;

    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0, t);
    subEnv.gain.linearRampToValueAtTime(0.05, t + 0.015);
    subEnv.gain.linearRampToValueAtTime(0, t + 0.28);

    sub.connect(subEnv);
    subEnv.connect(sfxGain!);
    sub.start(t);
    sub.stop(t + 0.29);
  });

  // ── Bell shimmer on top note ──────────────────────────────
  const bell = ctx.createOscillator();
  bell.type = "sine";
  bell.frequency.value = 2093;

  const bellEnv = ctx.createGain();
  bellEnv.gain.setValueAtTime(0, now + 0.3);
  bellEnv.gain.linearRampToValueAtTime(0.08, now + 0.31);
  bellEnv.gain.linearRampToValueAtTime(0, now + 0.8);

  bell.connect(bellEnv);
  bellEnv.connect(sfxGain);
  bell.start(now + 0.3);
  bell.stop(now + 0.81);
}

export function playStartSound() {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;

  // ── Uplifting chord sweep (C major) ───────────────────────
  const chord = [261.63, 329.63, 392.00, 523.25];
  chord.forEach((freq, i) => {
    const t = now + i * 0.06;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.12, t + 0.02);
    env.gain.linearRampToValueAtTime(0, t + 0.5);

    osc.connect(env);
    env.connect(sfxGain!);
    osc.start(t);
    osc.stop(t + 0.51);
  });
}

export function playCreakSound(intensity: number) {
  const ctx = getCtx();
  if (!sfxGain) return;

  const now = ctx.currentTime;
  const vol = Math.max(0.1, Math.min(0.5, intensity));

  // ── Wooden creak (filtered noise with frequency sweep) ────
  const creakLen = 0.08;
  const creakSize = ctx.sampleRate * creakLen;
  const creakBuffer = ctx.createBuffer(1, creakSize, ctx.sampleRate);
  const creakData = creakBuffer.getChannelData(0);
  for (let i = 0; i < creakSize; i++) {
    creakData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
  }

  const creak = ctx.createBufferSource();
  creak.buffer = creakBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(180 + vol * 200, now);
  filter.Q.value = 8;

  const env = ctx.createGain();
  env.gain.setValueAtTime(vol * 0.15, now);
  env.gain.exponentialRampToValueAtTime(0.001, now + creakLen);

  creak.connect(filter);
  filter.connect(env);
  env.connect(sfxGain);
  creak.start(now);
}

// ─── Mute Toggle ─────────────────────────────────────────────
export function toggleMute(): boolean {
  isMuted = !isMuted;
  if (masterGain) masterGain.gain.value = isMuted ? 0 : 0.4;
  return isMuted;
}

export function getMuted(): boolean {
  return isMuted;
}
