/** Regras da disputa sobre a física: quem joga, a atração e os pilotos. Não conhece a tela. */
import type { Brain } from '../ai/brain';
import { choosePull, SKILLS, type Level } from '../ai/pilot';
import type { Point } from '../physics/types';
import type { World } from '../physics/world';

/**
 * Atração: como a gravidade, acelera igual qualquer massa (m/s²). É fraca perto da velocidade
 * das esferas, então só curva, freia ou apressa aos poucos: a inércia continua mandando.
 */
const PULL = 3;
/** A atração não acelera além disto (m/s) */
const TOP_SPEED = 7;
/** Por quanto tempo o fôlego cheio sustenta a atração, e quanto leva para voltar (s) */
const STAMINA_LASTS = 1.5;
const STAMINA_RETURNS = 4;
/** Fôlego mínimo para começar a puxar, que evita ficar picotando no fim */
const MIN_STAMINA = 0.12;
/** Fôlego ganho por linha cortada: atacar rende mais controle */
const CUT_BONUS = 0.08;
/** Futuros imaginados por passo, somando todos os pilotos */
const THOUGHTS_PER_STEP = 2;
/** Passo máximo ao aplicar a força (s) */
export const FORCE_STEP = 1 / 60;

/** Aplica a atração por um instante curto, na direção unitária dada. */
function pull(world: World, id: number, direction: Point, dt: number): void {
  const body = world.find(id);
  if (!body) return;
  const vx = body.vx + direction.x * PULL * dt;
  const vy = body.vy + direction.y * PULL * dt;
  const speed = Math.hypot(vx, vy);
  const limit = Math.max(TOP_SPEED, Math.hypot(body.vx, body.vy));
  const k = speed > limit ? limit / speed : 1;
  world.push(id, vx * k - body.vx, vy * k - body.vy);
}

export class Match {
  /** Fôlego de cada esfera, de 0 a 1 */
  readonly stamina = new Map<number, number>();
  /** Direção em que cada esfera está sendo puxada agora */
  readonly pulls = new Map<number, Point>();
  /** Ponto que atrai a esfera de quem joga enquanto o toque é mantido */
  target: Point | null = null;
  private readonly nextThought = new Map<number, number>();
  /** Decisão em andamento, dividida entre vários passos */
  private thinking: { id: number; steps: ReturnType<typeof choosePull> } | null = null;

  constructor(
    private readonly world: World,
    /** Esfera controlada por quem joga, ou `null` para só assistir */
    readonly player: number | null,
    private readonly levelOf: Level | ((id: number) => Level | 'idle' | 'random'),
    private readonly brain?: Brain,
  ) {
    for (const { id } of world.bodies) {
      this.stamina.set(id, 1);
      this.nextThought.set(id, 0.3 + Math.random());
    }
  }

  /** Chame antes de avançar a física em `dt`. */
  update(dt: number): void {
    const { world, pulls } = this;
    this.steerPlayer();
    this.think();
    for (const { id } of world.bodies) {
      const stamina = this.stamina.get(id) ?? 0;
      const direction = pulls.get(id);
      if (!direction) {
        this.stamina.set(id, Math.min(1, stamina + dt / STAMINA_RETURNS));
        continue;
      }
      pull(world, id, direction, Math.min(dt, stamina * STAMINA_LASTS));
      const left = Math.max(0, stamina - dt / STAMINA_LASTS);
      this.stamina.set(id, left);
      if (left === 0) {
        pulls.delete(id);
        if (id === this.player) this.target = null; // sem fôlego: é preciso tocar de novo
      }
    }
  }

  rewardCut(by: number): void {
    this.stamina.set(by, Math.min(1, (this.stamina.get(by) ?? 0) + CUT_BONUS));
  }

  private steerPlayer(): void {
    if (this.player === null) return;
    const body = this.world.find(this.player);
    const { target, pulls } = this;
    if (!body || !target) {
      pulls.delete(this.player);
      return;
    }
    if (!pulls.has(this.player) && (this.stamina.get(this.player) ?? 0) < MIN_STAMINA) return;
    const x = target.x - body.x;
    const y = target.y - body.y;
    const distance = Math.hypot(x, y);
    // Em cima do ponto a direção perderia o sentido; ela mantém a última.
    if (distance > body.r * 0.5) {
      pulls.set(this.player, { x: x / distance, y: y / distance });
    }
  }

  /** Um piloto pensa por vez, poucos futuros por passo. */
  private think(): void {
    if (!this.thinking) {
      const due = this.world.bodies.find(
        ({ id }) => id !== this.player && this.world.time >= (this.nextThought.get(id) ?? 0),
      );
      if (due) this.startThinking(due.id);
    }
    for (let i = 0; i < THOUGHTS_PER_STEP && this.thinking; i++) {
      const { id, steps } = this.thinking;
      const { done, value } = steps.next();
      if (!done) continue;
      this.thinking = null;
      if (value) this.pulls.set(id, value);
      else this.pulls.delete(id);
    }
  }

  private startThinking(id: number): void {
    const { world, pulls } = this;
    const level = typeof this.levelOf === 'string' ? this.levelOf : this.levelOf(id);
    if (level === 'idle') return;
    const skill = level === 'random' ? { ...SKILLS.easy, mistakes: 1 } : SKILLS[level];
    // Um pouco de variação evita que todos ajam em coro.
    this.nextThought.set(id, world.time + skill.reaction * (0.7 + Math.random() * 0.6));
    const stamina = this.stamina.get(id) ?? 0;
    if (!pulls.has(id) && stamina < MIN_STAMINA) return;
    const hold = Math.min(skill.foresight, stamina * STAMINA_LASTS);
    this.thinking = { id, steps: choosePull(world, id, skill, { hold, pull }, this.brain) };
  }
}
