import { contactLabel } from '../app/simulator';
import type { Contact, ContactBody } from '../physics/types';

export function impactStyle(angleDeg: number): string {
  if (angleDeg < 15) return 'de frente';
  return angleDeg < 60 ? 'oblíquo' : 'de raspão';
}

function describe(b: ContactBody): string {
  const pair = (before: number, after: number) => `${before.toFixed(3)} -> ${after.toFixed(3)}`;
  return [
    `E${b.id + 1}: vn ${pair(b.vnBefore, b.vnAfter)} m/s`,
    `vt ${pair(b.vtBefore, b.vtAfter)} m/s`,
    `giro ${pair(b.spinBefore, b.spinAfter)} rad/s`,
  ].join(' | ');
}

/** Relatório do contato em texto puro, para colar em anotações. */
export function contactToText(poc: Contact): string {
  const { radius, compression, duration } = poc.patch;
  return [
    `=== POC #${poc.id} (${contactLabel(poc)}) ===`,
    `t = ${poc.time.toFixed(4)} s`,
    `Coordenada POC = (${poc.x.toFixed(4)}, ${poc.y.toFixed(4)}) m`,
    `Vetor Normal unitário n̂ = (${poc.nx.toFixed(4)}, ${poc.ny.toFixed(4)})`,
    `Impulso normal = ${poc.impulse.toFixed(4)} N·s | atrito = ${poc.frictionImpulse.toFixed(4)} N·s`,
    `Ângulo com a normal = ${poc.angleDeg.toFixed(2)}° (${impactStyle(poc.angleDeg)})`,
    `Área de toque = ${(Math.PI * radius ** 2 * 1e4).toFixed(2)} cm² | compressão = ${(compression * 1000).toFixed(2)} mm | duração = ${(duration * 1000).toFixed(2)} ms`,
    ...poc.bodies.map(describe),
  ].join('\n');
}
