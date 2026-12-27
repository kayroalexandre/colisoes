/** Cartões da partida: escolha da esfera, saída de quem joga e resultado. */
import type { Level } from '../ai/pilot';
import type { GameResult, Simulator } from '../app/simulator';
import { bodyColor } from '../render/palette';
import { byId, onClick, setText } from './dom';
import { percent } from './format';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function mountMatchCards(sim: Simulator): void {
  const pickCard = byId('pickCard');
  const resultCard = byId('resultCard');
  const outPill = byId('playerOut');
  const picks = byId('pickList');
  const levels = document.querySelectorAll<HTMLElement>('[data-level]');

  const renderPicks = () => {
    picks.replaceChildren(
      ...sim.world.bodies.map(({ id }) => {
        const { name, base } = bodyColor(id);
        const button = document.createElement('button');
        const chance = percent(sim.chances.get(id) ?? 0);
        button.type = 'button';
        button.className = 'pick-btn';
        button.dataset.pick = String(id);
        button.style.setProperty('--body', base);
        button.setAttribute('aria-label', `${name}, ${chance} de chance`);
        button.innerHTML = `<i class="body-dot"></i><span>${chance}</span>`;
        button.addEventListener('click', () => sim.startMatch(id));
        return button;
      }),
    );
  };
  const renderRecord = () => {
    const { matches, wins, streak, bestStreak, points } = sim.record;
    setText(
      'pickRecord',
      matches === 0
        ? 'O número é a chance que a IA dá a cada uma'
        : [
            `${points} pontos`,
            `${plural(wins, 'vitória', 'vitórias')} em ${plural(matches, 'partida', 'partidas')}`,
            streak > 1 ? `${streak} seguidas` : `recorde: ${bestStreak} seguidas`,
          ].join(' · '),
    );
  };
  const renderLevel = () =>
    levels.forEach((btn) =>
      btn.setAttribute('aria-pressed', String(btn.dataset.level === sim.settings.level)),
    );

  const render = () => {
    const { stage } = sim;
    pickCard.classList.toggle('hidden', stage !== 'choosing');
    resultCard.classList.toggle('hidden', stage !== 'over');
    if (stage !== 'playing') outPill.classList.add('hidden');
    if (stage === 'choosing') {
      renderPicks();
      renderRecord();
    }
  };

  const showResult = ({ winner, place, points }: GameResult) => {
    const { name, base } = bodyColor(winner.id);
    resultCard.style.setProperty('--body', base);
    setText('resultTitle', place === 1 ? 'Você venceu!' : `${name} venceu`);
    const { streak } = sim.record;
    const detail =
      place === 1
        ? [`+${points} pontos`, streak > 1 ? `${streak} vitórias seguidas` : '']
        : place === null
          ? [`${sim.world.counts.cuts} linhas cortadas`]
          : [`Você ficou em ${place}º`];
    setText(
      'resultDetail',
      [...detail, `${sim.world.time.toFixed(0)} s`].filter(Boolean).join(' · '),
    );
    byId('btnReplay').textContent = place === null ? 'Mesma largada' : 'Revanche';
  };

  levels.forEach((btn) =>
    btn.addEventListener('click', () => sim.updateSettings({ level: btn.dataset.level as Level })),
  );
  onClick('btnWatch', () => sim.startMatch(null));
  onClick('btnNewRound', () => sim.loadRandom());
  onClick('btnReplay', () => sim.restart());
  onClick('btnPlayAgain', () => sim.loadRandom());
  sim.on('settings', renderLevel);
  sim.on('stage', render);
  sim.on('playerOut', (place) => {
    if (place === 2) return; // a partida acabou junto: o resultado já diz tudo
    setText('playerOutText', `Você ficou em ${place}º`);
    outPill.classList.remove('hidden');
  });
  sim.on('gameOver', showResult);
  renderLevel();
  render();
}
