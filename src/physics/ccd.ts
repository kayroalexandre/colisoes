/**
 * Detecção contínua de colisão (CCD): em vez de checar sobreposição a cada quadro,
 * resolve a equação quadrática que dá o instante exato do contato.
 */
import type { Body, BodyPair, CollisionEvent } from './types';

/** Tolerância aplicada às distâncias ao quadrado (m²). */
const EPS_DIST = 1e-10;
const EPS_VEL = 1e-12;
const MIN_SPEED_SQ = 1e-16;

/**
 * Tempo até a esfera tocar a parede circular.
 * ‖p + t·v‖² = (R − r)²  →  a·t² + 2b·t + c = 0
 * Para b ≥ 0 usa a forma de Citardauq, livre de cancelamento catastrófico.
 */
export function timeToWall(body: Body, arenaRadius: number): number {
  const limit = arenaRadius - body.r;
  const a = body.vx * body.vx + body.vy * body.vy;
  if (a < MIN_SPEED_SQ) return Infinity;

  const b = body.x * body.vx + body.y * body.vy;
  const c = body.x * body.x + body.y * body.y - limit * limit;

  // Encostada na parede e saindo: o contato é agora.
  if (c >= -EPS_DIST && b > EPS_VEL) return 0;

  const root = Math.sqrt(Math.max(0, b * b - a * c));
  // Encostada e voltando para dentro (b < 0) também cai aqui: a raiz positiva é o
  // próximo contato, que em trajetórias rasantes pode ocorrer no mesmo quadro.
  const t = b > 0 ? -c / (b + root) : (-b + root) / a;
  return Math.max(0, t);
}

/**
 * Tempo até as duas esferas se tocarem.
 * ‖Δp + t·Δv‖² = (r₁ + r₂)²
 */
export function timeToSphere(b1: Body, b2: Body): number {
  const dx = b2.x - b1.x;
  const dy = b2.y - b1.y;
  const dvx = b2.vx - b1.vx;
  const dvy = b2.vy - b1.vy;

  const a = dvx * dvx + dvy * dvy;
  if (a < MIN_SPEED_SQ) return Infinity;

  const b = dx * dvx + dy * dvy;
  if (b >= -EPS_VEL) return Infinity; // afastando-se

  const reach = b1.r + b2.r;
  const c = dx * dx + dy * dy - reach * reach;
  if (c <= EPS_DIST) return 0;

  const disc = b * b - a * c;
  if (disc < 0) return Infinity;
  return c / (-b + Math.sqrt(disc));
}

/** Próximo contato do sistema, ou `null` se nada vai colidir. */
export function findNextEvent(bodies: BodyPair, arenaRadius: number): CollisionEvent | null {
  let next: CollisionEvent = { kind: 'ss', t: timeToSphere(bodies[0], bodies[1]) };
  const t1 = timeToWall(bodies[0], arenaRadius);
  if (t1 < next.t) next = { kind: 'w1', t: t1 };
  const t2 = timeToWall(bodies[1], arenaRadius);
  if (t2 < next.t) next = { kind: 'w2', t: t2 };
  return Number.isFinite(next.t) ? next : null;
}
