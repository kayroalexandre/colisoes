import type { Point } from '../physics/types';

export interface Viewport {
  width: number;
  height: number;
  dpr: number;
  topInset: number;
  bottomInset: number;
  /** Largura coberta pelo painel lateral no desktop (px) */
  rightReserve: number;
}

/** Converte metros em pixels e mantém a arena centralizada na área livre da tela. */
export class Camera {
  width = 800;
  height = 600;
  dpr = 1;
  /** Aproximação extra, usada quando a arena encolhe */
  zoom = 1;
  private baseScale = 55;
  /** Intensidade atual do tremor (px) */
  private shakePx = 0;
  private shakeOffset: Point = { x: 0, y: 0 };
  private topInset = 68;
  private bottomInset = 34;
  private target: { scale: number; topInset: number; bottomInset: number } | null = null;
  private offsetX = 0;
  private targetOffsetX = 0;

  /** Pixels por metro */
  get scale(): number {
    return this.baseScale * this.zoom;
  }

  /** Tremor de batida forte. O maior pedido prevalece. */
  shake(px: number): void {
    this.shakePx = Math.max(this.shakePx, px);
  }

  fit(view: Viewport, arenaRadius: number): void {
    this.width = Math.max(1, view.width);
    this.height = Math.max(1, view.height);
    this.dpr = view.dpr;
    this.targetOffsetX = -view.rightReserve * 0.5;

    const availW = Math.max(180, this.width - view.rightReserve);
    const availH = Math.max(180, this.height - view.topInset - view.bottomInset);
    const minSide = Math.min(availW, availH);
    const ringMargin = minSide < 480 ? 20 : 36;
    const scale = Math.max(10, Math.max(48, minSide * 0.5 - ringMargin) / arenaRadius);
    const { topInset, bottomInset } = view;
    // O primeiro enquadramento é imediato; os seguintes deslizam até o lugar.
    if (!this.target) Object.assign(this, { baseScale: scale, topInset, bottomInset });
    this.target = { scale, topInset, bottomInset };
  }

  /** Desliza a câmera até o alvo. Retorna `true` enquanto houver movimento. */
  animate(dt: number): boolean {
    const reframing = this.reframe(dt);
    const shaking = this.shakePx > 0;
    this.shakePx = this.shakePx > 0.2 ? this.shakePx * Math.exp(-dt * 11) : 0;
    const angle = Math.random() * Math.PI * 2;
    this.shakeOffset = { x: Math.cos(angle) * this.shakePx, y: Math.sin(angle) * this.shakePx };

    const diff = this.targetOffsetX - this.offsetX;
    if (diff === 0) return shaking || reframing;
    this.offsetX =
      Math.abs(diff) > 0.25 ? this.offsetX + diff * Math.min(1, dt * 12) : this.targetOffsetX;
    return true;
  }

  /** Está mudando de enquadramento agora? */
  get reframing(): boolean {
    return this.target !== null && this.target.scale !== this.baseScale;
  }

  private reframe(dt: number): boolean {
    const { target } = this;
    if (!target) return false;
    const far =
      Math.abs(target.scale / this.baseScale - 1) > 0.002 ||
      Math.abs(target.bottomInset - this.bottomInset) > 0.3 ||
      Math.abs(target.topInset - this.topInset) > 0.3;
    const k = far ? Math.min(1, dt * 9) : 1;
    const moving = far || this.reframing;
    this.baseScale = far ? this.baseScale + (target.scale - this.baseScale) * k : target.scale;
    this.topInset += (target.topInset - this.topInset) * k;
    this.bottomInset += (target.bottomInset - this.bottomInset) * k;
    return moving;
  }

  get center(): Point {
    return {
      x: this.width * 0.5 + this.offsetX + this.shakeOffset.x,
      y:
        this.shakeOffset.y + this.topInset + (this.height - this.topInset - this.bottomInset) * 0.5,
    };
  }

  toScreen(wx: number, wy: number): Point {
    const c = this.center;
    return { x: c.x + wx * this.scale, y: c.y - wy * this.scale };
  }

  toWorld(sx: number, sy: number): Point {
    const c = this.center;
    return { x: (sx - c.x) / this.scale, y: (c.y - sy) / this.scale };
  }
}
