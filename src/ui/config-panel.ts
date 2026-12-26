/** Aba "Config.": camadas visuais, pausa automática e áudio. */
import type { BooleanSetting } from '../app/settings';
import type { Simulator } from '../app/simulator';
import { byId, onClick, setText } from './dom';

const TOGGLES: Record<string, BooleanSetting> = {
  chkVectors: 'showVectors',
  chkPOCAxes: 'showPocAxes',
  chkGhosts: 'showGhosts',
  chkPOCHistory: 'showTouchMarks',
  chkTrails: 'showTrails',
  chkGrid: 'showGrid',
  chkPauseOnPOC: 'pauseOnPoc',
  chkPauseOnlySS: 'pauseOnlySpheres',
};

export function mountConfigPanel(sim: Simulator): void {
  for (const [id, key] of Object.entries(TOGGLES)) {
    const input = byId(id, HTMLInputElement);
    input.addEventListener('change', () => sim.updateSettings({ [key]: input.checked }));
  }

  const trail = byId('sliderTrailLen', HTMLInputElement);
  trail.addEventListener('input', () => sim.updateSettings({ trailLength: trail.valueAsNumber }));
  const volume = byId('sliderVolume', HTMLInputElement);
  volume.addEventListener('input', () =>
    sim.updateSettings({ volume: volume.valueAsNumber / 100 }),
  );

  onClick('btnTestSound', () => {
    sim.updateSettings({ soundEnabled: true });
    void sim.audio.unlock().then(() => sim.audio.play('ss', 12, 0.325));
  });

  const render = () => {
    const { settings } = sim;
    for (const [id, key] of Object.entries(TOGGLES)) {
      byId(id, HTMLInputElement).checked = settings[key];
    }
    trail.value = String(settings.trailLength);
    setText('valTrailLen', `${settings.trailLength} vértices`);
    const pct = Math.round(settings.volume * 100);
    volume.value = String(pct);
    setText('valVolume', `${pct}%`);
  };
  sim.on('settings', render);
  render();
}
