/** Aba "Corpos": raio da arena, massa, raio e velocidade das esferas. */
import type { Simulator } from '../app/simulator';
import type { BodyIndex } from '../physics/types';
import { byId, onClick, setText } from './dom';
import { formatMass, formatRadius } from './format';
import { showToast } from './toast';

export function mountBodiesPanel(sim: Simulator, refit: () => void): void {
  const arena = byId('sliderArenaR', HTMLInputElement);
  arena.addEventListener('input', () => {
    const wanted = arena.valueAsNumber;
    const applied = sim.edit((world) => world.setArenaRadius(wanted));
    if (applied > wanted) showToast('Raio mínimo atingido para acomodar as duas esferas');
    renderArena(sim);
    refit();
  });

  mountBody(sim, 0);
  mountBody(sim, 1);
  sim.on('scene', () => {
    renderArena(sim);
    refit();
  });
  renderArena(sim);
}

function renderArena(sim: Simulator): void {
  const { arenaRadius } = sim.world;
  byId('sliderArenaR', HTMLInputElement).value = String(arenaRadius);
  setText('valArenaR', `${arenaRadius.toFixed(2)} m`);
}

function mountBody(sim: Simulator, index: BodyIndex): void {
  const n = index + 1;
  const mass = byId(`sliderM${n}`, HTMLInputElement);
  const radius = byId(`sliderR${n}`, HTMLInputElement);
  const vx = byId(`inputVx${n}`, HTMLInputElement);
  const vy = byId(`inputVy${n}`, HTMLInputElement);

  const renderProperties = () => {
    const body = sim.world.bodies[index];
    mass.value = String(body.m);
    radius.value = String(body.r);
    setText(`valM${n}`, formatMass(body.m));
    setText(`valR${n}`, formatRadius(body.r));
    setText(`e${n}SummaryMeta`, `m = ${formatMass(body.m)} · r = ${formatRadius(body.r)}`);
  };
  const renderVelocity = () => {
    const body = sim.world.bodies[index];
    if (document.activeElement !== vx) vx.value = body.vx.toFixed(2);
    if (document.activeElement !== vy) vy.value = body.vy.toFixed(2);
  };

  mass.addEventListener('input', () => {
    sim.edit((world) => world.setMass(index, mass.valueAsNumber));
    renderProperties();
  });
  radius.addEventListener('input', () => {
    const wanted = radius.valueAsNumber;
    const applied = sim.edit((world) => world.setRadius(index, wanted));
    if (applied < wanted) showToast('Raio limitado para caber dentro do círculo');
    renderProperties();
  });

  const applyVelocity = () => {
    const [x, y] = [vx.valueAsNumber, vy.valueAsNumber];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      showToast('Informe valores numéricos válidos');
      return;
    }
    vx.blur();
    vy.blur();
    sim.edit((world) => world.setVelocity(index, x, y));
    renderVelocity();
    showToast(`Velocidade aplicada na Esfera ${n}`);
  };
  onClick(`btnApplyV${n}`, applyVelocity);
  for (const input of [vx, vy]) {
    input.addEventListener('keydown', (evt) => {
      if (evt.key === 'Enter') applyVelocity();
    });
  }

  sim.on('scene', () => {
    renderProperties();
    renderVelocity();
  });
  // Com a simulação rodando os campos ficam quietos, para dar para digitar.
  sim.on('telemetry', () => {
    if (!sim.running) renderVelocity();
  });
  renderProperties();
  renderVelocity();
}
