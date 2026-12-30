import { clamp } from './color';

const SAMPLE_RATE = 44100;

/**
 * Web Audio sound & battle music engine.
 * Preserves the manually added /tank_fire.wav firing sound untouched,
 * while providing refined layered procedural SFX and a looping battle soundtrack.
 */
export class SoundEngine {
  muted = false;
  musicMuted = false;

  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private customShootBuffer: AudioBuffer | null = null;
  private customLoadStarted = false;

  // Fallback shoot PCM if /tank_fire.wav cannot be fetched
  private readonly shootFallbackPcm: Float32Array;

  // Battle music scheduler state
  private musicTimerId: number | null = null;
  private musicMode: 'menu' | 'battle' | 'victory' | 'stopped' = 'stopped';
  private nextStepTime = 0;
  private stepIndex = 0;

  constructor() {
    this.shootFallbackPcm = synthShootFallback();
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.muted ? 0 : 0.9;
        this.sfxGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.muted || this.musicMuted ? 0 : 0.32;
        this.musicGain.connect(this.ctx.destination);

        this.noiseBuffer = createNoiseBuffer(this.ctx, 2.0);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncGains();
    if (!this.customLoadStarted) {
      this.customLoadStarted = true;
      this.loadCustomShoot();
    }
    if (this.musicMode !== 'stopped' && this.musicTimerId === null) {
      this.startScheduler();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.syncGains();
  }

  setMusicMuted(m: boolean): void {
    this.musicMuted = m;
    this.syncGains();
  }

  private syncGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.02);
    }
    if (this.musicGain) {
      const target =
        this.muted || this.musicMuted
          ? 0
          : this.musicMode === 'battle'
            ? 0.30
            : this.musicMode === 'menu'
              ? 0.16
              : 0.10;
      this.musicGain.gain.setTargetAtTime(target, now, 0.08);
    }
  }

  setMusicMode(mode: 'menu' | 'battle' | 'victory' | 'stopped'): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.syncGains();
    if (mode === 'stopped') {
      this.stopScheduler();
    } else if (this.ctx && this.musicTimerId === null) {
      this.stepIndex = 0;
      this.nextStepTime = this.ctx.currentTime + 0.05;
      this.startScheduler();
    }
  }

  private startScheduler(): void {
    if (this.musicTimerId !== null || !this.ctx) return;
    this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.04);
    this.musicTimerId = window.setInterval(() => this.scheduleMusicSteps(), 45);
  }

  private stopScheduler(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicSteps(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicGain) return;
    if (this.musicMode === 'stopped') return;

    const bpm = this.musicMode === 'battle' ? 128 : 96;
    const stepDur = 60 / bpm / 4; // 16th note
    const lookAhead = 0.16;

    while (this.nextStepTime < ctx.currentTime + lookAhead) {
      if (!this.muted && !this.musicMuted) {
        const step = this.stepIndex % 64;
        if (this.musicMode === 'battle') {
          this.playBattleStep(step, this.nextStepTime, stepDur);
        } else if (this.musicMode === 'menu') {
          this.playMenuStep(step, this.nextStepTime, stepDur);
        } else if (this.musicMode === 'victory') {
          this.playVictoryPulse(step, this.nextStepTime, stepDur);
        }
      }
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  /**
   * Heroic artillery battle theme in D minor (128 BPM):
   * Driving war drums, marching bassline, brass stabs & tense arpeggiated strings.
   */
  private playBattleStep(step: number, t: number, stepDur: number): void {
    // 4-bar progression: Dm | Bb | Gm | A7
    const bar = Math.floor(step / 16);
    const local = step % 16;
    const roots = [73.42, 58.27, 49.0, 55.0]; // D2, Bb1, G1, A1
    const chords = [
      [146.83, 174.61, 220.0], // Dm
      [116.54, 146.83, 174.61], // Bb
      [98.0, 116.54, 146.83], // Gm
      [110.0, 138.59, 164.81], // A
    ];
    const root = roots[bar];
    const chord = chords[bar];

    // War kick drum
    if (local === 0 || local === 6 || local === 8 || local === 14 || (bar === 3 && local === 12)) {
      this.musicKick(t, local === 0 ? 0.85 : 0.6);
    }

    // Military snare / rim march
    if (local === 4 || local === 12 || (bar % 2 === 1 && local === 15)) {
      this.musicSnare(t, local === 15 ? 0.25 : 0.48);
    }
    if (bar === 3 && (local === 13 || local === 14 || local === 15)) {
      this.musicSnare(t, 0.2 + (local - 12) * 0.1);
    }

    // Crisp hi-hat gallop
    if (local % 2 === 0) {
      this.musicHat(t, local % 4 === 2 ? 0.16 : 0.08);
    } else if (local === 7 || local === 15) {
      this.musicHat(t, 0.06);
    }

    // Driving bass ostinato (eighth notes with octave punch)
    if (local % 2 === 0) {
      const bassFreq = local % 4 === 2 ? root * 2 : root;
      this.musicBass(t, bassFreq, stepDur * 1.75, local === 0 ? 0.42 : 0.30);
    }

    // Brassy power chords on dramatic hits
    if (local === 0 || local === 6 || local === 12) {
      const dur = local === 0 ? stepDur * 5.2 : stepDur * 3.0;
      const vol = local === 0 ? 0.13 : 0.08;
      this.musicBrass(t, chord, dur, vol);
    }

    // Heroic martial lead motif across the 4 bars
    const motif: Record<number, number> = {
      0: 293.66, // D4
      3: 329.63, // E4
      4: 349.23, // F4
      8: 440.0, // A4
      12: 392.0, // G4
      16: 349.23, // F4
      20: 329.63, // E4
      22: 293.66, // D4
      24: 466.16, // Bb4
      28: 440.0, // A4
      32: 392.0, // G4
      36: 349.23, // F4
      38: 329.63, // E4
      40: 293.66, // D4
      44: 349.23, // F4
      48: 329.63, // E4
      52: 277.18, // C#4
      56: 293.66, // D4
      58: 329.63, // E4
      60: 349.23, // F4
      62: 440.0, // A4
    };
    const leadFreq = motif[step];
    if (leadFreq !== undefined) {
      this.musicLead(t, leadFreq, stepDur * 2.6, 0.14);
    }
  }

  private playMenuStep(step: number, t: number, stepDur: number): void {
    const bar = Math.floor(step / 16);
    const local = step % 16;
    const roots = [73.42, 58.27, 49.0, 55.0];
    const chords = [
      [146.83, 174.61, 220.0],
      [116.54, 146.83, 174.61],
      [98.0, 116.54, 146.83],
      [110.0, 138.59, 164.81],
    ];
    if (local === 0) {
      this.musicKick(t, 0.45);
      this.musicBrass(t, chords[bar], stepDur * 14, 0.11);
      this.musicBass(t, roots[bar], stepDur * 12, 0.24);
    }
    if (local === 8) {
      this.musicKick(t, 0.28);
    }
    if (local === 4 || local === 12) {
      this.musicHat(t, 0.06);
    }
  }

  private playVictoryPulse(step: number, t: number, stepDur: number): void {
    const local = step % 16;
    if (local === 0) {
      this.musicBrass(t, [146.83, 220.0, 293.66, 369.99], stepDur * 12, 0.12);
    }
  }

  private musicKick(t: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  private musicSnare(t: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start(t, Math.random() * 0.5, 0.13);

    // Body snap
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.05);
    og.gain.setValueAtTime(vol * 0.45, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(og);
    og.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  private musicHat(t: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicGain);
    src.start(t, Math.random() * 0.8, 0.05);
  }

  private musicBass(t: number, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    lp.frequency.exponentialRampToValueAtTime(170, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private musicBrass(t: number, freqs: number[], dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);
    lp.frequency.linearRampToValueAtTime(1450, t + Math.min(0.09, dur * 0.3));
    lp.frequency.exponentialRampToValueAtTime(420, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol / freqs.length, t + 0.035);
    g.gain.setValueAtTime(vol / freqs.length, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    lp.connect(g);
    g.connect(this.musicGain);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.detune.value = (Math.random() - 0.5) * 9;
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  private musicLead(t: number, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 1.004, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, t);
    lp.frequency.exponentialRampToValueAtTime(650, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.03);
    osc2.stop(t + dur + 0.03);
  }

  private async loadCustomShoot(): Promise<void> {
    if (!this.ctx) return;
    try {
      const res = await fetch('/tank_fire.wav');
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      if (!this.ctx) return;
      this.customShootBuffer = await this.ctx.decodeAudioData(arr);
    } catch {
      // Fallback to procedural shoot sound
    }
  }

  // Preserves the manually added tank_fire.wav untouched
  playShoot(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    if (this.customShootBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = this.customShootBuffer;
        src.connect(out);
        src.start();
        return;
      } catch {
        // Fallback below
      }
    }
    const buf = ctx.createBuffer(1, this.shootFallbackPcm.length, 22050);
    buf.getChannelData(0).set(this.shootFallbackPcm);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(out);
    src.start();
  }

  // Refined layered explosion (sub punch + filtered roar + crackle debris)
  playBoomSmall(): void {
    this.playLayeredExplosion(0.42, 130, 0.55, 1600);
  }

  playBoomBig(): void {
    this.playLayeredExplosion(0.95, 78, 0.95, 1100);
  }

  private playLayeredExplosion(duration: number, subFreq: number, volume: number, noiseCut: number): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    // 1. Sub-bass impact drop
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(subFreq, t);
    sub.frequency.exponentialRampToValueAtTime(24, t + duration * 0.65);
    subG.gain.setValueAtTime(volume * 0.9, t);
    subG.gain.exponentialRampToValueAtTime(0.001, t + duration * 0.78);
    sub.connect(subG);
    subG.connect(out);
    sub.start(t);
    sub.stop(t + duration * 0.8);

    // 2. Low-pass roar noise
    const roar = ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(noiseCut, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + duration);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(volume * 0.75, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + duration);
    roar.connect(lp);
    lp.connect(rg);
    rg.connect(out);
    roar.start(t, Math.random() * 0.6, duration + 0.05);

    // 3. Initial crisp transient blast crack
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.Q.value = 0.7;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(volume * 0.48, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    crack.connect(bp);
    bp.connect(cg);
    cg.connect(out);
    crack.start(t, Math.random() * 0.8, 0.11);
  }

  // Dual-oscillator orbital laser / energy sweep
  playLaser(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(1250, t);
    osc1.frequency.exponentialRampToValueAtTime(145, t + 0.48);
    osc2.frequency.setValueAtTime(625, t);
    osc2.frequency.exponentialRampToValueAtTime(72, t + 0.48);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    bp.frequency.exponentialRampToValueAtTime(280, t + 0.48);
    bp.Q.value = 2.0;

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.45, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g);
    g.connect(out);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.54);
    osc2.stop(t + 0.54);
  }

  // Rubbery metallic boing / drill ping
  playBounce(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(590, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.14);
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  // Crisp metallic cluster split pop
  playSplit(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1900, t);
    hp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t, Math.random() * 0.5, 0.09);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.09);
    og.gain.setValueAtTime(0.28, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og);
    og.connect(out);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  // Crystalline crate pickup chime
  playPickup(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const base = ctx.currentTime;
    notes.forEach((f, i) => {
      const t = base + i * 0.06;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc2.frequency.setValueAtTime(f * 2, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      osc2.connect(g);
      g.connect(out);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.25);
      osc2.stop(t + 0.25);
    });
  }

  // Subtle icy shimmer for Cryo Freeze
  playFreeze(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, t);
    hp.frequency.exponentialRampToValueAtTime(6800, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t, Math.random() * 0.5, 0.45);

    [1318, 1760, 2093].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.045);
      og.gain.setValueAtTime(0.14, t + i * 0.045);
      og.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.28);
      osc.connect(og);
      og.connect(out);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.3);
    });
  }

  // Tactile crisp UI click
  playClick(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.04);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  // Heroic brass victory fanfare
  playVictory(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const notes = [
      { f: 293.66, d: 0.14, o: 0 }, // D4
      { f: 392.0, d: 0.14, o: 0.14 }, // G4
      { f: 440.0, d: 0.14, o: 0.28 }, // A4
      { f: 587.33, d: 0.65, o: 0.44 }, // D5
    ];
    const base = ctx.currentTime;
    for (const n of notes) {
      const t = base + n.o;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, t);
      osc2.frequency.setValueAtTime(n.f * 0.5, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, t);
      lp.frequency.exponentialRampToValueAtTime(650, t + n.d);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.d);
      osc.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + n.d + 0.04);
      osc2.stop(t + n.d + 0.04);
    }
  }

  // Sci-fi harmonic warp for Teleport
  playTeleport(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(1550, t + 0.34);

    lfo.type = 'sine';
    lfo.frequency.value = 26;
    lfoG.gain.value = 48;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.4);
    lfo.stop(t + 0.4);
  }

  // Electric snap + rolling thunder rumble
  playThunder(): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    // Sharp electric zap
    const zap = ctx.createOscillator();
    const zg = ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(2200, t);
    zap.frequency.exponentialRampToValueAtTime(110, t + 0.14);
    zg.gain.setValueAtTime(0.38, t);
    zg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    zap.connect(zg);
    zg.connect(out);
    zap.start(t);
    zap.stop(t + 0.17);

    // Rolling thunder noise
    const rum = ctx.createBufferSource();
    rum.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.85);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.62, t);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    rum.connect(lp);
    lp.connect(rg);
    rg.connect(out);
    rum.start(t, Math.random() * 0.4, 0.95);
  }

  release(): void {
    this.stopScheduler();
    try {
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } catch {
      // Ignore
    }
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.trunc(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function synthShootFallback(): Float32Array {
  const sr = 22050;
  const len = Math.trunc(sr * 0.22);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const freq = 260 * Math.exp(-t * 4.5) + 55;
    phase += (2 * Math.PI * freq) / sr;
    const noise = (Math.random() * 2 - 1) * Math.exp(-t * 9);
    const env = Math.exp(-t * 6.5);
    out[i] = clamp((Math.sin(phase) * 0.72 + noise * 0.55) * env * 0.8, -1, 1);
  }
  return out;
}
