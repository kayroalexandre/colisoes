import type { CollisionAudio } from '../audio/collision-audio';
import type { BodyIndex, Contact, Point, Scene } from '../physics/types';
import { World } from '../physics/world';
import type { Camera } from '../render/camera';
import { VECTOR_SCALE, type Handle, type TimedContact, type ViewState } from '../render/context';
import { Effects } from '../render/effects';
import type { Renderer } from '../render/renderer';
import { PRESETS, type PresetKey } from '../scenarios/presets';
import { randomScene } from '../scenarios/random';
import { Emitter } from './emitter';
import { saveSettings, type Settings } from './settings';

export interface SimulatorEvents {
  /** Rodando ou pausado */
  running: boolean;
  /** Nova cena carregada */
  scene: undefined;
  /** Histórico ou seleção de contatos mudou */
  contacts: undefined;
  /** Contato novo registrado com a simulação parada */
  pausedAtContact: TimedContact;
  /** Leituras numéricas precisam ser atualizadas */
  telemetry: undefined;
  settings: undefined;
  message: string;
}

const MAX_HISTORY = 24;
const MAX_FRAME_DT = 0.05;
const TELEMETRY_INTERVAL_MS = 80;
const FIXED_STEP = 1 / 60;
const MAX_JUMP_SECONDS = 120;

export const CONTACT_SHORT_LABEL = {
  ss: 'E1 ↔ E2',
  w1: 'E1 ↔ Parede',
  w2: 'E2 ↔ Parede',
} as const;

/** Liga física, renderização e áudio, e concentra as ações disponíveis ao usuário. */
export class Simulator extends Emitter<SimulatorEvents> implements ViewState {
  readonly world: World;
  readonly effects = new Effects();
  trails: [Point[], Point[]] = [[], []];
  running = false;
  history: TimedContact[] = [];
  lastPoc: TimedContact | null = null;
  selectedPoc: TimedContact | null = null;
  drag: Handle | null = null;
  hover: Handle | null = null;
  presetKey: PresetKey | null;

  private initialScene: Scene;
  private resumeAfterDrag = false;
  private lastFrame: number | null = null;
  private lastTelemetry = 0;
  private contactsChanged = false;
  private needsDraw = true;

  constructor(
    readonly settings: Settings,
    readonly camera: Camera,
    private readonly renderer: Renderer,
    readonly audio: CollisionAudio,
  ) {
    super();
    this.presetKey = settings.preset;
    this.initialScene = PRESETS[settings.preset];
    this.world = new World(this.initialScene);
    this.applyAudioSettings();
  }

  /** Pede um redesenho no próximo quadro. */
  invalidate(): void {
    this.needsDraw = true;
  }

  // Quadro -----------------------------------------------------------------

  frame(timestamp: number): void {
    const elapsed = (timestamp - (this.lastFrame ?? timestamp)) / 1000;
    const dt = Math.min(MAX_FRAME_DT, Math.max(0, elapsed));
    this.lastFrame = timestamp;

    const now = performance.now();
    const cameraMoving = this.camera.animate(dt);
    const effectsActive = this.effects.update(dt, now);
    const simulating = this.running && !this.drag;
    if (simulating) {
      this.advance(dt * this.settings.timeScale);
      this.refreshReadouts(false);
    }

    // Pausada e sem nada se mexendo, a tela não é redesenhada (economiza bateria).
    if (simulating || cameraMoving || effectsActive || this.needsDraw) {
      this.needsDraw = false;
      this.renderer.draw(this, now);
    }
  }

  // Reprodução -------------------------------------------------------------

  setRunning(running: boolean): void {
    this.running = running;
    this.invalidate();
    this.emit('running', running);
  }

  toggleRunning(): void {
    this.setRunning(!this.running);
  }

  stepOnce(): void {
    this.setRunning(false);
    this.advance(FIXED_STEP);
    this.refreshReadouts(true);
  }

  jumpToNextContact(): void {
    const next = this.world.nextEvent();
    if (!next) {
      this.emit('message', 'As esferas estão paradas. Defina uma velocidade!');
      return;
    }
    if (next.t > MAX_JUMP_SECONDS) {
      this.emit('message', 'Próximo POC muito distante (>120 s). Aumente as velocidades.');
      return;
    }
    this.setRunning(false);
    const contact = this.world.jumpTo(next);
    this.pushTrails();
    if (contact) this.recordContact(contact);
    this.refreshReadouts(true);
    this.emit('message', `Salto exato de +${next.t.toFixed(3)} s até o POC`);
  }

  // Cenas ------------------------------------------------------------------

  loadPreset(key: PresetKey): void {
    this.presetKey = key;
    this.updateSettings({ preset: key });
    this.loadScene(PRESETS[key]);
  }

  loadRandom(): void {
    this.presetKey = null;
    this.loadScene(randomScene(this.world));
    this.emit('message', 'Novo cenário aleatório gerado');
  }

  /** Volta ao início do cenário atual, inclusive quando ele foi sorteado. */
  restart(): void {
    this.loadScene(this.initialScene);
    this.emit('message', 'Simulação reiniciada');
  }

  clearMarks(): void {
    this.effects.clear();
    this.history = [];
    this.lastPoc = null;
    this.selectedPoc = null;
    this.trails = [[], []];
    this.pushTrails();
    this.emit('contacts', undefined);
    this.invalidate();
  }

