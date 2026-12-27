import { winChances } from '../ai/brain';
import type { CollisionAudio } from '../audio/collision-audio';
import { FORCE_STEP, Match } from '../game/match';
import { loadRecord, pointsFor, saveRecord, withResult } from '../game/record';
import type { Body, Contact, Point, Scene, WorldEvent } from '../physics/types';
import { World } from '../physics/world';
import { keepScreenOn } from '../pwa/wake-lock';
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
  gameOver: GameResult;
  stage: Stage;
  /** A esfera de quem joga saiu; traz a colocação dela */
  playerOut: number;
  /** Aviso curto sobre o andamento da partida; vazio limpa o aviso */
  announce: string;
  message: string;
}

/** `free` são os experimentos, que não têm disputa */
export type Stage = 'free' | 'choosing' | 'countdown' | 'playing' | 'over';

export interface GameResult {
  winner: Body;
  /** Colocação de quem joga, ou `null` se só assistiu */
  place: number | null;
  points: number;
}

const MAX_HISTORY = 24;
const MAX_FRAME_DT = 0.05;
const TELEMETRY_INTERVAL_MS = 80;
const FIXED_STEP = 1 / 60;
const MAX_JUMP_SECONDS = 120;

/** Tempo em que o vencedor ainda se move antes de a partida congelar (s) */
const VICTORY_LAP = 1.6;
/** O golpe final passa em câmera lenta: por quanto tempo (s) e em que ritmo */
const SLOW_MOTION = 0.45;
const SLOW_RATE = 0.28;

