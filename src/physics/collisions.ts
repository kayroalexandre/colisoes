/** Resolução dos contatos com restituição, atrito de Coulomb e rotação. Altera as esferas. */
import { contactPatch, sphereCurvatureRadius, wallCurvatureRadius } from './patch';
import type { Body, Contact, ContactBody, Material } from './types';

/** Contato ainda sem identificação e instante, que são atribuídos pelo `World`. */
export type RawContact = Omit<Contact, 'id' | 'time'>;

/** Momento de inércia de uma esfera maciça (kg·m²) */
export function inertia(body: Body): number {
  return 0.4 * body.m * body.r * body.r;
}

/**
 * O atrito tenta zerar o deslizamento entre as superfícies, mas não passa de μ·J.
 * Numa esfera maciça, a rotação deixa a massa tangencial em 2/7 da massa normal.
 */
function frictionImpulse(slip: number, mass: number, normalImpulse: number, mu: number): number {
  const limit = mu * normalImpulse;
  return Math.max(-limit, Math.min(limit, (-slip * mass * 2) / 7));
}

/** Abaixo de SOFT a batida não perde energia; a partir de FULL vale a elasticidade do material (m/s). */
const SOFT_IMPACT = 0.03;
const FULL_IMPACT = 0.3;

/**
 * Em materiais reais, batidas muito leves quase não perdem energia. Isso também impede que
 * uma esfera rente à parede faça infinitos microtoques num tempo finito.
 */
export function effectiveRestitution(restitution: number, normalSpeed: number): number {
  const strength = (normalSpeed - SOFT_IMPACT) / (FULL_IMPACT - SOFT_IMPACT);
  return 1 - (1 - restitution) * Math.max(0, Math.min(1, strength));
}

function contactAngleDeg(normalSpeed: number, tangentSpeed: number): number {
  return (Math.atan2(Math.abs(tangentSpeed), Math.abs(normalSpeed)) * 180) / Math.PI;
}

function describe(before: Body, after: Body, nx: number, ny: number): ContactBody {
  return {
    id: after.id,
    center: { x: after.x, y: after.y },
    before: { vx: before.vx, vy: before.vy },
    after: { vx: after.vx, vy: after.vy },
    vnBefore: before.vx * nx + before.vy * ny,
    vnAfter: after.vx * nx + after.vy * ny,
    vtBefore: before.vy * nx - before.vx * ny,
    vtAfter: after.vy * nx - after.vx * ny,
    spinBefore: before.spin,
    spinAfter: after.spin,
  };
}

/** Contato com a parede circular, parada ou avançando. A normal aponta do centro para fora. */
export function resolveWall(
  body: Body,
  arenaRadius: number,
  { restitution, friction }: Material,
  wallSpeed = 0,
): RawContact | null {
  const dist = Math.hypot(body.x, body.y);
  if (dist < 1e-14) return null;
  const nx = body.x / dist;
  const ny = body.y / dist;
  const tx = -ny;
  const ty = nx;

  // Projeta na superfície interna para impedir qualquer escape numérico.
  const limit = arenaRadius - body.r;
  if (dist > limit) {
    body.x = nx * limit;
    body.y = ny * limit;
  }

  const before = { ...body };
  // Rapidez de aproximação: a da esfera mais a da parede vindo ao encontro dela.
  const vn = body.vx * nx + body.vy * ny + wallSpeed;
  const vt = body.vx * tx + body.vy * ty;
  if (vn <= 0) return null;

  const jn = (1 + effectiveRestitution(restitution, vn)) * body.m * vn;
  const jt = frictionImpulse(vt + body.spin * body.r, body.m, jn, friction);
  body.vx += (jt * tx - jn * nx) / body.m;
  body.vy += (jt * ty - jn * ny) / body.m;
  body.spin += (body.r * jt) / inertia(body);

  return {
    kind: 'wall',
    x: nx * arenaRadius,
    y: ny * arenaRadius,
    nx,
    ny,
    tx,
    ty,
    impulse: jn,
    frictionImpulse: Math.abs(jt),
    angleDeg: contactAngleDeg(vn, vt),
    patch: contactPatch(wallCurvatureRadius(body.r, arenaRadius), body.m, vn),
    bodies: [describe(before, body, nx, ny)],
  };
}

/** Contato entre esferas. A normal aponta de `b1` para `b2`. */
export function resolveSpheres(
  b1: Body,
  b2: Body,
  { restitution, friction }: Material,
): RawContact | null {
  const dx = b2.x - b1.x;
  const dy = b2.y - b1.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 1e-14 ? dx / dist : 1;
  const ny = dist > 1e-14 ? dy / dist : 0;
  const tx = -ny;
  const ty = nx;

  // Separação ponderada pelo inverso da massa: preserva o centro de massa.
  const overlap = b1.r + b2.r - dist;
  if (overlap > 0) {
    const total = b1.m + b2.m;
    b1.x -= nx * overlap * (b2.m / total);
    b1.y -= ny * overlap * (b2.m / total);
    b2.x += nx * overlap * (b1.m / total);
    b2.y += ny * overlap * (b1.m / total);
  }

  const before1 = { ...b1 };
  const before2 = { ...b2 };
  const dvx = b2.vx - b1.vx;
  const dvy = b2.vy - b1.vy;
  const relN = dvx * nx + dvy * ny;
  const relT = dvx * tx + dvy * ty;
  if (relN >= 0) return null;

  const mass = (b1.m * b2.m) / (b1.m + b2.m);
  const jn = -(1 + effectiveRestitution(restitution, -relN)) * mass * relN;
  const jt = frictionImpulse(relT - b1.spin * b1.r - b2.spin * b2.r, mass, jn, friction);
  const jx = jn * nx + jt * tx;
  const jy = jn * ny + jt * ty;
  b1.vx -= jx / b1.m;
  b1.vy -= jy / b1.m;
  b2.vx += jx / b2.m;
  b2.vy += jy / b2.m;
  b1.spin -= (b1.r * jt) / inertia(b1);
  b2.spin -= (b2.r * jt) / inertia(b2);

  return {
    kind: 'spheres',
    x: b1.x + nx * b1.r,
    y: b1.y + ny * b1.r,
    nx,
    ny,
    tx,
    ty,
    impulse: jn,
    frictionImpulse: Math.abs(jt),
    angleDeg: contactAngleDeg(relN, relT),
    patch: contactPatch(sphereCurvatureRadius(b1.r, b2.r), mass, -relN),
    bodies: [describe(before1, b1, nx, ny), describe(before2, b2, nx, ny)],
  };
}
