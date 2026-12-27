import type { Body } from '../physics/types';
import { drawArrow } from './arrow';
import { FONT_SANS, VECTOR_SCALE, vectorsVisible, type RenderContext } from './context';
import { bodyColor } from './palette';

export function drawSpheres(rc: RenderContext): void {
  for (const body of rc.world.bodies) drawSphere(rc, body);
  drawPlayerRing(rc);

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

/** Destaca a esfera de quem joga; o anel se completa conforme o fôlego volta. */
function drawPlayerRing({ ctx, camera, world, match }: RenderContext): void {
  const body = match?.player == null ? undefined : world.find(match.player);
  if (!match || !body) return;
  const stamina = match.stamina.get(body.id) ?? 0;
  const p = camera.toScreen(body.x, body.y);
  const r = Math.max(4.5, body.r * camera.scale) + 6;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + stamina * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSphere({ ctx, camera, world, hover, drag }: RenderContext, body: Body) {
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
  if (r >= 6) {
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

  // No jogo, a contagem fica no placar.
  if (r >= 8 && !world.linesRule) {
    ctx.fillStyle = `rgb(${dark})`;
    ctx.font = `700 ${Math.round(r * 0.78)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(body.id + 1), 0, r * 0.05);
  }
  ctx.restore();
}