const COUNTDOWN_FROM = 3;
/** Duração de cada número da contagem (s) */
const COUNTDOWN_BEAT = 0.55;
const CHANCES_INTERVAL_MS = 200;
const SHAKE_FROM_IMPULSE = 4;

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
  stage: Stage = 'free';
  match: Match | null = null;
  record = loadRecord();
  /** Chance de vitória de cada esfera, estimada pela rede neural */
  chances = new Map<number, number>();

  /** Cena de partida, usada para reiniciar */
  initialScene: Scene;
  private countdown = 0;
  /** Onde o dedo ou o mouse está segurando, em pixels do canvas */
  private heldAt: Point | null = null;
  private heldAlong: Point | null = null;
  private playerPlace: number | null = null;
  private pointsAtStake = 0;
  private lastChances = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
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
    if (this.world.linesRule) this.stage = 'choosing';
    this.updateChances(true);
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
    if (this.countdown > 0 && !this.drag) this.tickCountdown(dt);
    if (simulating) {
      const slow = this.wonAt !== null && this.world.time - this.wonAt < SLOW_MOTION;
      this.advance(dt * this.settings.timeScale * (slow ? SLOW_RATE : 1));
      if (this.wonAt !== null && this.world.time - this.wonAt > VICTORY_LAP) this.finish();
      this.refreshReadouts(false);
    }

    // Pausada e sem nada se mexendo, a tela não é redesenhada (economiza bateria).
    const { openRadius, arenaRadius } = this.world;
    this.camera.zoom = (openRadius / arenaRadius) ** 0.6;
    if (this.stage === 'playing' && simulating) this.audio.tension(this.tension());

    if (simulating || cameraMoving || effectsActive || this.needsDraw) {
      this.needsDraw = false;
      this.renderer.draw(this, now);
    }
  }

  // Partida ----------------------------------------------------------------

  /** Começa a disputa com a esfera escolhida, ou `null` para só assistir. */
  startMatch(player: number | null): void {
    if (!this.world.linesRule) return;
    this.prepareMatch(player);
    this.countdown = COUNTDOWN_FROM * COUNTDOWN_BEAT;
    this.setStage('countdown');
    this.announceCount(COUNTDOWN_FROM);
  }

  /** Ponto da tela que atrai a esfera de quem joga; `null` solta. */
  attract(p: Point | null): void {
    this.heldAt = p;
  }

  /** O mesmo no teclado: uma direção mantida; (0, 0) solta. */
  attractAlong(x: number, y: number): void {
    this.heldAlong = x === 0 && y === 0 ? null : { x, y };
  }

  private updateTarget(): void {
    const { match, playerBody: body } = this;
    if (!match) return;
    if (!body || this.wonAt !== null) match.target = null;
    else if (this.heldAt) match.target = this.camera.toWorld(this.heldAt.x, this.heldAt.y);
    else if (this.heldAlong) {
      const { x, y } = this.heldAlong;
      match.target = { x: body.x + x * 5, y: body.y + y * 5 };
    } else match.target = null;
  }

  get playerBody(): Body | undefined {
    const id = this.match?.player;
    return id == null ? undefined : this.world.find(id);
  }

  private prepareMatch(player: number | null): void {
    this.playerPlace = null;
    this.updateChances(true);
    const { level } = this.settings;
    this.pointsAtStake = player === null ? 0 : pointsFor(this.chances.get(player) ?? 1, level);
    this.match = new Match(this.world, player, level);
  }

  private tickCountdown(dt: number): void {
    const before = Math.ceil(this.countdown / COUNTDOWN_BEAT);
    this.countdown = Math.max(0, this.countdown - dt);
    const count = Math.ceil(this.countdown / COUNTDOWN_BEAT);
    if (count === before) return;
    if (count > 0) {
      this.announceCount(count);
      return;
    }
    this.audio.countdown(0);
    this.setRunning(true);
    this.emit(
      'announce',
      this.match?.player == null ? '' : 'Segure o dedo na arena para atrair sua esfera',
    );
  }

  private announceCount(count: number): void {
    this.audio.countdown(count);
    this.emit('announce', String(count));
  }

  private setStage(stage: Stage): void {
    this.stage = stage;
    this.emit('stage', stage);
  }

  /** De 0 a 1: sobe quando a arena fecha e quando restam poucas esferas. */
  private tension(): number {
    if (this.wonAt !== null) return 0;
    const { bodies, wallSpeed } = this.world;
    return (wallSpeed > 0 ? 0.5 : 0) + (bodies.length === 2 ? 0.5 : bodies.length === 3 ? 0.25 : 0);
  }

  private updateChances(force: boolean): void {
    const now = performance.now();
    if (!this.world.linesRule || (!force && now - this.lastChances < CHANCES_INTERVAL_MS)) return;
    this.lastChances = now;
    const fresh = winChances(this.world);
    // Suaviza: a leitura muda a cada toque e ficaria piscando.
    this.chances = new Map(
      [...fresh].map(([id, chance]) => {
        const shown = force ? chance : (this.chances.get(id) ?? chance);
        return [id, shown + (chance - shown) * 0.35];
      }),
    );
  }

  // Reprodução -------------------------------------------------------------

  setRunning(running: boolean): void {
    if (running && this.world.linesRule) {
      if (!this.match) this.prepareMatch(null);
      if (this.stage !== 'over') this.setStage('playing');
      this.countdown = 0;
    }
    this.running = running;
    if (!running) this.audio.pull(false);
    keepScreenOn(running);
    this.invalidate();
    this.emit('running', running);
  }

  toggleRunning(): void {
    if (this.stage === 'over') return;
    this.setRunning(!this.running);
  }

  stepOnce(): void {
    this.pauseToInspect();
    this.advance(FIXED_STEP);
    this.refreshReadouts(true);
  }

  /** Pausa para examinar; se a partida nem começou, vira uma partida só para assistir. */
  private pauseToInspect(): void {
    if (this.stage === 'choosing' || this.stage === 'countdown') this.setRunning(true);
    this.setRunning(false);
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
    this.pauseToInspect();
    // Cortes no caminho são aplicados normalmente; só para quando a colisão acontecer.
    this.world.step(next.t + 1e-9, (event) => {
      this.handle(event);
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
    if (!this.world.linesRule) this.setRunning(true);
  }

  loadRandom(): void {
    if (this.initialScene.linesRule) {
      this.loadScene(PRESETS.survival.create());
    } else {
      this.presetKey = null;
      this.loadScene(randomScene(this.initialScene));
    }
    if (!this.world.linesRule) this.emit('message', 'Novo sorteio');
  }

  /** Volta ao início do cenário atual, inclusive quando ele foi sorteado. */
  restart(): void {
    const player = this.match?.player;
    this.loadScene(this.initialScene);
    if (player !== undefined) this.startMatch(player);
    else this.emit('message', 'Simulação reiniciada');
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
    this.match = null;
    this.countdown = 0;
    this.heldAt = null;
    this.heldAlong = null;
    this.clearMarks();
    if (scene.linesRule) this.setRunning(false);
    this.updateChances(true);
    this.emit('announce', '');
    this.emit('scene', undefined);
    this.setStage(scene.linesRule ? 'choosing' : 'free');
    this.refreshReadouts(true);
  }

  private advance(dt: number): void {
    // Com forças atuando, o movimento só é reto por um instante: o quadro é dividido em passos.
    const steps = this.match && this.wonAt === null ? Math.ceil(dt / FORCE_STEP - 1e-9) : 1;
    let stopped = false;
    const { shielded } = this.world;
    this.updateTarget();
    for (let i = 0; i < steps && !stopped; i++) {
      if (this.wonAt === null) this.match?.update(dt / steps);
      this.world.step(dt / steps, (event) => {
        this.handle(event);
        stopped = this.shouldStopAt(event);
        return stopped ? 'stop' : undefined;
      });
    }
    const pull = this.match?.player == null ? undefined : this.match.pulls.get(this.match.player);
    this.audio.pull(pull !== undefined && this.running && this.wonAt === null);
    if (shielded && !this.world.shielded)
      this.emit('announce', 'Valendo! Corte as linhas dos rivais');
    this.pushTrails();
    if (!this.running) this.refreshReadouts(true);
  }

  private shouldStopAt(event: WorldEvent): boolean {
    const { pauseOnPoc, pauseOnlySpheres } = this.settings;
    if (!this.running || !pauseOnPoc || event.type !== 'contact') return false;
    if (pauseOnlySpheres && event.contact.kind !== 'spheres') return false;
    this.setRunning(false);
    this.emit('message', `Pausado no POC: ${contactLabel(event.contact)}`);
    return true;
  }

  private handle(event: WorldEvent): void {
    this.effects.add(event, performance.now());
    if (event.type === 'contact') {
      this.recordContact(event.contact);
    } else if (event.type === 'cut') {
      const { line, at, ownerCenter } = event;
      const length = Math.hypot(ownerCenter.x - line.x, ownerCenter.y - line.y);
      this.match?.rewardCut(event.by);
      this.audio.cut(length, this.effects.comboOf(event.by), at.x / this.world.arenaRadius);
    } else if (event.type === 'closing') {
      this.audio.alarm();
      this.emit('announce', 'A arena está fechando');
    } else {
      const place = this.world.bodies.length + 1;
      if (event.body.id === this.match?.player) {
        this.playerPlace = place;
        this.audio.defeat();
        navigator.vibrate?.([60, 40, 120]);
        this.emit('playerOut', place);
      }
      if (place === 3) this.emit('announce', 'Duelo final');
      if (!this.calm.matches) this.camera.shake(5);
      this.trails.delete(event.body.id);
      this.audio.eliminated(event.body.x / this.world.arenaRadius);
      const [last, ...others] = this.world.bodies;
      if (last && others.length === 0) {
        this.winner = last;
        if (last.id === this.match?.player) this.playerPlace = 1;
        this.wonAt = this.world.time;
        this.audio.victory();
      }
    }
  }

  private finish(): void {
    this.wonAt = null;
    this.contactsChanged = false;
    this.setRunning(false);
    if (!this.winner) return;
    const place = this.playerPlace;
    const points = place === 1 ? this.pointsAtStake : 0;
    if (place !== null) {
      this.record = withResult(this.record, place === 1, points);
      saveRecord(this.record);
    }
    this.setStage('over');
    this.emit('gameOver', { winner: this.winner, place, points });
  }

  private recordContact(contact: Contact): void {
    this.selectedPoc = contact;
    this.history.push(contact);
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.contactsChanged = true;

    for (const { id, center } of contact.bodies) this.pushTrail(id, center);
    const force = contact.impulse - SHAKE_FROM_IMPULSE;
    if (contact.kind === 'spheres' && force > 0 && !this.calm.matches) {
      this.camera.shake(Math.min(4, force * 0.8));
    }
    const radii = contact.bodies.map(({ id }) => this.world.find(id)?.r ?? Infinity);
    this.audio.contact(contact, Math.min(...radii), contact.x / this.world.arenaRadius);
  }

  /** Atualiza as leituras; com `force`, ignora o limite de frequência. */
  private refreshReadouts(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetry < TELEMETRY_INTERVAL_MS) return;
    this.lastTelemetry = now;
    if (this.running) this.updateChances(false);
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
