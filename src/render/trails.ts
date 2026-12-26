import type { RenderContext } from './context';
import { bodyColor } from './palette';

const BANDS = 10;

/** Rastro que afina e some, desenhado em faixas de opacidade crescente. */
export function drawTrails({ ctx, camera, settings, trails, world }: RenderContext): void {
  if (!settings.showTrails) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const body of world.bodies) {
    const points = trails.get(body.id) ?? [];
    const segments = points.length - 1;
    const bands = Math.min(BANDS, segments);
    for (let band = 0; band < bands; band++) {
      const from = Math.floor((band * segments) / bands);
      const to = Math.floor(((band + 1) * segments) / bands);
      const ratio = (band + 1) / bands;
      ctx.beginPath();
      for (const point of points.slice(from, to + 1)) {
        const p = camera.toScreen(point.x, point.y);
        ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = `rgba(${bodyColor(body.id).base}, ${(ratio * ratio * 0.3).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, body.r * camera.scale * 0.55 * ratio);
      ctx.stroke();
    }
  }
  ctx.restore();
}
