// Процедурный звук на базе Web Audio API (без внешних файлов)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.rainGain = null;
    this.windGain = null;
    this.humGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;
    this.heartbeatAccum = 0;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.master.connect(this.ctx.destination);

    // Создаём буфер белого/розоватого шума (2 секунды)
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.16) * 0.55));
    }

    this.startAmbience();
    this.initialized = true;
  }

  startAmbience() {
    const ctx = this.ctx;

    // 1. Фоновый шум дождя за окнами дома
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1150;

    const rainHigh = ctx.createBiquadFilter();
    rainHigh.type = 'highpass';
    rainHigh.frequency.value = 240;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainHigh);
    rainHigh.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rainSrc.start();

    // 2. Низкий гул ветра с медленным дыханием
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 140;
    windFilter.Q.value = 2.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 55;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.14;

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // 3. Еле слышный гул ламп после включения щитка (сначала 0)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'triangle';
    humOsc.frequency.value = 58;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 130;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;

    humOsc.connect(humFilter);
    humFilter.connect(this.humGain);
    this.humGain.connect(this.master);
    humOsc.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  setPowerHum(on) {
    if (!this.humGain || !this.ctx) return;
    this.humGain.gain.setTargetAtTime(on ? 0.032 : 0, this.ctx.currentTime, 0.4);
  }

  // Пульсирующее сердцебиение, зависящее от напряжения
  updateHeartbeat(dt, tension) {
    if (!this.initialized || this.muted || tension < 0.28) {
      this.heartbeatAccum = 0;
      return;
    }
    const bpm = 54 + tension * 72; // 54..126 BPM
    const interval = 60 / bpm;
    this.heartbeatAccum += dt;
    if (this.heartbeatAccum >= interval) {
      this.heartbeatAccum -= interval;
      this.playHeartbeatBeat(Math.min(1, (tension - 0.22) * 1.15));
    }
  }

  playHeartbeatBeat(vol) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const beat = (offset, freq, gainScale) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(28, t + offset + 0.14);
      g.gain.setValueAtTime(0.0001, t + offset);
      g.gain.exponentialRampToValueAtTime(0.24 * vol * gainScale, t + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.18);
    };
    beat(0, 62, 1.0);
    beat(0.16, 52, 0.65);
  }

  // Щелчок фонарика
  playFlashlightClick(on) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1900 : 1200, t);
    osc.frequency.exponentialRampToValueAtTime(on ? 720 : 480, t + 0.025);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  // Шаги по старому дереву или плитке
  playFootstep(sprinting, roomFloor) {
    if (!this.initialized || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const isTile = roomFloor && roomFloor.startsWith('tile_');
    filter.type = 'bandpass';
    filter.frequency.value = (isTile ? 520 : 210) + (Math.random() * 65 - 32);
    filter.Q.value = isTile ? 2.8 : 1.6;

    const g = ctx.createGain();
    const amp = sprinting ? 0.18 : 0.085;
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (sprinting ? 0.1 : 0.075));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.11);

    // Редкий тихий скрип половицы
    if (!isTile && Math.random() < 0.22) {
      const creak = ctx.createOscillator();
      const cg = ctx.createGain();
      creak.type = 'sawtooth';
      const f0 = 160 + Math.random() * 80;
      creak.frequency.setValueAtTime(f0, t + 0.02);
      creak.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + 0.12);
      const cf = ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.value = 420;
      cf.Q.value = 5;
      cg.gain.setValueAtTime(0.022, t + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      creak.connect(cf);
      cf.connect(cg);
      cg.connect(this.master);
      creak.start(t + 0.02);
      creak.stop(t + 0.14);
    }
  }

  // Скрип двери
  playDoorCreak(volume = 0.8) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(125, t + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + 0.42);
    filter.Q.value = 6.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.09 * volume, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  // Открытие замка ключом
  playUnlock() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [0, 0.11].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 920 : 1280, t + offset);
      osc.frequency.exponentialRampToValueAtTime(320, t + offset + 0.06);
      g.gain.setValueAtTime(0.14, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.08);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.09);
    });
  }

  // Подбор предмета / улики / батарейки
  playPickup(kind = 'item') {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = kind === 'clue' ? [392, 493.88, 587.33] : kind === 'key' ? [523.25, 659.25] : [440, 554.37];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + idx * 0.07);
      g.gain.setValueAtTime(0.0001, t + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.09, t + idx * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.07 + 0.35);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.38);
    });
  }

  // Включение щитка
  playBreakerThrow() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
    this.setPowerHum(true);
  }

  // Гром после вспышки молнии
  playThunder(intensity = 0.8) {
    if (!this.initialized || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, t);
    filter.frequency.exponentialRampToValueAtTime(72, t + 2.6);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.45 * intensity, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 3.0);
  }

  // Стук в дверь
  playDoorKnock() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [0, 0.34, 0.68].forEach((offset) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118 + Math.random() * 14, t + offset);
      osc.frequency.exponentialRampToValueAtTime(46, t + offset + 0.08);
      g.gain.setValueAtTime(0.24, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.12);
    });
  }

  // Искажённый радиошум / шёпот рядом с мимиком
  playMimicWhisper(intensity = 0.6) {
    if (!this.initialized || this.muted || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.linearRampToValueAtTime(1650, t + 0.35);
    bp.frequency.linearRampToValueAtTime(620, t + 0.9);
    bp.Q.value = 8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11 * intensity, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 1.1);
  }

  // Резкий испуг / столкновение
  playSting() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [96, 102, 415].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * (i === 2 ? 0.58 : 0.48), t + 0.95);
      g.gain.setValueAtTime(i === 2 ? 0.08 : 0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 1.05);
    });
  }

  // Тёплый аккорд хорошей концовки (Maj9 аналоговое звучание)
  playWarmEndingChord() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const freqs = [220, 277.18, 329.63, 415.30, 493.88]; // A Maj9
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.09);
      osc.detune.value = (idx - 2) * 3.5;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.linearRampToValueAtTime(700, t + 4.5);

      g.gain.setValueAtTime(0.0001, t + idx * 0.09);
      g.gain.linearRampToValueAtTime(0.068, t + idx * 0.09 + 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(t + idx * 0.09);
      osc.stop(t + 5.0);
    });
  }

  // Одиночная тревожная нота для третьей концовки
  playAloneEnding() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [220, 233.08, 329.63].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.14);
      g.gain.setValueAtTime(0.0001, t + i * 0.14);
      g.gain.linearRampToValueAtTime(0.06, t + i * 0.14 + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t + i * 0.14);
      osc.stop(t + 4.0);
    });
  }
}
