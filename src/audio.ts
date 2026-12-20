import type { Route } from './journey';

function crossfadeLoop(buffer: AudioBuffer, fadeSamples: number) {
  const n = Math.min(fadeSamples, Math.floor(buffer.length / 4));
  if (n <= 0) return;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    const tailOffset = buffer.length - n;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const head = data[i];
      const tail = data[tailOffset + i];
      data[i] = head * t + tail * (1 - t);
    }
  }
}

// Original procedural Web Audio train ambience. No external files or requests.
export class TrainAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private railGain: GainNode | null = null;
  private railSource: AudioBufferSourceNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private enabled = false;
  private moving = true;
  private toggleSeq = 0;

  async start(route: Route = 'snow') {
    const seq = ++this.toggleSeq;
    this.context ??= new AudioContext();
    await this.context.resume();
    if (seq !== this.toggleSeq) return;
    const ctx = this.context;

    if (!this.railSource) {
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 1;
      this.sfxGain.connect(this.master);

      // 4.8s seamless rhythmic rail loop: warm low carriage rumble + double rail-joint "ba-dum" cadence
      const cycleSec = 1.6;
      const cycles = 3;
      const length = Math.floor(ctx.sampleRate * cycleSec * cycles);

      const railBuf = ctx.createBuffer(2, length, ctx.sampleRate);
      const left = railBuf.getChannelData(0);
      const right = railBuf.getChannelData(1);

      let brownL = 0;
      let brownR = 0;
      for (let i = 0; i < length; i++) {
        const t = i / ctx.sampleRate;
        const phase = t % cycleSec;

        brownL = 0.992 * brownL + 0.008 * (Math.random() * 2 - 1);
        brownR = 0.992 * brownR + 0.008 * (Math.random() * 2 - 1);

        // Two close rail-joint thuds ("ba-dum") per cycle
        const clack1 = Math.exp(-Math.pow((phase - 0.18) * 38, 2));
        const clack2 = Math.exp(-Math.pow((phase - 0.34) * 38, 2));
        const thud1 = Math.sin(t * Math.PI * 2 * 56) * clack1 * 0.28;
        const thud2 = Math.sin(t * Math.PI * 2 * 52) * clack2 * 0.24;
        const click = (Math.random() * 2 - 1) * (clack1 + clack2 * 0.85) * 0.045;

        const sway = 0.92 + 0.08 * Math.sin((t / cycleSec) * Math.PI * 2);
        left[i] = brownL * 1.15 * sway + thud1 + thud2 + click;
        right[i] = brownR * 1.15 * (2 - sway) + thud1 * 0.92 + thud2 * 1.05 + click * 0.9;
      }
      crossfadeLoop(railBuf, Math.floor(ctx.sampleRate * 0.06));

      this.railSource = ctx.createBufferSource();
      this.railSource.buffer = railBuf;
      this.railSource.loop = true;

      const railFilter = ctx.createBiquadFilter();
      railFilter.type = 'lowpass';
      railFilter.frequency.value = 340;
      this.railGain = ctx.createGain();
      this.railGain.gain.value = 0.52;
      this.railSource.connect(railFilter);
      railFilter.connect(this.railGain);
      this.railGain.connect(this.master);
      this.railSource.start();

      // Gentle ambient air/rain hiss layer shaped per route
      const ambLen = ctx.sampleRate * 4;
      const ambBuf = ctx.createBuffer(2, ambLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ambBuf.getChannelData(ch);
        let pink = 0;
        for (let i = 0; i < ambLen; i++) {
          pink = 0.92 * pink + 0.08 * (Math.random() * 2 - 1);
          d[i] = pink * 0.45;
        }
      }
      crossfadeLoop(ambBuf, Math.floor(ctx.sampleRate * 0.06));

      this.rainSource = ctx.createBufferSource();
      this.rainSource.buffer = ambBuf;
      this.rainSource.loop = true;
      const rainBP = ctx.createBiquadFilter();
      rainBP.type = 'bandpass';
      rainBP.frequency.value = 1850;
      rainBP.Q.value = 0.7;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainSource.connect(rainBP);
      rainBP.connect(this.rainGain);
      this.rainGain.connect(this.master);
      this.rainSource.start();

      this.windSource = ctx.createBufferSource();
      this.windSource.buffer = ambBuf;
      this.windSource.loop = true;
      const windLP = ctx.createBiquadFilter();
      windLP.type = 'lowpass';
      windLP.frequency.value = 460;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSource.connect(windLP);
      windLP.connect(this.windGain);
      this.windGain.connect(this.master);
      this.windSource.start();
    }

    this.enabled = true;
    this.setRoute(route);
    this.setMotion(this.moving);
  }

  setRoute(route: Route) {
    if (!this.context || !this.rainGain || !this.windGain) return;
    const now = this.context.currentTime;
    const rainTarget = route === 'rain' ? 0.34 : 0.05;
    const windTarget = route === 'snow' ? 0.24 : 0.12;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.35);
  }

  setMotion(moving: boolean) {
    this.moving = moving;
    if (!this.context || !this.master || !this.railGain || !this.enabled) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(moving ? 0.86 : 0.42, now, 0.3);
    this.railGain.gain.cancelScheduledValues(now);
    this.railGain.gain.setTargetAtTime(moving ? 0.54 : 0, now, 0.25);
  }

  playWhistle() {
    if (!this.context || !this.sfxGain || !this.enabled || this.context.state !== 'running') return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const freqs = [293.66, 369.99, 440]; // Warm distant D major train horn chord
    const hornGain = ctx.createGain();
    hornGain.gain.setValueAtTime(0.0001, now);
    hornGain.gain.exponentialRampToValueAtTime(0.07, now + 0.28);
    hornGain.gain.setValueAtTime(0.07, now + 0.72);
    hornGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 680;
    hornGain.connect(lp);
    lp.connect(this.sfxGain);

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.985, now + 1.45);
      osc.connect(hornGain);
      osc.start(now);
      osc.stop(now + 1.5);
    }
  }

  playArrivalChime() {
    if (!this.context || !this.sfxGain || !this.enabled || this.context.state !== 'running') return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.16;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.065, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 1.95);
    });
  }

  private lastBurstAt = 0;

  playFireworkBurst() {
    if (!this.context || !this.sfxGain || !this.enabled || this.context.state !== 'running') return;
    const ctx = this.context;
    const now = ctx.currentTime;
    if (now - this.lastBurstAt < 0.32) return;
    this.lastBurstAt = now;

    // Warm distant low boom
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.exponentialRampToValueAtTime(0.055, now + 0.025);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    const boomOsc = ctx.createOscillator();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(92 + Math.random() * 26, now);
    boomOsc.frequency.exponentialRampToValueAtTime(34, now + 0.35);
    boomOsc.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boomOsc.start(now);
    boomOsc.stop(now + 0.44);

    // Gentle high-altitude sparkle crackle
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8);
      ch[i] = (Math.random() * 2 - 1) * env * (Math.random() > 0.72 ? 1.0 : 0.35);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400 + Math.random() * 1400;
    bp.Q.value = 0.9;
    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0.04;
    src.connect(bp);
    bp.connect(crackleGain);
    crackleGain.connect(this.sfxGain);
    src.start(now + 0.02);
  }

  async suspend() {
    if (this.context?.state === 'running') await this.context.suspend();
  }

  stop() {
    this.toggleSeq++;
    this.enabled = false;
    if (this.context && this.master) {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  close() {
    this.toggleSeq++;
    this.enabled = false;
    for (const src of [this.railSource, this.rainSource, this.windSource]) {
      try {
        src?.stop();
      } catch {
        /* ignore */
      }
    }
    void this.context?.close();
    this.context = null;
    this.railSource = null;
    this.rainSource = null;
    this.windSource = null;
  }
}
