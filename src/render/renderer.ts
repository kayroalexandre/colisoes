import { drawArena } from './arena';
import type { Camera } from './camera';
import { get2d, type ViewState } from './context';
import { drawCombos, drawFarewells, drawMarks } from './effects';
import { drawLines } from './lines';
import { drawAimLine, drawPocOverlay } from './poc-overlay';
import { drawPulls } from './pulls';
import { drawSpheres } from './spheres';
import { drawTrails } from './trails';

/** Desenha um quadro completo, camada por camada. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
  ) {
    this.ctx = get2d(canvas);
  }

  /** Ajusta a resolução do canvas à câmera. */
  resize(): void {
    const { width, height, dpr } = this.camera;
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    // Atribuir width/height apaga o canvas; só faz isso quando o tamanho muda.
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  draw(view: ViewState, now: number): void {
    const rc = { ...view, ctx: this.ctx, camera: this.camera, now };
    drawArena(rc);
    drawTrails(rc);
    drawMarks(rc);
    drawLines(rc);
    drawAimLine(rc);
    drawPocOverlay(rc);
    drawFarewells(rc);
    drawPulls(rc);
    drawSpheres(rc);
    drawCombos(rc);
  }
}
