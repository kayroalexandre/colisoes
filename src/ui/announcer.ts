/** Avisos curtos da partida: contagem, instruções e viradas. */
import type { Simulator } from '../app/simulator';
import { byId } from './dom';

const VISIBLE_MS = 2600;

export function mountAnnouncer(sim: Simulator): void {
  const el = byId('announcer');
  let timer = 0;
  const announce = (text: string) => {
    clearTimeout(timer);
    el.textContent = text;
    el.classList.toggle('announce-count', /^\d$/.test(text));
    el.classList.remove('announce-in');
    if (!text) return;
    void el.offsetWidth; // reinicia a animação mesmo com textos seguidos
    el.classList.add('announce-in');
    timer = window.setTimeout(() => el.classList.remove('announce-in'), VISIBLE_MS);
  };
  sim.on('announce', announce);
  sim.on('stage', (stage) => {
    if (stage === 'free') announce('Arraste uma esfera para movê-la');
  });
}
