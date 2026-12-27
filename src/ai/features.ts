/** O que a rede enxerga de cada esfera: a situação dela descrita em poucos números. */
import { timeToWall } from '../physics/ccd';
import type { Body, Line, Point } from '../physics/types';
import type { World } from '../physics/world';

export const FEATURE_COUNT = 14;

const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  return cross(a, b, c) > 0 !== cross(a, b, d) > 0 && cross(c, d, a) > 0 !== cross(c, d, b) > 0;
}

/** Uma lista de medidas por esfera em jogo, na ordem de `world.bodies`. */
export function describeBodies(world: World): number[][] {
  const { bodies, arenaRadius } = world;
  const linesOf = new Map<number, Line[]>(bodies.map((b) => [b.id, []]));
  for (const line of world.lines) linesOf.get(line.owner)?.push(line);

  // Onde cada esfera vai bater na parede se seguir reto
  const wallTime = bodies.map((b) => Math.min(6, timeToWall(b, arenaRadius)));
  const path = bodies.map((b, i): Point => {
    const t = wallTime[i] ?? 0;
    return { x: b.x + b.vx * t, y: b.y + b.vy * t };
  });
  /** Linhas de `owner` no caminho da esfera `i` até a parede */
  const inTheWay = (i: number, owner: Body) => {
    const from = bodies[i];
    const to = path[i];
    if (!from || !to) return 0;
    let count = 0;
    for (const line of linesOf.get(owner.id) ?? [])
      if (segmentsCross(from, to, line, owner)) count++;
    return count;
  };
  const threat = bodies.map((_, i) => bodies.map((o, k) => (k === i ? 0 : inTheWay(i, o))));
  const total = Math.max(1, world.lines.length);

  return bodies.map((b, i) => {
    const own = linesOf.get(b.id) ?? [];
    const count = own.length;
    const lengths = own.reduce((sum, l) => sum + Math.hypot(l.x - b.x, l.y - b.y), 0);
    const incoming = threat.reduce((sum, row) => sum + (row[i] ?? 0), 0);
    const outgoing = (threat[i] ?? []).reduce((sum, n) => sum + n, 0);
    const distance = Math.hypot(b.x, b.y);
    const outward = distance > 1e-9 ? (b.x * b.vx + b.y * b.vy) / distance : 0;
    let nearest = Infinity;
    for (const o of bodies) {
      if (o !== b) nearest = Math.min(nearest, Math.hypot(o.x - b.x, o.y - b.y) - o.r - b.r);
    }
    return [
      b.r * 2.5 - 0.9,
      Math.hypot(b.vx, b.vy) / 5 - 0.8,
      Math.log1p(count) / 2 - 1,
      count / total,
      count === 0 ? 1 : 0,
      Math.min(1, incoming / Math.max(1, count)),
      Math.log1p(incoming) / 2,
      Math.log1p(outgoing) / 2,
      count > 0 ? lengths / count / arenaRadius : 0,
      distance / arenaRadius,
      outward / 5,
      (wallTime[i] ?? 0) / 3,
      Math.min(nearest, 6) / 3,
      bodies.length / 6,
    ];
  });
}
