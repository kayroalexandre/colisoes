/**
 * Detecção contínua de colisão (CCD): em vez de checar sobreposição a cada quadro,
 * resolve a equação quadrática que dá o instante exato do contato.
 */
import type { Body, Line } from './types';

/** Próxima colisão prevista. `b` é nulo quando `a` vai tocar a parede. */
export interface CollisionEvent {
  /** Tempo até o contato (s) */
  t: number;
  a: Body;
  b: Body | null;
}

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

/** Próxima colisão do sistema, ou `null` se nada vai colidir. */
export function findNextCollision(bodies: Body[], arenaRadius: number): CollisionEvent | null {
  let next: CollisionEvent | null = null;
  const consider = (t: number, a: Body, b: Body | null) => {
    if (t < (next?.t ?? Infinity)) next = { t, a, b };
  };
  bodies.forEach((a, i) => {
    for (const b of bodies.slice(i + 1)) consider(timeToSphere(a, b), a, b);
    consider(timeToWall(a, arenaRadius), a, null);
  });
  return next;
}

const CUT_TOLERANCE = 1e-7;
/** Quase sempre bastam poucas. O teto alto cobre quem anda quase paralelo à linha. */
const MAX_CUT_ITERATIONS = 5000;

/**
 * Tempo até a superfície de `body` encostar na linha, limitado a `horizon`.
 *
 * A linha gira e estica, pois segue a esfera dona. Em vez de resolver uma equação de
 * 4º grau, usa avanço conservador: anda sempre um tempo em que, na maior velocidade de
 * aproximação possível, o toque ainda não teria como acontecer. Assim nunca pula um corte.
 */
export function timeToCut(body: Body, line: Line, owner: Body, horizon: number): number {
  // O ponto s da linha (0 na parede, 1 na dona) se move a s·v, daí o máximo nos extremos.
  const maxSpeed = Math.max(
    Math.hypot(body.vx, body.vy),
    Math.hypot(body.vx - owner.vx, body.vy - owner.vy),
  );
  let t = 0;
  for (let i = 0; i < MAX_CUT_ITERATIONS; i++) {
    const px = body.x + body.vx * t - line.x;
    const py = body.y + body.vy * t - line.y;
    const lx = owner.x + owner.vx * t - line.x;
    const ly = owner.y + owner.vy * t - line.y;
    const s = Math.max(0, Math.min(1, (px * lx + py * ly) / (lx * lx + ly * ly)));
    const gap = Math.hypot(px - lx * s, py - ly * s) - body.r;
    if (gap <= CUT_TOLERANCE) return t;
    if (maxSpeed === 0) return Infinity;
    t += gap / maxSpeed;
    if (t > horizon) return Infinity;
  }
  // Distância praticamente constante: a busca recomeça do início do próximo intervalo.
  return Infinity;
}
