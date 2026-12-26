/** Aba "Corpos": arena, materiais e propriedades de cada esfera. */
import type { Simulator } from '../app/simulator';
import type { Body } from '../physics/types';
import { bodyColor } from '../render/palette';
import { byId, setText } from './dom';
import { formatMass, formatRadius } from './format';
import { showToast } from './toast';

export function mountBodiesPanel(sim: Simulator, refit: () => void): void {
  const arena = byId('sliderArenaR', HTMLInputElement);
  const restitution = byId('sliderRestitution', HTMLInputElement);
  const friction = byId('sliderFriction', HTMLInputElement);

  const renderSystem = () => {
    const { arenaRadius, material } = sim.world;
    arena.value = String(arenaRadius);
    restitution.value = String(material.restitution);
    friction.value = String(material.friction);
    setText('valArenaR', `${arenaRadius.toFixed(2)} m`);
    setText('valRestitution', material.restitution.toFixed(2));
    setText('valFriction', material.friction.toFixed(2));
  };

  arena.addEventListener('input', () => {
    sim.edit((world) => world.setArenaRadius(arena.valueAsNumber));
    renderSystem();
    refit();
  });
  restitution.addEventListener('input', () => {
    sim.edit((world) => world.setMaterial({ restitution: restitution.valueAsNumber }));
    renderSystem();
  });
  friction.addEventListener('input', () => {
    sim.edit((world) => world.setMaterial({ friction: friction.valueAsNumber }));
    renderSystem();
  });

  let cards: BodyCard[] = [];
  const rebuild = () => {
    cards = sim.world.bodies.map((body) => new BodyCard(sim, body.id));
    byId('bodyCards').replaceChildren(...cards.map((card) => card.element));
    renderSystem();
    refit();
  };
  sim.on('scene', rebuild);
  sim.on('telemetry', () => cards.forEach((card) => card.renderLive()));
  rebuild();
}

class BodyCard {
  readonly element = cloneTemplate();
  private readonly mass = this.input('mass');
  private readonly radius = this.input('radius');
  private readonly vx = this.input('vx');
  private readonly vy = this.input('vy');

  constructor(
    private readonly sim: Simulator,
    private readonly id: number,
  ) {
    const { name, base } = bodyColor(id);
    const label = `Esfera ${id + 1} (${name})`;
    this.element.style.setProperty('--body', base);
    this.element.open = id === 0;
    this.field('name').textContent = label;
    this.mass.ariaLabel = `Massa da ${label}`;
    this.radius.ariaLabel = `Raio da ${label}`;

    this.mass.addEventListener('input', () => {
      sim.edit((world) => world.setMass(id, this.mass.valueAsNumber));
      this.renderProperties();
    });
    this.radius.addEventListener('input', () => {
      sim.edit((world) => world.setRadius(id, this.radius.valueAsNumber));
      this.renderProperties();
    });
    this.field('apply').addEventListener('click', () => this.applyVelocity());
    for (const input of [this.vx, this.vy]) {
      input.addEventListener('keydown', (evt) => {
        if (evt.key === 'Enter') this.applyVelocity();
      });
    }
    this.renderProperties();
    this.renderVelocity(this.body);
    this.renderLive();
  }

  /** Atualiza o que muda durante a simulação. */
  renderLive(): void {
    const body = this.body;
    this.element.classList.toggle('body-out', !body);
    this.field('speed').textContent = body
      ? `${Math.hypot(body.vx, body.vy).toFixed(2)} m/s`
      : 'eliminada';
    this.field('spin').textContent = body ? `${body.spin.toFixed(1)} rad/s` : '';
    // Com a simulação rodando os campos ficam quietos, para dar para digitar.
    if (!this.sim.running) this.renderVelocity(body);
  }

  private get body(): Body | undefined {
    return this.sim.world.find(this.id);
  }

  private renderProperties(): void {
    const body = this.body;
    if (!body) return;
    this.mass.value = String(body.m);
    this.radius.value = String(body.r);
    this.field('massValue').textContent = formatMass(body.m);
    this.field('radiusValue').textContent = formatRadius(body.r);
    this.field('summary').textContent = `m = ${formatMass(body.m)} · r = ${formatRadius(body.r)}`;
  }

  private renderVelocity(body: Body | undefined): void {
    if (!body) return;
    if (document.activeElement !== this.vx) this.vx.value = body.vx.toFixed(2);
    if (document.activeElement !== this.vy) this.vy.value = body.vy.toFixed(2);
  }

  private applyVelocity(): void {
    const [x, y] = [this.vx.valueAsNumber, this.vy.valueAsNumber];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      showToast('Informe valores numéricos válidos');
      return;
    }
    this.vx.blur();
    this.vy.blur();
    this.sim.edit((world) => world.setVelocity(this.id, x, y));
    this.renderVelocity(this.body);
    showToast(`Velocidade aplicada na Esfera ${this.id + 1}`);
  }

  private field(name: string): HTMLElement {
    const el = this.element.querySelector<HTMLElement>(`[data-field="${name}"]`);
    if (!el) throw new Error(`Campo ${name} ausente no modelo de esfera.`);
    return el;
  }

  private input(name: string): HTMLInputElement {
    return this.field(name) as HTMLInputElement;
  }
}

function cloneTemplate(): HTMLDetailsElement {
  const { firstElementChild } = byId('bodyTemplate', HTMLTemplateElement).content;
  if (!firstElementChild) throw new Error('Modelo de esfera vazio.');
  return firstElementChild.cloneNode(true) as HTMLDetailsElement;
}
