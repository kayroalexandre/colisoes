/**
 * Som sintetizado com a Web Audio nativa, sem bibliotecas nem arquivos.
 *
 * Um objeto rígido, ao ser batido, vibra em várias frequências (modos) que se apagam em
 * ritmos diferentes. Cada impacto soma alguns modos e um estalo curto. A força define o
 * volume, o tamanho da esfera define o tom, e a duração do toque define o brilho: uma
 * batida forte dura menos e soa mais clara, um raspão soa abafado.
 */
import type { Contact } from '../physics/types';

/** Frequência relativa, volume e duração (s) de cada modo de vibração. */
type Mode = readonly [ratio: number, gain: number, decay: number];

const SPHERE_MODES: readonly Mode[] = [
  [1, 1, 0.22],
  [2.32, 0.45, 0.13],
  [4.25, 0.2, 0.07],
];
const WALL_MODES: readonly Mode[] = [
  [1, 1, 0.32],
  [1.59, 0.5, 0.2],
  [2.65, 0.22, 0.1],
];
const STRING_MODES: readonly Mode[] = [
  [1, 1, 0.42],
  [2, 0.4, 0.24],
  [3, 0.18, 0.13],
];

const MAX_VOICES = 24;

interface Output {
  ctx: AudioContext;
  master: GainNode;
  /** Entrada comum das vozes, já ligada ao ambiente e ao limitador */
  bus: GainNode;
  noise: AudioBuffer;
}

/** O ouvido percebe volume em escala logarítmica; o quadrado aproxima isso. */
export function volumeToGain(volume: number): number {
  return Math.max(0, Math.min(1, volume)) ** 2;
}

export class CollisionAudio {
  enabled = true;
  private volume = 0.75;
  private output: Output | null = null;
  private voices = 0;

  /** Libera o áudio. Navegadores exigem que isto venha de um gesto do usuário. */
  async unlock(): Promise<void> {
    if (!this.enabled) return;
    try {
      this.output ??= this.createOutput();
      if (this.output.ctx.state !== 'running') await this.output.ctx.resume();
    } catch {
      // Bloqueado ou indisponível: tenta de novo no próximo gesto. O jogo segue mudo.
    }
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.output) this.output.master.gain.value = volumeToGain(volume);
  }

  /** @param pan posição horizontal, de -1 (esquerda) a 1 (direita) */
  contact({ kind, impulse, patch, angleDeg }: Contact, radius: number, pan: number): void {
    const level = Math.min(1, 0.12 + impulse / 14);
    const brightness = Math.max(500, Math.min(9000, 26 / Math.max(patch.duration, 0.002)));
    // Quanto mais de raspão, mais atrito e menos batida.
    const scrape = Math.min(1, angleDeg / 90);
    if (kind === 'wall') {
      this.strike(WALL_MODES, 62 / radius, level * 0.5, brightness * 0.5, pan);
      this.tick(level * 0.12 * (1 + scrape), brightness * 0.8, 0.03 + scrape * 0.05, pan);
    } else {
      this.strike(SPHERE_MODES, 330 / radius, level * 0.34, brightness * 1.6, pan);
      this.tick(level * 0.2, brightness * 1.6, 0.012, pan);
    }
  }

  /** Linha cortada: como numa corda real, a mais curta soa mais aguda. */
  cut(length: number, pan: number): void {
    const frequency = Math.min(1500, 1700 / Math.max(1, length));
    this.strike(STRING_MODES, frequency, 0.13, 5000, pan);
  }

  eliminated(pan: number): void {
    this.strike(STRING_MODES, 196, 0.32, 1800, pan, 0, 98);
    this.tick(0.16, 1200, 0.22, pan);
  }

  victory(): void {
    [392, 493.9, 587.3, 784].forEach((frequency, i) => {
      this.strike(STRING_MODES, frequency, 0.24, 4500, 0, i * 0.09);
    });
  }

  private strike(
    modes: readonly Mode[],
    frequency: number,
    level: number,
    brightness: number,
    pan: number,
    delay = 0,
    glideTo = frequency,
  ): void {
    const voice = this.openVoice(brightness, pan);
    if (!voice) return;
    const { ctx, input } = voice;
    const start = ctx.currentTime + delay;
    modes.forEach(([ratio, gain, decay], i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.frequency.setValueAtTime(frequency * ratio, start);
      if (glideTo !== frequency) {
        osc.frequency.exponentialRampToValueAtTime(glideTo * ratio, start + decay);
      }
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(level * gain, start + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      osc.connect(env).connect(input);
      osc.start(start);
      osc.stop(start + decay + 0.02);
      if (i === 0) osc.onended = voice.close; // o primeiro modo é sempre o mais longo
    });
  }

  /** Ruído muito curto do contato entre as superfícies. */
  private tick(level: number, brightness: number, duration: number, pan: number): void {
    const voice = this.openVoice(brightness, pan);
    if (!voice) return;
    const { ctx, input, noise } = voice;
    const source = ctx.createBufferSource();
    const env = ctx.createGain();
    source.buffer = noise;
    env.gain.setValueAtTime(level, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    source.connect(env).connect(input);
    source.start(0, Math.random() * 0.5, duration);
    source.onended = voice.close;
  }

  private openVoice(brightness: number, pan: number) {
    const { output } = this;
    if (!this.enabled || !output || output.ctx.state !== 'running') return null;
    if (this.volume <= 0 || this.voices >= MAX_VOICES) return null;
    this.voices++;

    const { ctx, bus, noise } = output;
    const input = ctx.createBiquadFilter();
    input.type = 'lowpass';
    input.frequency.value = Math.min(brightness, 16000);
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan)) * 0.6;
    input.connect(panner).connect(bus);
    const close = () => {
      this.voices--;
      panner.disconnect();
    };
    return { ctx, input, noise, close };
  }

  private createOutput(): Output {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const master = ctx.createGain();
    master.gain.value = volumeToGain(this.volume);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(master).connect(ctx.destination);

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    // Ambiente: o eco curto de uma sala pequena, que tira a secura do som sintético.
    const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.7), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
      }
    }
    const room = ctx.createConvolver();
    room.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    const bus = ctx.createGain();
    bus.connect(limiter);
    bus.connect(room).connect(wet).connect(limiter);
    return { ctx, master, bus, noise };
  }
}
