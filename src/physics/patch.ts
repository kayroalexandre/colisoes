/**
 * Área de toque pela teoria de contato de Hertz: nenhum contato real é um ponto. As
 * superfícies se achatam, e o tamanho do toque depende das duas curvaturas, das massas
 * e da velocidade normal. Um raspão tem pouca velocidade normal e deixa um toque pequeno.
 */
import type { ContactPatch } from './types';

/** Rigidez efetiva E* (Pa), equivalente a uma borracha firme. */
const STIFFNESS = 2e6;

/** Duas superfícies convexas: as curvaturas se somam e o toque é menor. */
export function sphereCurvatureRadius(r1: number, r2: number): number {
  return (r1 * r2) / (r1 + r2);
}

/** Dentro do círculo, a parede acompanha a curva da esfera e o toque é maior. */
export function wallCurvatureRadius(r: number, arenaRadius: number): number {
  return (r * arenaRadius) / (arenaRadius - r);
}

export function contactPatch(
  curvatureRadius: number,
  effectiveMass: number,
  normalSpeed: number,
): ContactPatch {
  if (normalSpeed <= 0) return { radius: 0, compression: 0, duration: 0 };
  // Toda a energia normal vira deformação: ½·m·v² = (8/15)·E*·√R·δ^(5/2)
  const compression =
    ((15 * effectiveMass * normalSpeed ** 2) / (16 * STIFFNESS * Math.sqrt(curvatureRadius))) **
    0.4;
  return {
    radius: Math.sqrt(curvatureRadius * compression),
    compression,
    duration: (2.94 * compression) / normalSpeed,
  };
}
