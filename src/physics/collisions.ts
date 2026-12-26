/** Resolução elástica (e = 1) dos contatos. Altera as esferas recebidas. */
import type { Body, BodyIndex, BodyPair, Contact, ContactBody, Velocity } from './types';

/** Contato ainda sem identificação e instante, que são atribuídos pelo `World`. */
export type RawContact = Omit<Contact, 'id' | 'time'>;

function contactAngleDeg(normalSpeed: number, speed: number): number {
  if (speed <= 1e-12) return 0;
  return (Math.acos(Math.min(1, Math.abs(normalSpeed) / speed)) * 180) / Math.PI;
}

function describeBody(
  index: BodyIndex,
  body: Body,
  before: Velocity,
  nx: number,
  ny: number,
): ContactBody {
  const tx = -ny;
  const ty = nx;
  return {
    index,
    center: { x: body.x, y: body.y },
    before,
    after: { vx: body.vx, vy: body.vy },
    vnBefore: before.vx * nx + before.vy * ny,
    vnAfter: body.vx * nx + body.vy * ny,
    vtBefore: before.vx * tx + before.vy * ty,
    vtAfter: body.vx * tx + body.vy * ty,
  };
}

/** Reflexão na parede: v′ = v − 2(v·n̂)n̂ */
export function resolveWall(body: Body, index: BodyIndex, arenaRadius: number): RawContact | null {
  const dist = Math.hypot(body.x, body.y);
  if (dist < 1e-14) return null;
  const nx = body.x / dist;
  const ny = body.y / dist;

  // Projeta na superfície interna para impedir qualquer escape numérico.
  const limit = arenaRadius - body.r;
  if (dist > limit) {
    body.x = nx * limit;
    body.y = ny * limit;
  }

  const before = { vx: body.vx, vy: body.vy };
  const vn = before.vx * nx + before.vy * ny;
  if (vn <= 0) return null;

  body.vx = before.vx - 2 * vn * nx;
  body.vy = before.vy - 2 * vn * ny;

  return {
    kind: index === 0 ? 'w1' : 'w2',
    x: nx * arenaRadius,
    y: ny * arenaRadius,
    nx,
    ny,
    tx: -ny,
    ty: nx,
    impulse: 2 * body.m * vn,
    angleDeg: contactAngleDeg(vn, Math.hypot(before.vx, before.vy)),
    bodies: [describeBody(index, body, before, nx, ny)],
  };
}

/** Colisão entre esferas: J = −2μ(Δv·n̂), com μ = m₁m₂/(m₁+m₂) */
export function resolveSpheres([b1, b2]: BodyPair): RawContact | null {
  const dx = b2.x - b1.x;
  const dy = b2.y - b1.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 1e-14 ? dx / dist : 1;
  const ny = dist > 1e-14 ? dy / dist : 0;

  // Separação ponderada pelo inverso da massa: preserva o centro de massa.
  const overlap = b1.r + b2.r - dist;
  if (overlap > 0) {
    const total = b1.m + b2.m;
    b1.x -= nx * overlap * (b2.m / total);
    b1.y -= ny * overlap * (b2.m / total);
    b2.x += nx * overlap * (b1.m / total);
    b2.y += ny * overlap * (b1.m / total);
  }

  const before1 = { vx: b1.vx, vy: b1.vy };
  const before2 = { vx: b2.vx, vy: b2.vy };
  const dvx = before2.vx - before1.vx;
  const dvy = before2.vy - before1.vy;
  const relN = dvx * nx + dvy * ny;
  if (relN >= 0) return null;

  const reducedMass = (b1.m * b2.m) / (b1.m + b2.m);
  const j = -2 * reducedMass * relN;
  b1.vx -= (j / b1.m) * nx;
  b1.vy -= (j / b1.m) * ny;
  b2.vx += (j / b2.m) * nx;
  b2.vy += (j / b2.m) * ny;

  return {
    kind: 'ss',
    x: b1.x + nx * b1.r,
    y: b1.y + ny * b1.r,
    nx,
    ny,
    tx: -ny,
    ty: nx,
    impulse: j,
    angleDeg: contactAngleDeg(relN, Math.hypot(dvx, dvy)),
    bodies: [describeBody(0, b1, before1, nx, ny), describeBody(1, b2, before2, nx, ny)],
  };
}
