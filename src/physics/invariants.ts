import { inertia } from './collisions';
import type { Body } from './types';

/** Energia cinética total (J), somando translação e rotação */
export function kineticEnergy(bodies: Body[]): number {
  return bodies.reduce(
    (sum, b) => sum + 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy) + 0.5 * inertia(b) * b.spin * b.spin,
    0,
  );
}

/** Momento angular em relação ao centro do círculo (kg·m²/s), somando órbita e rotação */
export function angularMomentum(bodies: Body[]): number {
  return bodies.reduce((sum, b) => sum + b.m * (b.x * b.vy - b.y * b.vx) + inertia(b) * b.spin, 0);
}

/** Momento linear total (kg·m/s) */
export function linearMomentum(bodies: Body[]): { px: number; py: number } {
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
