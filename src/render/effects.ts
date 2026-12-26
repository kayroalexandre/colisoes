import type { CollisionKind, Contact } from '../physics/types';
import { BODY_RGB, CONTACT_RGB, type RenderContext } from './context';

/** Ciclo de vida das marcas de toque (s) */
const ORB_FADE_IN = 0.1;
const ORB_HOLD = 3;
const ORB_FADE_OUT = 2.5;
const ORB_LIFE = ORB_HOLD + ORB_FADE_OUT;
const MAX_ORBS = 80;
const FLASH_MS = 180;

interface Orb {
  kind: CollisionKind;
  x: number;
  y: number;
  color: string;
  bornAt: number;
  radiusScale: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

/** Efeitos decorativos dos impactos. Não interferem na física. */
export class Effects {
  orbs: Orb[] = [];
  sparks: Spark[] = [];
  flashedAt: [number, number] = [-Infinity, -Infinity];

  spawn(contact: Contact, now: number): void {
    const isSpheres = contact.kind === 'ss';
    const color = isSpheres ? CONTACT_RGB : BODY_RGB[contact.kind === 'w1' ? 0 : 1];
    for (const { index } of contact.bodies) this.flashedAt[index] = now;

    this.orbs.push({
      kind: contact.kind,
      x: contact.x,
      y: contact.y,
      color,
      bornAt: now,
      radiusScale: Math.min(1.22, 0.86 + contact.impulse / 30),
    });
    if (this.orbs.length > MAX_ORBS) this.orbs.shift();

    const speedScale = isSpheres
      ? Math.min(1.05, 0.48 + contact.impulse / 24)
      : Math.min(0.95, 0.42 + contact.impulse / 24);
    for (let i = 0; i < (isSpheres ? 3 : 2); i++) {
      const spread = (Math.random() - 0.5) * 0.54;
      const side = Math.random() > 0.5 ? 1 : -1;
      const speed = (0.3 + Math.random() * 0.65) * speedScale;
      this.sparks.push({
        x: contact.x,
        y: contact.y,
        vx: (contact.tx * side + contact.nx * spread) * speed,
        vy: (contact.ty * side + contact.ny * spread) * speed,
        life: 0,
        maxLife: 0.16 + Math.random() * 0.14,
        size: 0.65 + Math.random() * 0.75,
        color: `rgb(${color})`,
      });
    }
  }

  /** Envelhece os efeitos. Retorna `true` enquanto houver algo a animar. */
  update(dt: number, now: number): boolean {
    const hadEffects = this.orbs.length > 0 || this.sparks.length > 0;
    this.orbs = this.orbs.filter((orb) => (now - orb.bornAt) / 1000 < ORB_LIFE);
    for (const sp of this.sparks) {
      sp.life += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
    }
    this.sparks = this.sparks.filter((sp) => sp.life < sp.maxLife);
    return hadEffects || now - Math.max(...this.flashedAt) < FLASH_MS + 50;
  }

  clear(): void {
    this.orbs = [];
    this.sparks = [];
  }
}

/** Marcas de toque desfocadas: ficam 3 s e somem em 2,5 s, cada uma no seu tempo. */
export function drawOrbs({ ctx, camera, settings, effects, now }: RenderContext): void {
  if (!settings.showTouchMarks) return;

  ctx.save();
  for (const orb of effects.orbs) {
    const age = (now - orb.bornAt) / 1000;

    // Ciclo de opacidade independente de cada toque
    let lifeAlpha = 1;
    if (age < ORB_FADE_IN) {
      lifeAlpha = Math.max(0, age / ORB_FADE_IN);
    } else if (age > ORB_HOLD) {
      const fadeT = Math.min(1, (age - ORB_HOLD) / ORB_FADE_OUT);
      lifeAlpha = Math.pow(1 - fadeT, 1.85);
    }

    if (lifeAlpha <= 0.004) continue;

    // Leve pulso orgânico nos primeiros 0.25 s, totalmente sem contorno
    const touchPulse = age < 0.25 ? Math.pow(1 - age / 0.25, 2) : 0;
    const p = camera.toScreen(orb.x, orb.y);
    const isSS = orb.kind === 'ss';
    const baseRadius = isSS
      ? Math.max(10, Math.min(17, camera.scale * 0.28 * orb.radiusScale))
      : Math.max(8.5, Math.min(13.5, camera.scale * 0.22 * orb.radiusScale));
    const outerR = baseRadius + touchPulse * 2.2;
    const peakAlpha = ((isSS ? 0.3 : 0.25) + touchPulse * 0.14) * lifeAlpha;

    // Gradiente radial gaussiano de múltiplos stops (efeito blur real e suave)
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, outerR);
    grad.addColorStop(0.0, `rgba(${orb.color}, ${peakAlpha.toFixed(4)})`);
    grad.addColorStop(0.2, `rgba(${orb.color}, ${(peakAlpha * 0.64).toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(${orb.color}, ${(peakAlpha * 0.26).toFixed(4)})`);
    grad.addColorStop(0.74, `rgba(${orb.color}, ${(peakAlpha * 0.07).toFixed(4)})`);
    grad.addColorStop(1.0, `rgba(${orb.color}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSparks({ ctx, camera, effects }: RenderContext): void {
  ctx.save();
  for (const sp of effects.sparks) {
    const p = camera.toScreen(sp.x, sp.y);
    const ratio = 1 - sp.life / sp.maxLife;
    ctx.globalAlpha = ratio * 0.22;
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.45, sp.size * ratio), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
