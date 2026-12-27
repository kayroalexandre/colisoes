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

const MAX_VOICES = 32;

/** Escala pentatônica maior: qualquer combinação de notas dela soa bem */
const PENTATONIC = [0, 2, 4, 7, 9];
const ROOT = 196;

/** Nota de número `step` da escala, subindo quantas oitavas forem precisas. */
export function scaleNote(step: number): number {
  const degree = PENTATONIC[((step % 5) + 5) % 5] ?? 0;
  return ROOT * 2 ** (Math.floor(step / 5) + degree / 12);
}

/** Leva uma frequência à nota mais próxima da escala, para as batidas formarem música. */
export function tune(frequency: number): number {
  const near = Math.round(Math.log2(frequency / ROOT) * 5);
  let best = scaleNote(near);
  for (const step of [near - 1, near + 1]) {
    const note = scaleNote(step);
    if (Math.abs(Math.log2(note / frequency)) < Math.abs(Math.log2(best / frequency))) best = note;
  }
  return best;
}

interface Output {
  ctx: AudioContext;
  master: GainNode;
  /** Entrada comum das vozes, já ligada ao ambiente e ao limitador */
  bus: GainNode;
  noise: AudioBuffer;
  /** Volume do zumbido contínuo da atração */
  hum: GainNode;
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
  private nextBeat = 0;

  /** O som já está liberado e tocando? */
  get running(): boolean {
    return this.output?.ctx.state === 'running';
  }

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
      this.strike(WALL_MODES, tune(56 / radius), level * 0.5, brightness * 0.5, pan);
      this.tick(level * 0.12 * (1 + scrape), brightness * 0.8, 0.03 + scrape * 0.05, pan);
    } else {
      this.strike(SPHERE_MODES, tune(300 / radius), level * 0.34, brightness * 1.6, pan);
      this.tick(level * 0.2, brightness * 1.6, 0.012, pan);
    }
  }

  /** Linha cortada: a curta soa mais aguda, e cortes seguidos sobem a escala. */
  cut(length: number, combo: number, pan: number): void {
    const step = Math.min(18, 9 - Math.min(5, Math.round(length / 2)) + combo);
    this.strike(STRING_MODES, scaleNote(step), 0.15, 5200, pan);
  }

  /** Número da contagem; zero é a largada. */
  countdown(count: number): void {
    this.strike(STRING_MODES, scaleNote(count > 0 ? 5 : 10), 0.3, 4200, 0);
  }

  /** Zumbido grave enquanto a esfera de quem joga é atraída. */
  pull(on: boolean): void {
    const { output } = this;
    if (!output) return;
    output.hum.gain.setTargetAtTime(on && this.enabled ? 0.09 : 0, output.ctx.currentTime, 0.06);
  }

  /** A parede começou a avançar. */
  alarm(): void {
    [7, 5, 7, 5].forEach((step, i) => {
      this.strike(STRING_MODES, scaleNote(step), 0.26, 2600, 0, i * 0.17);
    });
  }

  /** Batimento grave que acelera com a tensão (0 a 1). Chame a cada quadro. */
  tension(level: number): void {
    if (level <= 0 || !this.running) return;
    const now = this.output?.ctx.currentTime ?? 0;
    if (now < this.nextBeat) return;
    this.nextBeat = now + 0.95 - level * 0.45;
    this.strike(WALL_MODES, 78, 0.16 + level * 0.24, 420, 0, 0, 42);
  }

  defeat(): void {
    [4, 2, 0].forEach((step, i) => {
      this.strike(STRING_MODES, scaleNote(step), 0.3, 1900, 0, i * 0.14);
    });
  }

  eliminated(pan: number): void {
    this.strike(STRING_MODES, 196, 0.32, 1800, pan, 0, 98);
    this.tick(0.16, 1200, 0.22, pan);
  }

  victory(): void {
    [5, 7, 8, 10, 12, 15].forEach((step, i) => {
      this.strike(STRING_MODES, scaleNote(step), 0.24, 4500, 0, i * 0.09);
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
    // No iPhone, faz o som sair mesmo com a chave lateral no silencioso, como num vídeo.
    const { audioSession } = navigator as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = 'playback';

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
    const hum = ctx.createGain();
    hum.gain.value = 0;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 520;
    for (const frequency of [ROOT / 2, ROOT / 2 + 1.7, ROOT * 0.75]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      osc.connect(humFilter);
      osc.start();
    }
    humFilter.connect(hum).connect(limiter);
    return { ctx, master, bus, noise, hum };
  }
}
