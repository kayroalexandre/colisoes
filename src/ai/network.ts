/** Rede neural mínima (perceptron de camadas densas), só com a passagem para a frente. */
export interface Layer {
  /** Uma linha de pesos por neurônio */
  weights: number[][];
  bias: number[];
}

/** Camadas ocultas usam tanh; a última é linear e tem um único neurônio. */
export function forward(layers: readonly Layer[], input: readonly number[]): number {
  let values = input;
  layers.forEach(({ weights, bias }, depth) => {
    const last = depth === layers.length - 1;
    values = weights.map((row, n) => {
      let sum = bias[n] ?? 0;
      for (let i = 0; i < row.length; i++) sum += (row[i] ?? 0) * (values[i] ?? 0);
      return last ? sum : Math.tanh(sum);
    });
  });
  return values[0] ?? 0;
}

/** Transforma notas em probabilidades que somam 1. */
export function softmax(scores: readonly number[]): number[] {
  const top = Math.max(...scores);
  const powers = scores.map((s) => Math.exp(s - top));
  const total = powers.reduce((sum, p) => sum + p, 0);
  return powers.map((p) => p / total);
}
