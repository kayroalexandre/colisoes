/** Linhas presas entre a parede e as esferas, e as pontas soltas das que foram cortadas. */
import type { Point } from '../physics/types';
import type { RenderContext } from './context';
import { SEVER_MS } from './effects';
import { bodyColor } from './palette';

const VIBRATION_MS = 380;

export function drawLines({ ctx, camera, world, effects, now }: RenderContext): void {
  ctx.save();
  ctx.lineCap = 'round';

  // Na largada protegida as linhas aparecem tracejadas: ainda não podem ser cortadas.
  if (world.shielded) ctx.setLineDash([5, 5]);
  for (const line of world.lines) {
    const owner = world.find(line.owner);
    if (!owner) continue;
    const color = bodyColor(owner.id).base;
    const from = camera.toScreen(line.x, line.y);
    const to = camera.toScreen(owner.x, owner.y);

    const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
    gradient.addColorStop(0, `rgba(${color}, 0.3)`);
    gradient.addColorStop(1, `rgba(${color}, 0.85)`);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.2;

    // Recém-presa, a linha vibra como uma corda dedilhada. É só visual: o corte usa a reta.
    const age = now - (effects.lineBornAt.get(line.id) ?? -Infinity);
    const swing = age < VIBRATION_MS ? 5 * (1 - age / VIBRATION_MS) ** 2 * Math.sin(age / 14) : 0;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(
      (from.x + to.x) / 2 - ((to.y - from.y) / length) * swing,
      (from.y + to.y) / 2 + ((to.x - from.x) / length) * swing,
      to.x,
      to.y,
    );
    ctx.stroke();

    ctx.fillStyle = `rgba(${color}, 0.95)`;
    ctx.beginPath();
    ctx.arc(from.x, from.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.setLineDash([]);

  // Cada metade da linha cortada recolhe para a própria ponta.
  for (const cut of effects.severed) {
    const progress = Math.min(1, (now - cut.bornAt) / SEVER_MS);
    const eased = 1 - (1 - progress) ** 3;
    const color = bodyColor(cut.owner).base;
    const at = camera.toScreen(cut.at.x, cut.at.y);
    const owner = world.find(cut.owner);
    const ends: Point[] = [cut.anchor, owner ?? cut.ownerCenter];
    ctx.strokeStyle = `rgba(${color}, ${(0.8 * (1 - progress)).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    for (const end of ends) {
      const p = camera.toScreen(end.x, end.y);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(at.x + (p.x - at.x) * eased, at.y + (p.y - at.y) * eased);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * (1 - progress)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 1 + 2.5 * (1 - progress), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
