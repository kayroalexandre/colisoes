export const formatRadius = (r: number) => `${r.toFixed(3).replace(/0$/, '')} m`;

export const formatMass = (m: number) => `${m.toFixed(1)} kg`;

/** Usa duas casas só quando necessário: 1.0× mas 0.25× */
export function formatTimeScale(scale: number): string {
  const isTenth = Math.abs(scale * 10 - Math.round(scale * 10)) < 1e-6;
  return `${scale.toFixed(isTenth ? 1 : 2)}×`;
}

/** 0.348 → "35%" */
export function percent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}
