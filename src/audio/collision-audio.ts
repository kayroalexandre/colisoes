/**
 * Som das colisões, sintetizado em tempo real com Tone.js (sem arquivos de áudio).
 * A biblioteca é carregada à parte para não atrasar a abertura. Qualquer falha de
 * áudio é silenciosa: a simulação nunca para por causa do som.
 */
import type { CollisionKind } from '../physics/types';

type ToneModule = typeof import('tone');

interface Synths {
  output: import('tone').Volume;
  wall: import('tone').MembraneSynth;
  spheres: import('tone').Synth;
}

const MIN_INTERVAL_MS = 32;

export function volumeToDb(volume: number): number {
  if (volume <= 0.001) return -60;
  return Math.max(-48, Math.min(0, 20 * Math.log10(volume)));
}

export class CollisionAudio {
  enabled = true;
  private volume = 0.75;
  private tone: ToneModule | null = null;
  private loading: Promise<void> | null = null;
  private synths: Synths | null = null;
  private lastScheduled = 0;
  private lastPlayedMs = { wall: -Infinity, ss: -Infinity };

  /** Baixa a biblioteca com antecedência, para o primeiro toque já liberar o som. */
  preload(): Promise<void> {
    this.loading ??= import('tone').then(
      (tone) => {
        this.tone = tone;
      },
      () => {
        this.loading = null; // permite tentar de novo no próximo gesto
      },
    );
    return this.loading;
  }

  /** Libera o áudio. Navegadores exigem que isto venha de um gesto do usuário. */
  async unlock(): Promise<void> {
    if (!this.enabled) return;
    try {
      if (!this.tone) await this.preload();
      const tone = this.tone;
      if (!tone) return;
      if (tone.getContext().state !== 'running') await tone.start();
      this.synths ??= this.createSynths(tone);
    } catch {
      // Bloqueado pelo navegador: tenta novamente no próximo gesto.
    }
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.synths) this.synths.output.volume.value = volumeToDb(volume);
  }

  play(kind: CollisionKind, impulse: number, radius: number): void {
    const { tone, synths } = this;
    if (!this.enabled || this.volume <= 0.001 || !tone || !synths) return;
    if (tone.getContext().state !== 'running') return;

    const channel = kind === 'ss' ? 'ss' : 'wall';
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedMs[channel] < MIN_INTERVAL_MS) return;
    this.lastPlayedMs[channel] = nowMs;

    // Esferas menores soam mais agudas; impulsos maiores soam mais fortes.
    const velocity = Math.max(0.08, Math.min(0.85, 0.1 + impulse / 28));
    const smallness = (0.9 - Math.max(0.1, Math.min(0.9, radius))) / 0.8;
    try {
      const time = Math.max(tone.now(), this.lastScheduled + 0.006);
      this.lastScheduled = time;
      if (channel === 'ss') {
        synths.spheres.triggerAttackRelease(390 + smallness * 360, '16n', time, velocity * 0.82);
      } else {
        synths.wall.triggerAttackRelease(140 + smallness * 165, '32n', time, velocity * 0.72);
      }
    } catch {
      // Um erro de agendamento não pode interromper a simulação.
    }
  }

  private createSynths(tone: ToneModule): Synths {
    const output = new tone.Volume(volumeToDb(this.volume)).toDestination();
    return {
      output,
      // Toque seco e grave na parede
      wall: new tone.MembraneSynth({
        pitchDecay: 0.015,
        octaves: 2.2,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.002, decay: 0.085, sustain: 0, release: 0.05 },
      }).connect(output),
      // Ressonância vítrea entre esferas
      spheres: new tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.0015, decay: 0.13, sustain: 0, release: 0.08 },
      }).connect(output),
    };
  }
}
