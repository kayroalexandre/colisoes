import type { CollisionAudio } from '../audio/collision-audio';
import type { Body, Contact, Point, Scene, WorldEvent } from '../physics/types';
import { World } from '../physics/world';
import type { Camera } from '../render/camera';
import { VECTOR_SCALE, vectorsVisible, type Handle, type ViewState } from '../render/context';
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
  pausedAtContact: Contact;
  /** Leituras numéricas precisam ser atualizadas */
  telemetry: undefined;
  settings: undefined;
  /** Restou uma única esfera */
  gameOver: Body;
  message: string;
}

const MAX_HISTORY = 24;
const MAX_FRAME_DT = 0.05;
const TELEMETRY_INTERVAL_MS = 80;
const FIXED_STEP = 1 / 60;
const MAX_JUMP_SECONDS = 120;

/** Tempo em que o vencedor ainda se move antes de a partida congelar (s) */
const VICTORY_LAP = 1.6;

export function contactLabel({ bodies }: Contact): string {
  const [first, second] = bodies.map((b) => `E${b.id + 1}`);
  return `${first} ↔ ${second ?? 'Parede'}`;
}

/** Liga física, renderização e áudio, e concentra as ações disponíveis ao usuário. */
export class Simulator extends Emitter<SimulatorEvents> implements ViewState {
  readonly world: World;
  readonly effects = new Effects();
  trails = new Map<number, Point[]>();
  running = false;
  history: Contact[] = [];
  selectedPoc: Contact | null = null;
  drag: Handle | null = null;
  hover: Handle | null = null;
  presetKey: PresetKey | null;
  winner: Body | null = null;

  /** Cena de partida, usada para reiniciar */
  initialScene: Scene;
  private wonAt: number | null = null;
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
    this.initialScene = PRESETS[settings.preset].create();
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
    const effectsActive = this.effects.update(now, this.world.lines);
    const simulating = this.running && !this.drag;
    if (simulating) {
      this.advance(dt * this.settings.timeScale);
      if (this.wonAt !== null && this.world.time - this.wonAt > VICTORY_LAP) this.finish();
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
    const next = this.world.nextCollision();
    if (!next) {
      this.emit('message', 'As esferas estão paradas. Defina uma velocidade!');
      return;
    }
    if (next.t > MAX_JUMP_SECONDS) {
      this.emit('message', 'Próximo POC muito distante (>120 s). Aumente as velocidades.');
      return;
    }
    this.setRunning(false);
    // Cortes no caminho são aplicados normalmente; só para quando a colisão acontecer.
    this.world.step(next.t + 1e-9, (event) => {
      this.record(event);
      if (event.type === 'contact') return 'stop';
    });
    this.pushTrails();
    this.refreshReadouts(true);
    this.emit('message', `Salto exato de +${next.t.toFixed(3)} s até o POC`);
  }

  // Cenas ------------------------------------------------------------------

  loadPreset(key: PresetKey): void {
    this.presetKey = key;
    this.updateSettings({ preset: key });
    this.loadScene(PRESETS[key].create());
  }

  loadRandom(): void {
    if (this.initialScene.linesRule) {
      this.loadScene(PRESETS.survival.create());
    } else {
      this.presetKey = null;
      this.loadScene(randomScene(this.initialScene));
    }
    this.emit('message', 'Novo sorteio');
  }

  /** Volta ao início do cenário atual, inclusive quando ele foi sorteado. */
  restart(): void {
    this.loadScene(this.initialScene);
    this.emit('message', 'Simulação reiniciada');
  }

  clearMarks(): void {
    this.effects.clear();
    this.history = [];
    this.selectedPoc = null;
    this.trails.clear();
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
    const { bodies } = this.world;
    if (vectorsVisible(this)) {
      for (const b of bodies) {
        const tip = this.camera.toScreen(b.x + b.vx * VECTOR_SCALE, b.y + b.vy * VECTOR_SCALE);
        if (Math.hypot(p.x - tip.x, p.y - tip.y) <= 22) return { type: 'vel', id: b.id };
      }
    }
    for (const b of [...bodies].reverse()) {
      const c = this.camera.toScreen(b.x, b.y);
      const reach = Math.max(24, b.r * this.camera.scale + 4);
      if (Math.hypot(p.x - c.x, p.y - c.y) <= reach) return { type: 'pos', id: b.id };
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
    const { id, type } = this.drag;
    const body = this.world.find(id);
    if (!body) return;
    const target = this.camera.toWorld(p.x, p.y);
    this.edit((world) => {
      if (type === 'pos') {
        world.place(id, target);
        this.trails.delete(id);
      } else {
        world.aim(id, (target.x - body.x) / VECTOR_SCALE, (target.y - body.y) / VECTOR_SCALE);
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
    if (this.hover?.id === handle?.id && this.hover?.type === handle?.type) return;
    this.hover = handle;
    this.invalidate();
  }

  selectContact(contact: Contact): void {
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
    this.winner = null;
    this.wonAt = null;
    this.clearMarks();
    this.emit('scene', undefined);
    this.refreshReadouts(true);
  }

  private advance(dt: number): void {
    const { pauseOnPoc, pauseOnlySpheres } = this.settings;
    this.world.step(dt, (event) => {
      this.record(event);
      if (!this.running || !pauseOnPoc || event.type !== 'contact') return;
      if (pauseOnlySpheres && event.contact.kind !== 'spheres') return;
      this.setRunning(false);
      this.emit('message', `Pausado no POC: ${contactLabel(event.contact)}`);
      return 'stop';
    });
    this.pushTrails();
    if (!this.running) this.refreshReadouts(true);
  }

  private record(event: WorldEvent): void {
    this.effects.add(event, performance.now());
    if (event.type === 'contact') {
      this.recordContact(event.contact);
    } else if (event.type === 'cut') {
      const { line, at, ownerCenter } = event;
      const length = Math.hypot(ownerCenter.x - line.x, ownerCenter.y - line.y);
      this.audio.cut(length, at.x / this.world.arenaRadius);
    } else {
      this.trails.delete(event.body.id);
      this.audio.eliminated(event.body.x / this.world.arenaRadius);
      const [last, ...others] = this.world.bodies;
      if (last && others.length === 0) {
        this.winner = last;
        this.wonAt = this.world.time;
        this.audio.victory();
      }
    }
  }

  private finish(): void {
    this.wonAt = null;
    this.contactsChanged = false;
    this.setRunning(false);
    if (this.winner) this.emit('gameOver', this.winner);
  }

  private recordContact(contact: Contact): void {
    this.selectedPoc = contact;
    this.history.push(contact);
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.contactsChanged = true;

    for (const { id, center } of contact.bodies) this.pushTrail(id, center);
    const radii = contact.bodies.map(({ id }) => this.world.find(id)?.r ?? Infinity);
    this.audio.contact(contact, Math.min(...radii), contact.x / this.world.arenaRadius);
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
      if (!this.running && this.selectedPoc) this.emit('pausedAtContact', this.selectedPoc);
    }
  }

  private pushTrails(): void {
    for (const body of this.world.bodies) this.pushTrail(body.id, body);
  }

  private pushTrail(id: number, { x, y }: Point): void {
    const trail = this.trails.get(id) ?? [];
    this.trails.set(id, trail);
    const last = trail.at(-1);
    if (last && (x - last.x) ** 2 + (y - last.y) ** 2 < 1e-6) return;
    trail.push({ x, y });
    const excess = trail.length - this.settings.trailLength;
    if (excess > 0) trail.splice(0, excess);
  }
}
