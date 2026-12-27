import type { RenderContext } from './context';
import { bodyColor } from './palette';

/** Mostra a atração: ondas que se fecham no ponto tocado e um brilho no lado puxado. */
export function drawPulls({ ctx, camera, world, match, now }: RenderContext): void {
  if (!match) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [id, direction] of match.pulls) {
    const body = world.find(id);
    if (!body) continue;
    const mine = id === match.player;
    const { light } = bodyColor(id);
    const p = camera.toScreen(body.x, body.y);
    const r = Math.max(4.5, body.r * camera.scale) + (mine ? 12 : 4);
    const angle = Math.atan2(-direction.y, direction.x);
    ctx.strokeStyle = `rgba(${light}, ${mine ? 0.9 : 0.4})`;
    ctx.lineWidth = mine ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, angle - 0.55, angle + 0.55);
    ctx.stroke();

    if (!mine || !match.target) continue;
    const t = camera.toScreen(match.target.x, match.target.y);
    ctx.setLineDash([2, 7]);
    ctx.lineDashOffset = -now / 24;
    ctx.strokeStyle = `rgba(${light}, 0.4)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const phase of [0, 0.5]) {
      const wave = (now / 900 + phase) % 1;
      ctx.strokeStyle = `rgba(${light}, ${(0.6 * wave).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 34 * (1 - wave) + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
