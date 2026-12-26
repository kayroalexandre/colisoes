import type { Body, Point, Scene } from '../physics/types';

type Random = () => number;

function randomPoint(maxDistance: number, random: Random): Point {
  const angle = random() * Math.PI * 2;
  // A raiz quadrada distribui os pontos por área, sem concentrar no centro.
  const distance = Math.sqrt(random()) * Math.max(0.2, maxDistance);
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}

/** Sorteia posições e velocidades mantendo a arena, as massas e os raios da cena. */
export function randomScene(base: Scene, random: Random = Math.random): Scene {
  const [b1, b2] = base.bodies;
  let p1: Point = { x: -1.5, y: 0 };
  let p2: Point = { x: 1.5, y: 0 };
  for (let attempt = 0; attempt < 220; attempt++) {
    const c1 = randomPoint(base.arenaRadius - b1.r - 0.15, random);
    const c2 = randomPoint(base.arenaRadius - b2.r - 0.15, random);
    if (Math.hypot(c2.x - c1.x, c2.y - c1.y) > b1.r + b2.r + 0.35) {
      p1 = c1;
      p2 = c2;
      break;
    }
  }

  const launch = (body: Body, point: Point): Body => {
    const speed = 1.9 + random() * 3.8;
    const angle = random() * Math.PI * 2;
    return { ...body, ...point, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  };
  return { arenaRadius: base.arenaRadius, bodies: [launch(b1, p1), launch(b2, p2)] };
}
