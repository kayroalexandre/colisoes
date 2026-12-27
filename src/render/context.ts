import type { Settings } from '../app/settings';
import type { Match } from '../game/match';
import type { Body, Contact, Point } from '../physics/types';
import type { World } from '../physics/world';
import type { Camera } from './camera';
import type { Effects } from './effects';

/** Escala visual dos vetores: metros desenhados por m/s. */
export const VECTOR_SCALE = 0.42;

export const FONT_SANS = '"Inter Variable", sans-serif';

/** Parte da cena sob o ponteiro: a esfera ou a ponta do vetor velocidade. */
export interface Handle {
  type: 'pos' | 'vel';
  id: number;
}

/** Tudo que o renderizador lê. Ele nunca altera a simulação. */
export interface ViewState {
  world: World;
  settings: Settings;
  effects: Effects;
  trails: Map<number, Point[]>;
  running: boolean;
  selectedPoc: Contact | null;
  /** Preenchido no fim da partida, quando os guias de edição saem de cena */
  winner: Body | null;
  drag: Handle | null;
  hover: Handle | null;
  match: Match | null;
}

export interface RenderContext extends ViewState {
  ctx: CanvasRenderingContext2D;
  camera: Camera;
  /** Instante do quadro (ms, base `performance.now`) */
  now: number;
}

/** Vetores ficam à mostra com a simulação parada, quando servem de alça para mirar. */
export function vectorsVisible({ settings, running, winner, world, match }: ViewState): boolean {
  const choosing = world.linesRule && !match;
  return settings.showVectors || (!running && !winner && !choosing);
}

export function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não oferece suporte a canvas 2D.');
  return ctx;
}