  // Edição do sistema ------------------------------------------------------

  /** Executa uma alteração no mundo e atualiza as leituras e o desenho. */
  edit<T>(change: (world: World) => T): T {
    const result = change(this.world);
    this.refreshReadouts(true);
    return result;
  }

  hitTest(p: Point): Handle | null {
    const indexes: BodyIndex[] = [0, 1];
    if (this.settings.showVectors) {
      for (const index of indexes) {
        const b = this.world.bodies[index];
        const tip = this.camera.toScreen(b.x + b.vx * VECTOR_SCALE, b.y + b.vy * VECTOR_SCALE);
        if (Math.hypot(p.x - tip.x, p.y - tip.y) <= 22) return { type: 'vel', index };
      }
    }
    for (const index of indexes.reverse()) {
      const b = this.world.bodies[index];
      const c = this.camera.toScreen(b.x, b.y);
      const reach = Math.max(24, b.r * this.camera.scale + 4);
      if (Math.hypot(p.x - c.x, p.y - c.y) <= reach) return { type: 'pos', index };
    }
    return null;
  }

  beginDrag(handle: Handle): void {
    this.drag = handle;
    this.resumeAfterDrag = this.running;
    this.setRunning(false);
  }

  dragTo(p: Point): void {
    if (!this.drag) return;
    const { index, type } = this.drag;
    const target = this.camera.toWorld(p.x, p.y);
    this.edit((world) => {
      if (type === 'pos') {
        world.place(index, target);
        this.trails[index] = [{ x: world.bodies[index].x, y: world.bodies[index].y }];
      } else {
        const b = world.bodies[index];
        world.aim(index, (target.x - b.x) / VECTOR_SCALE, (target.y - b.y) / VECTOR_SCALE);
      }
    });
  }

  endDrag(): void {
    if (!this.drag) return;
    this.drag = null;
    this.invalidate();
    if (this.resumeAfterDrag) this.setRunning(true);
  }

  setHover(handle: Handle | null): void {
    if (this.hover?.index === handle?.index && this.hover?.type === handle?.type) return;
    this.hover = handle;
    this.invalidate();
  }

  selectContact(contact: TimedContact): void {
    this.selectedPoc = contact;
    this.emit('contacts', undefined);
    this.invalidate();
  }

  // Configurações ----------------------------------------------------------

  updateSettings(patch: Partial<Settings>): void {
    Object.assign(this.settings, patch);
    saveSettings(this.settings);
    this.applyAudioSettings();
    this.emit('settings', undefined);
    this.invalidate();
  }

  toggleSound(): void {
    this.updateSettings({ soundEnabled: !this.settings.soundEnabled });
    void this.audio.unlock();
    this.emit('message', this.settings.soundEnabled ? 'Som ativado' : 'Som silenciado');
  }

  private applyAudioSettings(): void {
    this.audio.enabled = this.settings.soundEnabled;
    this.audio.setVolume(this.settings.volume);
  }

  // Internos ---------------------------------------------------------------

  private loadScene(scene: Scene): void {
    this.initialScene = scene;
    this.world.load(scene);
    this.clearMarks();
    this.emit('scene', undefined);
    this.refreshReadouts(true);
  }

  private advance(dt: number): void {
    const { pauseOnPoc, pauseOnlySpheres } = this.settings;
    this.world.step(dt, (contact) => {
      this.recordContact(contact);
      if (!this.running || !pauseOnPoc) return;
      if (pauseOnlySpheres && contact.kind !== 'ss') return;
      this.setRunning(false);
      this.emit('message', `Pausado no POC: ${CONTACT_SHORT_LABEL[contact.kind]}`);
      return 'stop';
    });
    this.pushTrails();
    if (!this.running) this.refreshReadouts(true);
  }

  private recordContact(contact: Contact): void {
    const timed: TimedContact = { ...contact, createdAt: performance.now() };
    this.lastPoc = timed;
    this.selectedPoc = timed;
    this.history.push(timed);
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.contactsChanged = true;

    this.effects.spawn(contact, timed.createdAt);
    for (const body of contact.bodies) this.pushTrail(body.index, body.center);
    const radius = Math.min(...contact.bodies.map((b) => this.world.bodies[b.index].r));
    this.audio.play(contact.kind, contact.impulse, radius);
  }

  /** Atualiza as leituras; com `force`, ignora o limite de frequência. */
  private refreshReadouts(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetry < TELEMETRY_INTERVAL_MS) return;
    this.lastTelemetry = now;
    this.invalidate();
    this.emit('telemetry', undefined);
    if (this.contactsChanged) {
      this.contactsChanged = false;
      this.emit('contacts', undefined);
      if (!this.running && this.lastPoc) this.emit('pausedAtContact', this.lastPoc);
    }
  }

  private pushTrails(): void {
    this.pushTrail(0, this.world.bodies[0]);
    this.pushTrail(1, this.world.bodies[1]);
  }

  private pushTrail(index: BodyIndex, { x, y }: Point): void {
    const trail = this.trails[index];
    const last = trail.at(-1);
    if (last && (x - last.x) ** 2 + (y - last.y) ** 2 < 1e-6) return;
    trail.push({ x, y });
    const excess = trail.length - this.settings.trailLength;
    if (excess > 0) trail.splice(0, excess);
  }
}
