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
  /** Pixels por metro */
  scale = 55;
  private topInset = 68;
  private bottomInset = 34;
  private offsetX = 0;
  private targetOffsetX = 0;

  fit(view: Viewport, arenaRadius: number): void {
    this.width = Math.max(1, view.width);
    this.height = Math.max(1, view.height);
    this.dpr = view.dpr;
    this.topInset = view.topInset;
    this.bottomInset = view.bottomInset;
    this.targetOffsetX = -view.rightReserve * 0.5;

    const availW = Math.max(180, this.width - view.rightReserve);
    const availH = Math.max(180, this.height - this.topInset - this.bottomInset);
    const minSide = Math.min(availW, availH);
    const ringMargin = minSide < 340 ? 28 : minSide < 480 ? 42 : 44;
    this.scale = Math.max(10, Math.max(48, minSide * 0.5 - ringMargin) / arenaRadius);
  }

  /** Desliza a câmera até o alvo. Retorna `true` enquanto houver movimento. */
  animate(dt: number): boolean {
    const diff = this.targetOffsetX - this.offsetX;
    if (diff === 0) return false;
    this.offsetX =
      Math.abs(diff) > 0.25 ? this.offsetX + diff * Math.min(1, dt * 12) : this.targetOffsetX;
    return true;
  }

  get center(): Point {
    return {
      x: this.width * 0.5 + this.offsetX,
      y: this.topInset + (this.height - this.topInset - this.bottomInset) * 0.5,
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
