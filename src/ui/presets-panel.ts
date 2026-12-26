import type { Simulator } from '../app/simulator';
import { PRESETS, isPresetKey } from '../scenarios/presets';
import { onClick } from './dom';
import { showToast } from './toast';

export function mountPresetsPanel(sim: Simulator): void {
  const buttons = document.querySelectorAll<HTMLElement>('.preset-btn');
  const highlight = () => {
    buttons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === sim.presetKey));
    });
  };

  buttons.forEach((btn) => {
    const key = btn.dataset.preset;
    if (!isPresetKey(key)) throw new Error(`Cenário desconhecido no HTML: ${String(key)}`);
    btn.addEventListener('click', () => {
      sim.loadPreset(key);
      showToast(`Cenário: ${PRESETS[key].name}`);
    });
  });
  onClick('btnRandom', () => sim.loadRandom());
  sim.on('scene', highlight);
  highlight();
}
