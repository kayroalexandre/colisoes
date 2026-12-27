/** Placar da partida: linhas de cada esfera e a chance de vitória estimada pela rede neural. */
import type { Simulator } from '../app/simulator';
import { bodyColor } from '../render/palette';
import { byId } from './dom';
import { percent } from './format';

interface Chip {
  el: HTMLElement;
  lines: HTMLElement;
  chance: HTMLElement;
}

export function mountScoreboard(sim: Simulator): void {
  const board = byId('scoreboard');
  const chips = new Map<number, Chip>();

  const rebuild = () => {
    chips.clear();
    for (const { id } of sim.initialScene.bodies) {
      const { name, base } = bodyColor(id);
      const el = document.createElement('div');
      el.className = 'score-chip';
      el.style.setProperty('--body', base);
      el.innerHTML = `<span class="sr-only">${name}, linhas: </span><b></b><span class="sr-only">, chance de vencer: </span><small></small>`;
      const [lines, chance] = [el.querySelector('b'), el.querySelector('small')];
      if (lines && chance) chips.set(id, { el, lines, chance });
    }
    board.replaceChildren(...[...chips.values()].map(({ el }) => el));
    render();
  };

  const render = () => {
    const visible = sim.world.linesRule && sim.stage !== 'choosing';
    board.classList.toggle('hidden', !visible);
    board.classList.toggle('flex', visible);
    if (!visible) return;
    for (const [id, { el, lines, chance }] of chips) {
      const alive = sim.world.find(id) !== undefined;
      el.classList.toggle('score-out', !alive);
      el.classList.toggle('score-mine', sim.match?.player === id);
      lines.textContent = alive ? String(sim.world.lineCount(id)) : '×';
      chance.textContent = alive ? percent(sim.chances.get(id) ?? 0) : '';
    }
  };

  sim.on('scene', rebuild);
  sim.on('stage', render);
  sim.on('telemetry', render);
  rebuild();
}
