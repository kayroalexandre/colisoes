/** Placar do jogo das linhas e o cartão de fim de partida. */
import type { Simulator } from '../app/simulator';
import { bodyColor } from '../render/palette';
import { byId, onClick, setText } from './dom';

export function mountScoreboard(sim: Simulator): void {
  const board = byId('scoreboard');
  const card = byId('resultCard');
  const chips = new Map<number, HTMLElement>();

  const rebuild = () => {
    card.classList.add('hidden');
    board.classList.toggle('hidden', !sim.world.linesRule);
    board.classList.toggle('flex', sim.world.linesRule);
    chips.clear();
    for (const { id } of sim.initialScene.bodies) {
      const { name, base } = bodyColor(id);
      const chip = document.createElement('div');
      chip.className = 'score-chip';
      chip.dataset.body = String(id);
      chip.style.setProperty('--body', base);
      chip.innerHTML = `<i></i><span class="sr-only">${name}: </span><b></b><span class="sr-only"> linhas</span>`;
      chips.set(id, chip);
    }
    board.replaceChildren(...chips.values());
    render();
  };

  const render = () => {
    if (!sim.world.linesRule) return;
    for (const [id, chip] of chips) {
      const alive = sim.world.find(id) !== undefined;
      chip.classList.toggle('score-out', !alive);
      const count = chip.querySelector('b');
      if (count) count.textContent = alive ? String(sim.world.lineCount(id)) : '×';
    }
  };

  sim.on('scene', rebuild);
  sim.on('telemetry', render);
  sim.on('running', (running) => {
    if (running) card.classList.add('hidden');
  });
  sim.on('gameOver', (winner) => {
    const { name, base } = bodyColor(winner.id);
    card.style.setProperty('--body', base);
    setText('resultTitle', `${name} venceu`);
    setText(
      'resultDetail',
      `${sim.world.time.toFixed(1)} s · ${sim.world.counts.cuts} linhas cortadas`,
    );
    card.classList.remove('hidden');
  });

  const play = (start: () => void) => {
    start();
    sim.setRunning(true);
  };
  onClick('btnNewRound', () => play(() => sim.loadRandom()));
  onClick('btnReplay', () => play(() => sim.restart()));
  rebuild();
}
