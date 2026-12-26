import { drawArrow } from './arrow';
import { BODY_LIGHT_RGB, BODY_RGB, VECTOR_SCALE, type RenderContext } from './context';

const BODY_INDEXES = [0, 1] as const;

export function drawSpheres(rc: RenderContext): void {
  const { ctx, camera, world, settings, effects, running, drag, hover, now } = rc;

  for (const i of BODY_INDEXES) {
    const s = world.bodies[i];
    const p = camera.toScreen(s.x, s.y);
    const rPx = Math.max(4.5, s.r * camera.scale);
    const isHovered = hover?.index === i;
    const isDragged = drag?.index === i;
    const flashAge = (now - effects.flashedAt[i]) / 1000;
    const flashBoost = flashAge < 0.18 ? 1 - flashAge / 0.18 : 0;

    ctx.save();

    // Sombra de contato realista projetada sobre a superfície fosca grafite
    const shX = p.x + rPx * 0.14;
    const shY = p.y + rPx * 0.2;
    const shadow = ctx.createRadialGradient(shX, shY, rPx * 0.12, shX, shY, rPx * 1.18);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.50)');
    shadow.addColorStop(0.62, 'rgba(0, 0, 0, 0.18)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(shX, shY, rPx * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Reflexo de impacto muito sutil apenas no instante da colisão
    if (flashBoost > 0.01) {
      const auraR = rPx * (1.16 + flashBoost * 0.1);
      const aura = ctx.createRadialGradient(p.x, p.y, rPx * 0.78, p.x, p.y, auraR);
      aura.addColorStop(0, `rgba(${BODY_RGB[i]}, ${(flashBoost * 0.08).toFixed(3)})`);
      aura.addColorStop(1, `rgba(${BODY_RGB[i]}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Corpo esférico 3D realista
    const grad = ctx.createRadialGradient(
      p.x - rPx * 0.3,
      p.y - rPx * 0.33,
      rPx * 0.04,
      p.x,
      p.y,
      rPx,
    );
    if (i === 0) {
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(0.22, '#7dd3fc');
      grad.addColorStop(0.56, '#0369a1');
      grad.addColorStop(0.9, '#082f49');
      grad.addColorStop(1, '#062136');
    } else {
      grad.addColorStop(0, '#ffe4e6');
      grad.addColorStop(0.22, '#fda4af');
      grad.addColorStop(0.56, '#be123c');
      grad.addColorStop(0.9, '#4c0519');
      grad.addColorStop(1, '#310410');
    }

    ctx.beginPath();
    ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rebote difuso discreto (cáustica interna)
    const caustic = ctx.createRadialGradient(
      p.x + rPx * 0.36,
      p.y + rPx * 0.36,
      rPx * 0.05,
      p.x + rPx * 0.32,
      p.y + rPx * 0.32,
      rPx * 0.62,
    );
    caustic.addColorStop(0, i === 0 ? 'rgba(186, 230, 253, 0.22)' : 'rgba(254, 205, 211, 0.22)');
    caustic.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = caustic;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    ctx.fill();

    // Reflexo especular de softbox
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(p.x - rPx * 0.31, p.y - rPx * 0.34, rPx * 0.2, rPx * 0.11, -0.68, 0, Math.PI * 2);
    ctx.fill();

    // Borda Fresnel sutil / destaque de foco ou impacto
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    ctx.lineWidth = isDragged || isHovered ? 1.5 : 0.8;
    ctx.strokeStyle =
      flashBoost > 0.1
        ? `rgba(255, 255, 255, ${(0.26 + flashBoost * 0.2).toFixed(3)})`
        : isDragged || isHovered
          ? 'rgba(255, 255, 255, 0.88)'
          : 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    // Rótulo central proporcional ao raio
    if (rPx >= 7.5) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.font = `700 ${Math.max(8, Math.round(rPx * 0.56))}px "Inter Variable", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 3;
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }
    ctx.restore();
  }

  if (!settings.showVectors) return;
  // Vetores de velocidade, sempre acima das duas esferas
  for (const i of BODY_INDEXES) {
    const s = world.bodies[i];
    const isInteracting = hover?.index === i || drag?.index === i;
    const tip = camera.toScreen(s.x + s.vx * VECTOR_SCALE, s.y + s.vy * VECTOR_SCALE);
    drawArrow(rc, camera.toScreen(s.x, s.y), tip, {
      color: `rgba(${BODY_LIGHT_RGB[i]}, 0.76)`,
      withHandle: !running || isInteracting,
      label: isInteracting ? `${Math.hypot(s.vx, s.vy).toFixed(2)} m/s` : null,
      startFade: true,
    });
  }
}
