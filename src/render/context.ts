import type { Settings } from '../app/settings';
import type { BodyIndex, Contact, Point } from '../physics/types';
import type { World } from '../physics/world';
import type { Camera } from './camera';
import type { Effects } from './effects';

/** Escala visual dos vetores: metros desenhados por m/s. */
export const VECTOR_SCALE = 0.42;

export const BODY_RGB = ['56, 189, 248', '251, 113, 133'] as const;
export const BODY_LIGHT_RGB = ['125, 211, 252', '253, 164, 175'] as const;
export const CONTACT_RGB = '251, 191, 36';

/** Contato com o instante real em que ocorreu, usado pelas animações. */
export interface TimedContact extends Contact {
  createdAt: number;
}

/** Parte da cena sob o ponteiro: a esfera ou a ponta do vetor velocidade. */
export interface Handle {
  type: 'pos' | 'vel';
  index: BodyIndex;
}

/** Tudo que o renderizador lê. Ele nunca altera a simulação. */
export interface ViewState {
  world: World;
  settings: Settings;
  effects: Effects;
  trails: [Point[], Point[]];
  running: boolean;
  lastPoc: TimedContact | null;
  selectedPoc: TimedContact | null;
  drag: Handle | null;
  hover: Handle | null;
}

export interface RenderContext extends ViewState {
  ctx: CanvasRenderingContext2D;
  camera: Camera;
  /** Instante do quadro (ms, base `performance.now`) */
  now: number;
}

export function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não oferece suporte a canvas 2D.');
  return ctx;
}
