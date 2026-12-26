import type { Body, Point, Scene } from '../physics/types';

type Random = () => number;

const MIN_GAP = 0.3;

function randomPoint(maxDistance: number, random: Random): Point {
  const angle = random() * Math.PI * 2;
  // A raiz quadrada distribui os pontos por área, sem concentrar no centro.
  const distance = Math.sqrt(random()) * Math.max(0.2, maxDistance);
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}

/** Sorteia posição e direção de cada esfera, mantendo massa, raio e rapidez. */
export function randomScene(base: Scene, random: Random = Math.random): Scene {
  const placed: Body[] = [];
  for (const body of base.bodies) {
    let point: Point = body;
    for (let attempt = 0; attempt < 400; attempt++) {
      point = randomPoint(base.arenaRadius - body.r - MIN_GAP, random);
      const { x, y } = point;
      if (placed.every((o) => Math.hypot(x - o.x, y - o.y) > body.r + o.r + MIN_GAP)) break;
    }
    const speed = Math.hypot(body.vx, body.vy);
    const angle = random() * Math.PI * 2;
    placed.push({
      ...body,
      ...point,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      spin: 0,
      angle: 0,
    });
  }
  return { ...base, bodies: placed };
}
