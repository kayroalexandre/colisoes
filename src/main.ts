import './styles/main.css';
import { installCrashHandlers, reportCrash } from './app/crash-overlay';
import { loadSettings } from './app/settings';
import { Simulator } from './app/simulator';
import { CollisionAudio } from './audio/collision-audio';
import { mountPwa } from './pwa/pwa';
import { invalidateArenaCache } from './render/arena';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { mountBodiesPanel } from './ui/bodies-panel';
import { mountConfigPanel } from './ui/config-panel';
import { ControlsMenu } from './ui/controls-menu';
import { mountAnnouncer } from './ui/announcer';
import { byId } from './ui/dom';
import { Layout } from './ui/layout';
import { mountMatchCards } from './ui/match-cards';
import { mountPocPanel } from './ui/poc-panel';
import { mountPointer } from './ui/pointer';
import { mountPresetsPanel } from './ui/presets-panel';
import { mountGlass } from './ui/glass';
import { mountScoreboard } from './ui/scoreboard';
import { mountShortcuts } from './ui/shortcuts';
import { mountTelemetryPanel } from './ui/telemetry-panel';
import { showToast } from './ui/toast';

function start(): void {
  const canvas = byId('simCanvas', HTMLCanvasElement);
  const camera = new Camera();
  const renderer = new Renderer(canvas, camera);
  const audio = new CollisionAudio();
  const sim = new Simulator(loadSettings(), camera, renderer, audio);

  const menu = new ControlsMenu(sim);
  const layout = new Layout(sim, renderer, () => menu.setOpen(false));
  mountBodiesPanel(sim, () => layout.fit());
  mountPresetsPanel(sim);
  mountTelemetryPanel(sim);
  mountPocPanel(sim);
  mountScoreboard(sim);
  mountMatchCards(sim);
  mountAnnouncer(sim);
  mountGlass();
  mountConfigPanel(sim);
  mountPointer(canvas, sim);
  mountShortcuts(sim, menu, layout);
  mountPwa();
  sim.on('message', showToast);

  // Tenta ligar o som sozinho: apps instalados e sites muito usados costumam ter permissão.
  // Nos demais, o navegador exige um gesto, e escolher a esfera já serve. O sistema também
  // pode suspender o som depois (ligação, troca de app), por isso todo gesto tenta religar.
  void audio.unlock();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void audio.unlock();
  });
  for (const gesture of ['pointerdown', 'pointerup', 'keydown']) {
    window.addEventListener(gesture, () => void audio.unlock(), { capture: true });
  }

  // Os textos do canvas são refeitos quando as fontes terminam de carregar.
  void document.fonts.ready.then(() => {
    invalidateArenaCache();
    sim.invalidate();
  });

  if (sim.stage === 'free') sim.setRunning(true);
  const loop = (timestamp: number) => {
    try {
      sim.frame(timestamp);
    } catch (error) {
      reportCrash(error); // não agenda o próximo quadro: evita repetir o erro 60×/s
      return;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

installCrashHandlers();
try {
  start();
} catch (error) {
  reportCrash(error);
}
