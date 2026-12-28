// Realistic Acoustic & Physical-Modeling Sound Engine for Flagstead
// Eliminates harsh 8-bit chiptune oscillators in favor of:
// - Karplus-Strong physical-modeling plucked strings (medieval harp / acoustic lute)
// - Noise-excited wood/stone/earth modal cavity resonators for authentic craft foley
// - Custom warm glottal-wave vocal tract synthesis (3-formant vowels + breathiness)
//   for natural adult & child singing, folk humming, giggles, and expressions
// - Warm breathy acoustic brass horn ensemble & stereo outdoor valley reverb (no wind noise bed)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.compressor = null;
    this.dryBus = null;
    this.reverbBus = null;
    this.surfGain = null;
    this.surfFilter = null;
    this.noiseBuffer = null;
    this.vocalWave = null;
    this.brassWave = null;
    this.ambientTimer = 2.0;
    this.lastFoleyAt = new Map();
    this.lastVoiceAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 20;
        this.compressor.ratio.value = 3.2;
        this.compressor.attack.value = 0.01;
        this.compressor.release.value = 0.2;

        // Gentle master warmth shelf (tames any harsh digital edge above 6.5 kHz)
        const warmLP = this.ctx.createBiquadFilter();
        warmLP.type = 'lowpass';
        warmLP.frequency.value = 7200;
        warmLP.Q.value = 0.5;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.9;

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 1.0;

        this.reverbBus = this.ctx.createGain();
        this.reverbBus.gain.value = 0.32;

        this.dryBus.connect(warmLP);
        warmLP.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this._buildAcousticWaves();
        this._initSharedNoiseAndReverb(warmLP);
        this._startCoastalSurfBed();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  // Build organic custom harmonic waveforms resembling real human vocal cords & warm brass
  _buildAcousticWaves() {
    if (!this.ctx || typeof this.ctx.createPeriodicWave !== 'function') return;
    try {
      // Smooth glottal pulse roll-off (~1 / n^1.65) -> warm human voice with zero harsh buzz!
      const nV = 24;
      const realV = new Float32Array(nV);
      const imagV = new Float32Array(nV);
      for (let i = 1; i < nV; i++) {
        imagV[i] = 1 / Math.pow(i, 1.65);
      }
      this.vocalWave = this.ctx.createPeriodicWave(realV, imagV, { disableNormalization: false });

      // Warm mellow acoustic horn harmonics (strong 1st-4th, smoothly rolling off upper partials)
      const nB = 20;
      const realB = new Float32Array(nB);
      const imagB = new Float32Array(nB);
      for (let i = 1; i < nB; i++) {
        imagB[i] = Math.exp(-i * 0.24) / Math.pow(i, 0.55);
      }
      this.brassWave = this.ctx.createPeriodicWave(realB, imagB, { disableNormalization: false });
    } catch (_) {
      // Fallback to standard oscillators if unsupported
    }
  }

  _initSharedNoiseAndReverb(targetNode) {
    if (!this.ctx) return;
    try {
      const sr = this.ctx.sampleRate;
      const nBuf = this.ctx.createBuffer(1, sr * 2, sr);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuffer = nBuf;

      // Warm sunlit outdoor-valley stereo reverb tail (1.25s natural air absorption)
      const irLen = Math.floor(sr * 1.25);
      const ir = this.ctx.createBuffer(2, irLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const env = Math.pow(1 - t, 2.6);
          const raw = (Math.random() * 2 - 1) * env;
          lp = lp * 0.78 + raw * 0.22;
          d[i] = lp * 0.7;
        }
      }
      const convolver = this.ctx.createConvolver();
      convolver.buffer = ir;
      this.reverbBus.connect(convolver);
      convolver.connect(targetNode);
    } catch (_) {
      this.reverbBus.connect(targetNode);
    }
  }

  // Very gentle coastal surf only when camera looks at water (zero continuous wind noise!)
  _startCoastalSurfBed() {
    if (!this.ctx || !this.dryBus) return;
    try {
      const sr = this.ctx.sampleRate;
      const len = sr * 4;
      const pinkBuf = this.ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const out = pinkBuf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.950 * b2 + w * 0.048;
          out[i] = (b0 + b1 + b2 + w * 0.014) * 1.5;
        }
      }
      const surfSrc = this.ctx.createBufferSource();
      surfSrc.buffer = pinkBuf;
      surfSrc.loop = true;
      const surfFilter = this.ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 380;
      const surfGain = this.ctx.createGain();
      surfGain.gain.value = 0.0001;
      surfSrc.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(this.dryBus);
      surfSrc.start();
      this.surfGain = surfGain;
      this.surfFilter = surfFilter;
    } catch (_) {
      // Ignore audio init limitations
    }
  }

  updateAmbience(dt, time, nearWater = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.surfGain && this.surfFilter) {
      const wave = 0.5 + 0.5 * Math.sin(time * 0.5);
      const targetSurf = nearWater ? 0.009 + wave * 0.015 : 0.0001;
      this.surfGain.gain.setTargetAtTime(targetSurf, now, 0.45);
      this.surfFilter.frequency.setTargetAtTime(240 + wave * 310, now, 0.35);
    }

    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 3.2 + Math.random() * 5.0;
      const pan = (Math.random() - 0.5) * 1.1;
      const roll = Math.random();
      if (nearWater && roll < 0.25) {
        this._playSeagull(pan);
      } else if (roll < 0.55) {
        this._playSongbird(pan);
      } else if (roll < 0.70) {
        this._playCuckoo(pan);
      } else if (roll < 0.82) {
        this._playWoodpecker(pan);
      } else if (roll < 0.92) {
        this._playDoveCoo(pan);
      } else {
        this._playFrogCroak(pan);
      }
    }
  }

  _routeVoice(node, pan = 0, wet = 0.35) {
    let out = node;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      out = panner;
    }
    out.connect(this.dryBus);
    if (wet > 0 && this.reverbBus) {
      const send = this.ctx.createGain();
      send.gain.value = wet;
      out.connect(send);
      send.connect(this.reverbBus);
    }
  }

  // =========================================================================
  // PHYSICAL-MODELING CRAFT FOLEY & EXPRESSIVE VILLAGER SINGING / VOICES
  // =========================================================================

  playFoley(name, volume = 0.7, panArg = null) {
    if (this.muted || volume <= 0.06) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (name.startsWith('voice_')) return; // human voices removed

    const nowMs = performance.now();
    const isVoice = name.startsWith('voice_');
    const isSing = name.startsWith('voice_sing_');
    if (isVoice && name !== 'voice_eureka' && nowMs - this.lastVoiceAt < (isSing ? 2100 : 1400)) return;
    const minGap = isSing ? 3200 : isVoice ? 2200 : name === 'saw' ? 920 : name === 'hammer' ? 150 : name === 'chop' ? 170 : name === 'pickaxe' ? 180 : 320;
    if (nowMs - (this.lastFoleyAt.get(name) || 0) < minGap) return;
    this.lastFoleyAt.set(name, nowMs);
    if (isVoice) this.lastVoiceAt = nowMs;

    const now = this.ctx.currentTime;
    const v = Math.min(1, volume);
    const pan = typeof panArg === 'number' && Number.isFinite(panArg) ? Math.max(-0.85, Math.min(0.85, panArg)) : (Math.random() - 0.5) * 0.45;

    switch (name) {
      case 'chop': {
        // Realistic woodcutter axe strike: sharp steel bite into bark + deep live trunk thwack + woodchip snap + soft leaf rustle
        const pScale = 0.92 + Math.random() * 0.16;
        this._noiseBurst(0.014, 2450 * pScale, 1.35, 0.15 * v, now, pan, 0.22);
        this._woodResonator(138 * pScale, 320 * pScale, 710 * pScale, 0.145, 0.34 * v, now, pan);
        this._noiseBurst(0.036, 1650 * pScale, 1.8, 0.085 * v, now + 0.014, pan, 0.28);
        this._noiseBurst(0.11, 1150, 0.9, 0.026 * v, now + 0.035, pan, 0.45);
        this._earthThud(96 * pScale, 0.08, 0.16 * v, now, pan);
        break;
      }
      case 'tree_fall': {
        // Organic creaking wood fibers -> sweeping leafy rush -> heavy muffled earth thud!
        this._noiseBurst(0.22, 390, 4.5, 0.065 * v, now, pan, 0.35);
        this._noiseBurst(0.52, 760, 0.7, 0.095 * v, now + 0.12, pan, 0.48);
        this._earthThud(78, 0.32, 0.22 * v, now + 0.32, pan);
        break;
      }
      case 'hammer': {
        // Realistic carpenter hammer driving an iron nail into oak timber (progressive nail pitch tightening!)
        this._nailStep = ((this._nailStep || 0) + 1) % 5;
        const nailPitch = 0.92 + this._nailStep * 0.055;
        const pScale = 0.93 + Math.random() * 0.14;
        this._noiseBurst(0.011, 4100 * pScale, 1.5, 0.14 * v, now, pan, 0.18);
        this._metalModes(2450 * nailPitch, [1.0, 1.88, 2.95], 0.045, 0.055 * v, now, pan, 0.22);
        this._woodResonator(235 * pScale, 540 * pScale, 1220 * pScale, 0.085, 0.28 * v, now, pan);
        this._earthThud(125 * pScale, 0.055, 0.14 * v, now, pan);
        break;
      }
      case 'till': {
        // Farmer's pick digging & turning rich meadow soil!
        const pScale = 0.9 + Math.random() * 0.2;
        this._earthThud(118 * pScale, 0.12, 0.15 * v, now, pan);
        this._noiseBurst(0.14, 920 * pScale, 1.1, 0.075 * v, now + 0.025, pan, 0.22);
        this._noiseBurst(0.11, 2100, 1.4, 0.035 * v, now + 0.055, pan, 0.2);
        break;
      }
      case 'pickaxe': {
        // Real granite stone fracture + forged-iron chink + tumbling pebbles!
        const base = 1380 + Math.random() * 260;
        this._noiseBurst(0.018, 3600, 1.2, 0.09 * v, now, pan, 0.25);
        this._metalModes(base, [1.0, 1.73, 2.74, 3.91], 0.15, 0.065 * v, now, pan, 0.42);
        this._noiseBurst(0.08, 2200, 1.6, 0.028 * v, now + 0.05, pan, 0.3);
        break;
      }
      case 'saw': {
        // Smooth organic push-pull wood-sawing friction noise (zero oscillator!)
        this._noiseBurst(0.21, 1680, 2.1, 0.062 * v, now, pan, 0.22);
        this._noiseBurst(0.18, 1340, 2.0, 0.05 * v, now + 0.25, pan, 0.22);
        break;
      }
      case 'anvil': {
        // Authentic forged-iron blacksmith anvil ring (inharmonic steel bell modes + strike transient)
        const base = 880 + Math.random() * 75;
        this._noiseBurst(0.014, 4600, 1.4, 0.065 * v, now, pan, 0.24);
        this._metalModes(base, [1.0, 2.36, 3.84, 5.42, 6.91], 0.42, 0.095 * v, now, pan, 0.56);
        break;
      }
      case 'water_pour': {
        // Farmer pouring fresh water from wooden pail onto soil!
        this._noiseBurst(0.32, 1450, 0.85, 0.052 * v, now, pan, 0.32);
        for (let k = 0; k < 4; k++) {
          const dt = k * (0.055 + Math.random() * 0.025);
          this._waterDroplet(460 + Math.random() * 340, 0.055 * v, now + dt, pan);
        }
        break;
      }
      case 'splash': {
        // Natural coastal fishing splash & water droplets
        this._noiseBurst(0.2, 960, 0.85, 0.068 * v, now, pan, 0.4);
        this._waterDroplet(380 + Math.random() * 140, 0.06 * v, now + 0.02, pan);
        this._waterDroplet(590 + Math.random() * 180, 0.042 * v, now + 0.08, pan);
        break;
      }
      case 'bow_shot': {
        // Real Karplus-Strong taut bowstring twang + feathered arrow air whoosh!
        this._karplusPluck(152 + Math.random() * 18, 0.22, 0.16 * v, now, pan, 0.25, 0.96);
        this._noiseBurst(0.11, 2800, 1.6, 0.075 * v, now + 0.012, pan, 0.32);
        break;
      }
      case 'whistle': {
        // Rare, subtle, airy natural human whistle while strolling or working
        if (now - (this.lastWhistleAt || 0) < 14.0) return;
        this.lastWhistleAt = now;
        this._playNaturalWhistle(0.024 * v, now, pan);
        break;
      }
      default:
        break;
    }
  }

  // =========================================================================
  // NATURAL WILDLIFE CALLS
  // =========================================================================

  _playSongbird(pan = 0) {
    const now = this.ctx.currentTime;
    const base = 2350 + Math.random() * 1100;
    const notes = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.09 + Math.random() * 0.05);
      const dur = 0.07 + Math.random() * 0.045;
      const f1 = base * (0.88 + Math.random() * 0.26);
      const f2 = f1 * (i % 2 === 0 ? 1.18 : 0.86);
      const osc = this.ctx.createOscillator();
      const vib = this.ctx.createOscillator();
      const vibG = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
      vib.frequency.value = 32 + Math.random() * 12;
      vibG.gain.value = 55;
      vib.connect(vibG);
      vibG.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(0.018, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      osc.connect(gain);
      this._routeVoice(gain, pan, 0.7);
      osc.start(t);
      vib.start(t);
      osc.stop(t + dur + 0.02);
      vib.stop(t + dur + 0.02);
    }
  }

  _playCuckoo(pan = 0) {
    const now = this.ctx.currentTime;
    this._breathFlute(740, 0.16, 0.022, now, pan, 0.75);
    this._breathFlute(587.3, 0.24, 0.02, now + 0.24, pan, 0.75);
  }

  _playWoodpecker(pan = 0) {
    const now = this.ctx.currentTime;
    const taps = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < taps; i++) {
      this._woodResonator(540, 1180, 2100, 0.032, 0.065, now + i * 0.056, pan);
    }
  }

  _playDoveCoo(pan = 0) {
    const now = this.ctx.currentTime;
    this._breathFlute(515, 0.24, 0.02, now, pan, 0.75);
    this._breathFlute(465, 0.36, 0.018, now + 0.28, pan, 0.75);
  }

  _playSeagull(pan = 0) {
    // Airy filtered-noise cry with a falling whistle (no vocal synth)
    const now = this.ctx.currentTime;
    this._breathFlute(1500, 0.22, 0.012, now, pan, 0.7);
    this._noiseBurst(0.2, 2100, 2.4, 0.016, now, pan, 0.6);
    this._breathFlute(1320, 0.2, 0.01, now + 0.3, pan, 0.7);
    this._noiseBurst(0.18, 1900, 2.4, 0.013, now + 0.3, pan, 0.6);
  }

  _playFrogCroak(pan = 0) {
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      this._woodResonator(210, 330, 620, 0.09, 0.07, now + i * 0.17, pan);
    }
  }

  // =========================================================================
  // ACOUSTIC UI, CONSTRUCTION & IMPERIAL FANFARE CUES (ZERO 8-BIT BEEPS!)
  // =========================================================================

  play(name) {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    switch (name) {
      case 'click':
        // Tactile soft wooden UI click
        this._woodResonator(420, 960, 1800, 0.03, 0.09, now, 0);
        break;
      case 'place_flag':
        // Solid wooden stake planted into soil + warm plucked harp note
        this._earthThud(125, 0.09, 0.14, now, 0);
        this._woodResonator(260, 620, 1180, 0.06, 0.11, now, 0);
        this._karplusPluck(392.0, 0.38, 0.13, now + 0.015, 0, 0.4);
        break;
      case 'build_road':
        // Natural cobblestone / gravel tamp + warm mellow fifth pluck
        this._noiseBurst(0.09, 720, 1.0, 0.095, now, 0, 0.22);
        this._earthThud(110, 0.11, 0.15, now, 0);
        this._karplusPluck(293.66, 0.3, 0.10, now + 0.03, 0, 0.32);
        break;
      case 'place_building':
        // Solid timber foundation thud + welcoming medieval harp dyad
        this._earthThud(96, 0.14, 0.18, now, 0);
        this._woodResonator(220, 510, 1020, 0.08, 0.12, now + 0.01, 0);
        this._karplusPluck(293.66, 0.45, 0.12, now + 0.02, -0.15, 0.42);
        this._karplusPluck(440.0, 0.48, 0.11, now + 0.075, 0.15, 0.42);
        break;
      case 'build_complete':
        // Real Karplus-Strong acoustic medieval harp chord (G Major warm arpeggio!)
        this._karplusPluck(392.0, 0.65, 0.14, now, -0.2, 0.55);
        this._karplusPluck(493.88, 0.65, 0.14, now + 0.09, 0, 0.55);
        this._karplusPluck(587.33, 0.85, 0.16, now + 0.18, 0.2, 0.6);
        break;
      case 'demolish':
        // Tumbling masonry & collapsing timber beams
        this._earthThud(72, 0.32, 0.22, now, 0);
        this._noiseBurst(0.36, 480, 0.8, 0.14, now, 0, 0.42);
        this._woodResonator(190, 440, 880, 0.12, 0.14, now + 0.08, 0.1);
        break;
      case 'geologist_found':
        // Bright ringing mineral bell chimes
        this._metalModes(784, [1.0, 2.0, 3.01], 0.42, 0.09, now, -0.1, 0.58);
        this._metalModes(1046.5, [1.0, 2.0, 3.01], 0.52, 0.095, now + 0.12, 0.1, 0.62);
        break;
      case 'horn_soft':
        this._acousticHorn(293.66, 329.63, 0.45, 0.12, now, 0, 0.58);
        break;
      case 'war_horn':
        this._acousticHorn(196.0, 196.0, 0.42, 0.15, now, -0.15, 0.68);
        this._acousticHorn(293.66, 293.66, 0.72, 0.17, now + 0.26, 0.15, 0.74);
        break;
      case 'alarm':
        this._acousticHorn(440.0, 349.23, 0.28, 0.14, now, 0, 0.55);
        this._acousticHorn(440.0, 349.23, 0.30, 0.14, now + 0.32, 0, 0.55);
        break;
      case 'sword_clash': {
        const pan = (Math.random() - 0.5) * 0.4;
        this._noiseBurst(0.045, 4200, 1.3, 0.07, now, pan, 0.3);
        this._metalModes(1320 + Math.random() * 380, [1.0, 1.86, 2.91, 4.18], 0.18, 0.08, now, pan, 0.45);
        break;
      }
      case 'promote':
      case 'recruit':
        this._karplusPluck(523.25, 0.55, 0.13, now, -0.15, 0.52);
        this._karplusPluck(659.25, 0.58, 0.13, now + 0.085, 0, 0.52);
        this._karplusPluck(783.99, 0.82, 0.15, now + 0.17, 0.15, 0.6);
        break;
      case 'border_expand':
        this._acousticHorn(349.23, 392.0, 0.32, 0.10, now, -0.1, 0.58);
        this._acousticHorn(523.25, 523.25, 0.46, 0.11, now + 0.18, 0.1, 0.62);
        break;
      case 'capture':
        this._acousticHorn(392.0, 392.0, 0.26, 0.14, now, -0.15, 0.62);
        this._acousticHorn(523.25, 523.25, 0.26, 0.14, now + 0.18, 0, 0.62);
        this._acousticHorn(659.25, 659.25, 0.55, 0.16, now + 0.36, 0.15, 0.7);
        break;
      case 'victory':
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this._acousticHorn(f * 0.5, f * 0.5, idx === 4 ? 0.95 : 0.26, 0.14, now + idx * 0.15, (idx - 2) * 0.12, 0.72);
          this._karplusPluck(f, 0.95, 0.13, now + idx * 0.15, (2 - idx) * 0.1, 0.62);
        });
        break;
      case 'defeat':
        [329.63, 293.66, 261.63, 220.0].forEach((f, idx) => {
          this._acousticHorn(f, f * 0.97, 0.42, 0.11, now + idx * 0.24, 0, 0.68);
        });
        break;
      default:
        break;
    }
  }

  // =========================================================================
  // PHYSICAL-MODELING ACOUSTIC PRIMITIVES
  // =========================================================================

  // Real Karplus-Strong plucked acoustic string waveguide (sounds like genuine harp/lute!)
  _karplusPluck(freq, dur, vol, startTime, pan = 0, wet = 0.45, damping = 0.994) {
    if (!this.ctx || !this.dryBus) return;
    const sr = this.ctx.sampleRate;
    const totalSamples = Math.max(512, Math.floor(sr * dur));
    const period = Math.max(8, Math.round(sr / Math.max(55, freq)));
    const buf = this.ctx.createBuffer(1, totalSamples, sr);
    const out = buf.getChannelData(0);

    // Warm low-pass filtered pluck excitation burst
    let prevNoise = 0;
    for (let i = 0; i < period; i++) {
      const n = (Math.random() * 2 - 1);
      prevNoise = prevNoise * 0.45 + n * 0.55;
      out[i] = prevNoise;
    }
    // Physical string delay-line reflection & nut/bridge damping
    for (let i = period; i < totalSamples; i++) {
      out[i] = 0.5 * (out[i - period] + out[i - period - 1 < 0 ? 0 : i - period - 1]) * damping;
    }
    // Smooth fade-out tail so zero clicks occur
    const fadeLen = Math.min(400, Math.floor(totalSamples * 0.12));
    for (let i = 0; i < fadeLen; i++) {
      out[totalSamples - 1 - i] *= i / fadeLen;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    src.connect(gain);
    this._routeVoice(gain, pan, wet);
    src.start(startTime);
  }

  // Resonant hardwood cavity impulse (axe chops, wooden hammer knocks, woodpecker)
  _woodResonator(f1, f2, f3, dur, vol, startTime, pan = 0) {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    // Very short 6ms physical wooden mallet/axe contact impulse
    const impGain = this.ctx.createGain();
    impGain.gain.setValueAtTime(vol, startTime);
    impGain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.009);
    src.connect(impGain);

    const mix = this.ctx.createGain();
    mix.gain.setValueAtTime(1.0, startTime);
    mix.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    for (const [freq, q, gVal] of [[f1, 14, 1.3], [f2, 12, 0.9], [f3, 9, 0.45]]) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, startTime);
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.value = gVal;
      impGain.connect(bp);
      bp.connect(g);
      g.connect(mix);
    }

    this._routeVoice(mix, pan, 0.3);
    src.start(startTime, Math.random() * 0.5, dur + 0.03);
  }

  // Muffled low-frequency earth / soil / masonry thud (no chiptune sine beep!)
  _earthThud(freq, dur, vol, startTime, pan = 0) {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 2.2, startTime);
    lp.frequency.exponentialRampToValueAtTime(Math.max(38, freq * 0.6), startTime + dur);
    lp.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    src.connect(lp);
    lp.connect(gain);
    this._routeVoice(gain, pan, 0.25);
    src.start(startTime, Math.random() * 0.5, dur + 0.02);
  }

  // Realistic resonant water droplet plop (bubble cavitation impulse)
  _waterDroplet(baseFreq, vol, startTime, pan = 0) {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.95, startTime + 0.055);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.06);
    osc.connect(gain);
    this._routeVoice(gain, pan, 0.42);
    osc.start(startTime);
    osc.stop(startTime + 0.07);
  }

  // Breathy wood-flute / dove / cuckoo tone
  _breathFlute(freq, dur, vol, startTime, pan = 0, wet = 0.7) {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.99, startTime);
    osc.frequency.linearRampToValueAtTime(freq, startTime + 0.03);
    osc.frequency.linearRampToValueAtTime(freq * 0.975, startTime + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
    osc.connect(gain);
    this._routeVoice(gain, pan, wet);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.03);
  }

  // Gentle, breathy natural human whistle (pure soft sine + slight lip-air noise + organic pitch glide)
  _playNaturalWhistle(vol, startTime, pan = 0) {
    if (!this.ctx || !this.dryBus) return;
    const phrases = [
      [1046.5, 1174.7, 1318.5],        // C6 -> D6 -> E6 (cheerful rise)
      [1318.5, 1174.7, 1046.5],        // E6 -> D6 -> C6 (relaxed sigh)
      [987.8, 1174.7, 1046.5],         // B5 -> D6 -> C6 (pastoral lilt)
      [1174.7, 1318.5, 1174.7, 987.8], // D6 -> E6 -> D6 -> B5
    ];
    const notes = phrases[Math.floor(Math.random() * phrases.length)];
    const pitchShift = 0.94 + Math.random() * 0.12;
    let cursor = startTime;

    for (let i = 0; i < notes.length; i++) {
      const f = notes[i] * pitchShift;
      const isLast = i === notes.length - 1;
      const dur = isLast ? 0.28 : 0.16;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.975, cursor);
      osc.frequency.linearRampToValueAtTime(f, cursor + 0.032);
      osc.frequency.linearRampToValueAtTime(isLast ? f * 0.988 : f * 1.005, cursor + dur);

      // Subtle organic lip vibrato
      const vib = this.ctx.createOscillator();
      const vibG = this.ctx.createGain();
      vib.frequency.value = 5.2 + Math.random() * 0.8;
      vibG.gain.value = f * 0.008;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0004, cursor);
      env.gain.linearRampToValueAtTime(vol * (isLast ? 0.85 : 1.0), cursor + 0.04);
      env.gain.setValueAtTime(vol * 0.78, cursor + dur * 0.62);
      env.gain.exponentialRampToValueAtTime(0.0004, cursor + dur);

      osc.connect(env);
      this._routeVoice(env, pan, 0.58);

      // Faint breathy air hiss around the whistle pitch
      if (this.noiseBuffer) {
        const air = this.ctx.createBufferSource();
        air.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(f, cursor);
        bp.Q.value = 6.5;
        const airG = this.ctx.createGain();
        airG.gain.setValueAtTime(0.0002, cursor);
        airG.gain.linearRampToValueAtTime(vol * 0.18, cursor + 0.035);
        airG.gain.exponentialRampToValueAtTime(0.0002, cursor + dur);
        air.connect(bp);
        bp.connect(airG);
        this._routeVoice(airG, pan, 0.52);
        air.start(cursor, Math.random() * 0.7, dur + 0.02);
      }

      osc.start(cursor);
      vib.start(cursor);
      osc.stop(cursor + dur + 0.02);
      vib.stop(cursor + dur + 0.02);
      cursor += dur + 0.035;
    }
  }

  // Warm breathy acoustic Roman hunting horn (mellow brass wave + embouchure scoop + breath!)
  _acousticHorn(startFreq, endFreq, dur, vol, startTime, pan = 0, wet = 0.62) {
    if (!this.ctx || !this.dryBus) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    if (this.brassWave) {
      oscA.setPeriodicWave(this.brassWave);
      oscB.setPeriodicWave(this.brassWave);
    } else {
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
    }
    oscA.frequency.setValueAtTime(startFreq * 0.965, startTime);
    oscB.frequency.setValueAtTime(startFreq * 0.965 * 1.004, startTime);
    oscA.frequency.linearRampToValueAtTime(startFreq, startTime + 0.065);
    oscB.frequency.linearRampToValueAtTime(startFreq * 1.004, startTime + 0.065);
    if (endFreq !== startFreq) {
      oscA.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);
      oscB.frequency.exponentialRampToValueAtTime(endFreq * 1.004, startTime + dur);
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(startFreq * 1.4, startTime);
    filter.frequency.linearRampToValueAtTime(startFreq * 3.8, startTime + 0.09);
    filter.frequency.exponentialRampToValueAtTime(startFreq * 1.85, startTime + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0008, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + 0.075);
    env.gain.setValueAtTime(vol * 0.86, startTime + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    this._routeVoice(env, pan, wet);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + dur + 0.04);
    oscB.stop(startTime + dur + 0.04);
  }

  // Exponentially damped metallic bell/anvil/steel modal resonators
  _metalModes(baseFreq, ratios, dur, vol, startTime, pan = 0, wet = 0.48) {
    if (!this.ctx || !this.dryBus) return;
    ratios.forEach((ratio, idx) => {
      const f = baseFreq * ratio;
      if (f > 11000) return;
      const pDur = dur / (1 + idx * 0.45);
      const pVol = vol / (1 + idx * 0.9);
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, startTime);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0005, startTime);
      g.gain.linearRampToValueAtTime(pVol, startTime + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0005, startTime + pDur);
      osc.connect(g);
      this._routeVoice(g, pan, wet);
      osc.start(startTime);
      osc.stop(startTime + pDur + 0.02);
    });
  }

  _noiseBurst(dur, centerFreq, q, vol, startTime, pan = 0, wet = 0.25) {
    if (!this.ctx || !this.dryBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.012, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0006, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    this._routeVoice(gain, pan, wet);
    src.start(startTime, Math.random() * 0.8, dur + 0.02);
  }
}
