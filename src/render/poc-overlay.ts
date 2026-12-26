import type { Point } from '../physics/types';
import { drawArrow } from './arrow';
import { FONT_SANS, VECTOR_SCALE, type RenderContext } from './context';
import { bodyColor } from './palette';

/** Prévia pontilhada do trajeto até a próxima colisão, enquanto o usuário arrasta. */
export function drawAimLine({ ctx, camera, world, drag }: RenderContext): void {
  if (!drag) return;
  const next = world.nextCollision();
  if (!next || next.t > 20) return;

  ctx.save();
  ctx.setLineDash([3, 5]);
  ctx.lineWidth = 1;
  for (const body of next.b ? [next.a, next.b] : [next.a]) {
    const start = camera.toScreen(body.x, body.y);
    const end = camera.toScreen(body.x + body.vx * next.t, body.y + body.vy * next.t);
    ctx.strokeStyle = `rgba(${bodyColor(body.id).base}, 0.5)`;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(end.x, end.y, body.r * camera.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Com a simulação parada, mostra os eixos do contato e as velocidades de antes. */
export function drawPocOverlay(rc: RenderContext): void {
  const { ctx, camera, settings, running, winner, selectedPoc: poc } = rc;
  if (!poc || running || winner) return;

  if (settings.showGhosts) {
    for (const { id, center, before } of poc.bodies) {
      const tip = camera.toScreen(
        center.x + before.vx * VECTOR_SCALE,
        center.y + before.vy * VECTOR_SCALE,
      );
      drawArrow(rc, camera.toScreen(center.x, center.y), tip, {
        color: `rgba(${bodyColor(id).light}, 0.35)`,
        lineWidth: 1,
        dashed: true,
        headSize: 5.5,
      });
    }
  }
  if (!settings.showPocAxes) return;

  const axis = (dx: number, dy: number, length: number, alpha: number, label: string) => {
    const at = (k: number): Point => camera.toScreen(poc.x + dx * k, poc.y + dy * k);
    const [a, b, text] = [at(-length), at(length), at(length + 0.18)];
    const fade = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    fade.addColorStop(0, 'rgba(255, 255, 255, 0)');
    fade.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
    fade.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.4})`);
    ctx.strokeStyle = fade;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillText(label, text.x, text.y);
  };

  ctx.save();
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.font = `600 10px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  axis(poc.nx, poc.ny, poc.kind === 'wall' ? 0.6 : 1.2, 0.75, 'n̂');
  axis(poc.tx, poc.ty, 1, 0.45, 't̂');
  ctx.setLineDash([]);
  ctx.fillStyle = '#fff';
  const p = camera.toScreen(poc.x, poc.y);
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
