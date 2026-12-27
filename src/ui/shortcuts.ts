import type { Simulator } from '../app/simulator';
import type { ControlsMenu } from './controls-menu';
import type { Layout } from './layout';

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** O foco está num controle que usa esta tecla para outra coisa? */
function isKeyTakenByFocus(evt: KeyboardEvent): boolean {
  const el = document.activeElement;
  if (evt.code === 'Escape') return false;
  if (el instanceof HTMLInputElement) {
    if (el.type === 'range') return evt.code === 'ArrowRight';
    if (el.type !== 'checkbox') return true;
  }
  // Quem navega por teclado precisa do Espaço para acionar o botão em foco.
  return (
    evt.code === 'Space' && el !== null && el !== document.body && el.matches(':focus-visible')
  );
}

export function mountShortcuts(sim: Simulator, menu: ControlsMenu, layout: Layout): void {
  const held = new Set<string>();
  const steer = () => {
    let x = 0;
    let y = 0;
    for (const code of held) {
      x += ARROWS[code]?.[0] ?? 0;
      y += ARROWS[code]?.[1] ?? 0;
    }
    sim.attractAlong(x, y);
  };
  window.addEventListener('keyup', (evt) => {
    if (held.delete(evt.code)) steer();
  });
  window.addEventListener('blur', () => {
    held.clear();
    steer();
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey || isKeyTakenByFocus(evt)) return;

    const direction = ARROWS[evt.code];
    if (direction && sim.stage === 'playing' && sim.running && sim.playerBody) {
      evt.preventDefault();
      held.add(evt.code);
      steer();
    } else if (evt.code === 'Space') {
      evt.preventDefault();
      if (!evt.repeat) sim.toggleRunning();
    } else if (evt.code === 'ArrowRight') {
      sim.stepOnce();
    } else if (evt.code === 'Escape') {
      if (menu.open) menu.setOpen(false);
      else if (layout.drawerOpen) layout.setDrawerOpen(false);
    } else if (!evt.repeat) {
      const key = evt.key.toLowerCase();
      if (key === 'p') sim.jumpToNextContact();
      else if (key === 'r') sim.restart();
      else if (key === 'm') sim.toggleSound();
    }
  });
}
