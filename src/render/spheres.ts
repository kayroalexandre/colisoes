import type { Body } from '../physics/types';
import { drawArrow } from './arrow';
import { FONT_SANS, VECTOR_SCALE, vectorsVisible, type RenderContext } from './context';
import { bodyColor } from './palette';

export function drawSpheres(rc: RenderContext): void {
  for (const body of rc.world.bodies) drawSphere(rc, body);

  for (const body of rc.world.bodies) {
    const active = rc.hover?.id === body.id || rc.drag?.id === body.id;
    if (!vectorsVisible(rc) && !active) continue;
    const tip = rc.camera.toScreen(
      body.x + body.vx * VECTOR_SCALE,
      body.y + body.vy * VECTOR_SCALE,
    );
    drawArrow(rc, rc.camera.toScreen(body.x, body.y), tip, {
      color: `rgba(${bodyColor(body.id).light}, 0.8)`,
      withHandle: !rc.running || active,
      label: active ? `${Math.hypot(body.vx, body.vy).toFixed(2)} m/s` : null,
      startFade: true,
    });
  }
}

function drawSphere({ ctx, camera, world, effects, hover, drag, now }: RenderContext, body: Body) {
  const { base, light, dark } = bodyColor(body.id);
  const p = camera.toScreen(body.x, body.y);
  const r = Math.max(4.5, body.r * camera.scale);
  const active = hover?.id === body.id || drag?.id === body.id;

  ctx.save();
  ctx.translate(p.x, p.y);

  const shadow = ctx.createRadialGradient(0, r * 0.3, r * 0.5, 0, r * 0.3, r * 1.4);
  shadow.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, r * 0.3, r * 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const squash = effects.squashOf(body.id, now);
  if (squash) {
    // Achata na direção do toque e alarga na outra, sem descolar do ponto de contato.
    const angle = -Math.atan2(squash.ny, squash.nx);
    ctx.rotate(angle);
    ctx.translate(r * squash.amount, 0);
    ctx.scale(1 - squash.amount, 1 + squash.amount * 0.5);
    ctx.rotate(-angle);
  }

  const shade = ctx.createRadialGradient(-r * 0.3, -r * 0.42, 0, 0, 0, r);
  shade.addColorStop(0, `rgb(${light})`);
  shade.addColorStop(0.4, `rgb(${base})`);
  shade.addColorStop(1, `rgb(${dark})`);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Luz de recorte na borda
  ctx.strokeStyle = active ? 'rgba(255, 255, 255, 0.9)' : `rgba(${light}, 0.35)`;
  ctx.lineWidth = active ? 1.6 : 1;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Ponto na superfície que gira junto: torna a rotação visível
  if (r >= 10) {
    ctx.fillStyle = `rgba(${dark}, 0.75)`;
    ctx.beginPath();
    ctx.arc(
      Math.cos(body.angle) * r * 0.74,
      -Math.sin(body.angle) * r * 0.74,
      Math.max(1.2, r * 0.085),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();

  if (r >= 8) {
    const label = world.linesRule ? world.lineCount(body.id) : body.id + 1;
    ctx.fillStyle = `rgb(${dark})`;
    ctx.font = `700 ${Math.round(r * 0.78)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label), 0, r * 0.05);
  }
  ctx.restore();
}
