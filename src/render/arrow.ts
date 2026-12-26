import type { Point } from '../physics/types';
import type { RenderContext } from './context';

export interface ArrowStyle {
  color: string;
  lineWidth?: number;
  dashed?: boolean;
  headSize?: number;
  /** Desenha a alça de arraste na ponta */
  withHandle?: boolean;
  label?: string | null;
  /** Esmaece o início da haste */
  startFade?: boolean;
}

export function drawArrow(
  { ctx, camera }: Pick<RenderContext, 'ctx' | 'camera'>,
  { x: x1, y: y1 }: Point,
  { x: x2, y: y2 }: Point,
  {
    color,
    lineWidth = 1.25,
    dashed = false,
    headSize = 7,
    withHandle = false,
    label = null,
    startFade = false,
  }: ArrowStyle,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const effHead = Math.min(headSize, Math.max(3.8, len * 0.5));
  const halfWing = effHead * 0.44;
  const notchDepth = effHead * 0.72;
  const shaftEndX = x2 - ux * (notchDepth * 0.9);
  const shaftEndY = y2 - uy * (notchDepth * 0.9);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let shaftStyle: string | CanvasGradient = color;
  if (startFade && !dashed) {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.28, color);
    grad.addColorStop(1, color);
    shaftStyle = grad;
  }

  if (!dashed) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.05;
    ctx.lineWidth = lineWidth + 1.0;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(shaftEndX, shaftEndY);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = shaftStyle;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  if (dashed) ctx.setLineDash([4, 4.5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();
  ctx.setLineDash([]);

  const w1x = x2 - ux * effHead + px * halfWing;
  const w1y = y2 - uy * effHead + py * halfWing;
  const w2x = x2 - ux * effHead - px * halfWing;
  const w2y = y2 - uy * effHead - py * halfWing;
  const notchX = x2 - ux * notchDepth;
  const notchY = y2 - uy * notchDepth;

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(w1x, w1y);
  ctx.quadraticCurveTo(notchX, notchY, w2x, w2y);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 0.45;
  ctx.strokeStyle = color;
  ctx.stroke();

  if (withHandle) {
    ctx.beginPath();
    ctx.arc(x2, y2, 8.0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 10, 10, 0.34)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x2, y2, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 16, 16, 0.86)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }

  if (label) {
    ctx.font = '600 10px "JetBrains Mono Variable", monospace';
    const tw = ctx.measureText(label).width;
    const bw = tw + 11;
    const bh = 18;
    const lx = Math.max(bw * 0.5 + 8, Math.min(camera.width - bw * 0.5 - 8, x2 + ux * 18));
    const ly = Math.max(bh * 0.5 + 8, Math.min(camera.height - bh * 0.5 - 8, y2 + uy * 18));
    ctx.fillStyle = 'rgba(16, 16, 16, 0.90)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(lx - bw * 0.5, ly - bh * 0.5, bw, bh, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, lx, ly + 0.5);
  }
  ctx.restore();
}
