import type { Contact, ContactBody } from '../physics/types';

export const CONTACT_LABEL = {
  ss: 'Esfera 1 ↔ Esfera 2',
  w1: 'Esfera 1 ↔ Parede Circular',
  w2: 'Esfera 2 ↔ Parede Circular',
} as const;

function describe({ index, vnBefore, vnAfter, vtBefore, vtAfter }: ContactBody): string {
  const n = `vn ${vnBefore.toFixed(3)} -> ${vnAfter.toFixed(3)} m/s`;
  const t = `vt ${vtBefore.toFixed(3)} -> ${vtAfter.toFixed(3)} m/s`;
  return `E${index + 1}: ${n} | ${t}`;
}

/** Relatório do contato em texto puro, para colar em anotações. */
export function contactToText(poc: Contact): string {
  return [
    `=== POC #${poc.id} (${CONTACT_LABEL[poc.kind]}) ===`,
    `t = ${poc.time.toFixed(4)} s`,
    `Coordenada POC = (${poc.x.toFixed(4)}, ${poc.y.toFixed(4)}) m`,
    `Vetor Normal unitário n̂ = (${poc.nx.toFixed(4)}, ${poc.ny.toFixed(4)})`,
    `Impulso |J| = ${poc.impulse.toFixed(4)} N·s`,
    `Ângulo com a normal = ${poc.angleDeg.toFixed(2)}°`,
    ...poc.bodies.map(describe),
  ].join('\n');
}
