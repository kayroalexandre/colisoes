import type { BodyPair } from './types';

/** Energia cinética total (J) */
export function kineticEnergy(bodies: BodyPair): number {
  return bodies.reduce((sum, b) => sum + 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy), 0);
}

/** Momento angular em relação ao centro do círculo (kg·m²/s) */
export function angularMomentum(bodies: BodyPair): number {
  return bodies.reduce((sum, b) => sum + b.m * (b.x * b.vy - b.y * b.vx), 0);
}

/** Momento linear total (kg·m/s) */
export function linearMomentum(bodies: BodyPair): { px: number; py: number } {
  return {
    px: bodies.reduce((sum, b) => sum + b.m * b.vx, 0),
    py: bodies.reduce((sum, b) => sum + b.m * b.vy, 0),
  };
}

/** Desvio percentual em relação à referência. Zero quando a referência é nula. */
export function relativeErrorPct(value: number, reference: number): number {
  const base = Math.abs(reference);
  return base > 1e-12 ? (Math.abs(value - reference) / base) * 100 : 0;
}
