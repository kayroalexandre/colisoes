import type { Simulator } from '../app/simulator';
import type { ControlsMenu } from './controls-menu';
import type { Layout } from './layout';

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
  window.addEventListener('keydown', (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey || isKeyTakenByFocus(evt)) return;

    if (evt.code === 'Space') {
      evt.preventDefault();
      if (!evt.repeat) sim.toggleRunning();
    } else if (evt.code === 'ArrowRight') {
      sim.stepOnce();
    } else if (evt.code === 'Escape') {
      if (menu.speedOpen) menu.setSpeedOpen(false);
      else if (menu.open) menu.setOpen(false);
      else if (layout.drawerOpen) layout.setDrawerOpen(false);
    } else if (!evt.repeat) {
      const key = evt.key.toLowerCase();
      if (key === 'p') sim.jumpToNextContact();
      else if (key === 'r') sim.restart();
      else if (key === 'm') sim.toggleSound();
    }
  });
}
