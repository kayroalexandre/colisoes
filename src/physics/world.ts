import { findNextCollision, timeToCut, type CollisionEvent } from './ccd';
import { resolveSpheres, resolveWall } from './collisions';
import { angularMomentum, kineticEnergy } from './invariants';
import type { Body, Closing, Contact, Line, Material, Point, Scene, WorldEvent } from './types';

const EPS_TIME = 1e-12;
const MAX_EVENTS_PER_STEP = 2048;
/** Folga mínima (m) mantida ao reposicionar esferas manualmente. */
const PLACEMENT_MARGIN = 1e-4;
const DRAG_MARGIN = 0.01;

export const LINES_PER_TOUCH = 6;
/** Distância angular, na parede, entre as linhas ganhas no mesmo toque. */
const LINE_SPREAD = (12 * Math.PI) / 180;

/** Se a esfera se afastou menos que isto da parede (m), ela só rolou: é o mesmo toque. */
const LIFT_OFF = 0.02;

export const LIMITS = {
  arenaRadius: { min: 3, max: 12 },
  mass: { min: 0.5, max: 20 },
  radius: { min: 0.1, max: 0.9 },
  /** Limite por componente ao digitar a velocidade (m/s) */
  velocityComponent: 15,
  /** Limite do módulo ao arrastar o vetor (m/s) */
  dragSpeed: 12,
} as const;

/** Retorne `'stop'` para congelar o tempo exatamente neste evento. */
export type WorldListener = (event: WorldEvent) => 'stop' | void;

/** Primeira linha a ser cortada num intervalo. */
interface CutEvent {
  t: number;
  line: Line;
  by: Body;
}

/**
 * Esferas num círculo rígido, sem gravidade. O movimento segue apenas as leis da
 * mecânica: as linhas são detectadas, mas nunca empurram nem desviam ninguém.
 * Não conhece DOM, canvas ou áudio, o que permite testá-lo sozinho.
 */
export class World implements Scene {
  arenaRadius = 0;
  /** Raio com a arena toda aberta, antes de a parede avançar */
  openRadius = 0;
  /** Esferas em jogo. As eliminadas saem da lista. */
  bodies: Body[] = [];
  material: Material = { restitution: 1, friction: 0 };
  linesRule = false;
  closing: Closing | undefined;
  shieldUntil = 0;
  lines: Line[] = [];
  time = 0;
  counts = { spheres: 0, wall: 0, cuts: 0 };

  /** Energia e L_z de partida, mais tudo que saiu do sistema desde então. */
  private energyBudget = 0;
  private angularBudget = 0;
  /** Energia dissipada pelo atrito e pela restituição (J) */
  dissipated = 0;
  private lastContactId = 0;
  private lastLineId = 0;
  private closingStarted = false;
  /** Último toque de cada esfera na parede, para saber se ela chegou a se afastar */
  private lastWallTouch = new Map<number, Point>();

  constructor(scene: Scene) {
    this.load(scene);
  }

  /** Recomeça tempo, linhas e contagens a partir de uma nova cena. */
  load(scene: Scene): void {
    this.arenaRadius = this.openRadius = scene.arenaRadius;
    this.bodies = scene.bodies.map((b) => ({ ...b }));
    this.material = { ...scene.material };
    this.linesRule = scene.linesRule;
    this.closing = scene.closing;
    this.shieldUntil = scene.shieldUntil ?? 0;
    this.lines = [];
    this.time = 0;
    this.counts = { spheres: 0, wall: 0, cuts: 0 };
    this.lastContactId = 0;
    this.lastLineId = 0;
    this.lastWallTouch.clear();
    this.closingStarted = false;
    this.separate();
    // Direitos iguais: todas já saem com as linhas de um toque, no ponto mais próximo da parede.
    // Assim, ficar sem linhas significa sempre ter perdido.
    if (this.linesRule) for (const b of this.bodies) this.addLines(b, { nx: b.x, ny: b.y });
    this.resetBaseline();
  }

  /** Refaz as referências. Chame sempre que o usuário alterar o sistema. */
  resetBaseline(): void {
    this.energyBudget = kineticEnergy(this.bodies);
    this.angularBudget = angularMomentum(this.bodies);
    this.dissipated = 0;
  }

  /** Energia que o sistema deveria ter agora, descontado o que foi dissipado. */
  get expectedEnergy(): number {
    return this.energyBudget - this.dissipated;
  }

  /** Momento angular esperado, já contando o torque de atrito da parede. */
  get expectedAngularMomentum(): number {
    return this.angularBudget;
  }

  find(id: number): Body | undefined {
    return this.bodies.find((b) => b.id === id);
  }

  lineCount(id: number): number {
    return this.lines.reduce((sum, line) => sum + (line.owner === id ? 1 : 0), 0);
  }

  /** Rapidez com que a parede avança agora (m/s) */
  get wallSpeed(): number {
    const { closing } = this;
    if (!closing || !this.closingStarted || this.arenaRadius <= closing.minRadius) return 0;
    return closing.speed;
  }

  /** As linhas ainda estão protegidas da largada? */
  get shielded(): boolean {
    return this.time < this.shieldUntil - EPS_TIME;
  }

  nextCollision(): CollisionEvent | null {
    return findNextCollision(this.bodies, this.arenaRadius, this.wallSpeed);
  }

  /** Cópia independente, para olhar o futuro sem mexer no presente. */
  fork(): World {
    const copy = new World({ ...this, bodies: [] });
    copy.bodies = this.bodies.map((b) => ({ ...b }));
    copy.lines = this.lines.map((l) => ({ ...l }));
    copy.openRadius = this.openRadius;
    copy.time = this.time;
    copy.closingStarted = this.closingStarted;
    copy.lastLineId = this.lastLineId;
    copy.lastWallTouch = new Map(this.lastWallTouch);
    return copy;
  }

  /** Empurrão: muda a velocidade da esfera e soma essa energia à conta. */
  push(id: number, dvx: number, dvy: number): void {
    const body = this.find(id);
    if (!body) return;
    const energy = kineticEnergy(this.bodies);
    const angular = angularMomentum(this.bodies);
    body.vx += dvx;
    body.vy += dvy;
    this.energyBudget += kineticEnergy(this.bodies) - energy;
    this.angularBudget += angularMomentum(this.bodies) - angular;
  }

  /** Avança `dt` segundos resolvendo, em ordem, todos os eventos do intervalo. */
  step(dt: number, listener: WorldListener): void {
    let remaining = dt;
    for (let i = 0; i < MAX_EVENTS_PER_STEP && remaining > EPS_TIME; i++) {
      const phase = this.timeToPhaseChange();
      if (phase <= EPS_TIME) {
        if (this.changePhase(listener) === 'stop') return;
        continue;
      }
      const collision = this.nextCollision();
      const horizon = Math.min(collision?.t ?? Infinity, remaining, phase);
      const cut = this.nextCut(horizon);
      const t = cut?.t ?? horizon;
      this.advance(t);
      remaining -= t;

      if (cut) {
        if (this.applyCut(cut, listener) === 'stop') return;
      } else if (collision && collision.t <= horizon) {
        if (this.resolve(collision, listener) === 'stop') return;
      } else if (t < phase) return;
    }
    // Contatos demais no intervalo (esfera deslizando rente à parede): conclui o
    // tempo restante e devolve as esferas para dentro, sem travar a simulação.
    if (remaining > EPS_TIME) {
      this.advance(remaining);
      this.separate();
    }
  }

  setMaterial(patch: Partial<Material>): void {
    Object.assign(this.material, patch);
  }

  setArenaRadius(value: number): number {
    // Garante folga para todas as esferas circularem (e poderem se cruzar).
    const largest = Math.max(...this.bodies.map((b) => b.r));
    const min = Math.max(largest * (this.bodies.length > 2 ? 3 : 2.5), LIMITS.arenaRadius.min);
    this.arenaRadius = this.openRadius = Math.max(value, min);
    // As pontas presas acompanham a parede.
    for (const line of this.lines) {
      const k = this.arenaRadius / Math.hypot(line.x, line.y);
      line.x *= k;
      line.y *= k;
    }
    this.separate();
    this.resetBaseline();
    return this.arenaRadius;
  }

  setRadius(id: number, value: number): void {
    this.edit(id, (body) => {
      body.r = value;
      this.separate();
    });
  }

  setMass(id: number, value: number): void {
    this.edit(id, (body) => (body.m = value));
  }

  setVelocity(id: number, vx: number, vy: number): void {
    const max = LIMITS.velocityComponent;
    this.edit(id, (body) => {
      body.vx = Math.max(-max, Math.min(max, vx));
      body.vy = Math.max(-max, Math.min(max, vy));
    });
  }

  /** Aponta a velocidade limitando o módulo e preservando a direção. */
  aim(id: number, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    const k = speed > LIMITS.dragSpeed ? LIMITS.dragSpeed / speed : 1;
    this.setVelocity(id, vx * k, vy * k);
  }

  /** Move a esfera até o ponto válido mais próximo. Se não couber, fica onde está. */
  place(id: number, target: Point): void {
    this.edit(id, (body) => {
      const others = this.bodies.filter((b) => b !== body);
      const limit = this.arenaRadius - body.r - DRAG_MARGIN;
      let { x, y } = target;
      for (let i = 0; i < 24; i++) {
        const d = Math.hypot(x, y);
        if (d > limit) {
          x *= limit / d;
          y *= limit / d;
        }
        const hit = others.find(
          (o) => Math.hypot(x - o.x, y - o.y) < body.r + o.r + DRAG_MARGIN - 1e-6,
        );
        if (!hit) {
          body.x = x;
          body.y = y;
          return;
        }
        const reach = body.r + hit.r + DRAG_MARGIN;
        const gap = Math.hypot(x - hit.x, y - hit.y);
        const ux = gap > 1e-9 ? (x - hit.x) / gap : 1;
        const uy = gap > 1e-9 ? (y - hit.y) / gap : 0;
        x = hit.x + ux * reach;
        y = hit.y + uy * reach;
      }
    });
  }

  private edit(id: number, change: (body: Body) => void): void {
    const body = this.find(id);
    if (!body) return;
    change(body);
    this.resetBaseline();
  }

  /** Tempo até a próxima troca de fase: fim da proteção, parede começando ou parando. */
  private timeToPhaseChange(): number {
    const shield = this.shielded ? this.shieldUntil - this.time : Infinity;
    return Math.min(shield, this.timeToClosingChange());
  }

  private timeToClosingChange(): number {
    const { closing } = this;
    if (!closing || this.arenaRadius <= closing.minRadius) return Infinity;
    if (!this.closingStarted) return Math.max(0, closing.after - this.time);
    return (this.arenaRadius - closing.minRadius) / closing.speed;
  }

  private changePhase(listener: WorldListener): 'stop' | void {
    if (!this.closing) return;
    if (this.closingStarted) {
      this.arenaRadius = this.closing.minRadius;
      return;
    }
    this.closingStarted = true;
    this.time = Math.max(this.time, this.closing.after);
    return listener({ type: 'closing' });
  }

  private advance(dt: number): void {
    const { wallSpeed } = this;
    if (wallSpeed > 0) {
      const radius = this.arenaRadius - wallSpeed * dt;
      const k = radius / this.arenaRadius;
      this.arenaRadius = radius;
      for (const line of this.lines) {
        line.x *= k;
        line.y *= k;
      }
    }
    for (const b of this.bodies) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * dt;
    }
    this.time += dt;
  }

  private nextCut(horizon: number): CutEvent | null {
    if (this.shielded) return null;
    let next: CutEvent | null = null;
    let limit = horizon;
    const shrink = this.wallSpeed / this.arenaRadius;
    for (const line of this.lines) {
      const owner = this.find(line.owner);
      if (!owner) continue;
      for (const by of this.bodies) {
        if (by === owner) continue;
        const t = timeToCut(by, line, owner, limit, shrink);
        if (t < limit || (t === limit && !next)) {
          next = { t, line, by };
          limit = t;
        }
      }
    }
    return next;
  }

  private applyCut({ line, by }: CutEvent, listener: WorldListener): 'stop' | void {
    const owner = this.find(line.owner);
    if (!owner) return;
    this.lines = this.lines.filter((l) => l !== line);
    this.counts.cuts++;

    const lx = owner.x - line.x;
    const ly = owner.y - line.y;
    const s = ((by.x - line.x) * lx + (by.y - line.y) * ly) / (lx * lx + ly * ly);
    const k = Math.max(0, Math.min(1, s));
    const cut = listener({
      type: 'cut',
      line,
      by: by.id,
      at: { x: line.x + lx * k, y: line.y + ly * k },
      ownerCenter: { x: owner.x, y: owner.y },
    });
    if (this.lineCount(owner.id) > 0) return cut;

    this.bodies = this.bodies.filter((b) => b !== owner);
    // A esfera leva sua energia e seu momento embora: a conta recomeça sem ela.
    this.resetBaseline();
    return listener({ type: 'eliminated', body: owner }) ?? cut;
  }

  private resolve({ a, b }: CollisionEvent, listener: WorldListener): 'stop' | void {
    const { wallSpeed } = this;
    const energyBefore = kineticEnergy(this.bodies);
    const before = { ...a };
    const angularBefore = angularMomentum(this.bodies);
    const raw = b
      ? resolveSpheres(a, b, this.material)
      : resolveWall(a, this.arenaRadius, this.material, wallSpeed);
    if (!raw) return;

    // Batendo numa parede que avança, a esfera também recebe trabalho dela, como o ar numa
    // bomba de bicicleta. A perda é a que um observador andando com a parede mediria.
    const change = kineticEnergy(this.bodies) - energyBefore;
    const normalChange = (a.vx - before.vx) * raw.nx + (a.vy - before.vy) * raw.ny;
    const work = b ? 0 : -a.m * normalChange * wallSpeed;
    this.dissipated += work - change;
    this.energyBudget += work;
    // Só o atrito da parede, que é externa ao sistema, pode mudar o momento angular.
    if (!b) this.angularBudget += angularMomentum(this.bodies) - angularBefore;

    this.counts[raw.kind]++;
    if (!b) {
      if (this.linesRule && this.liftedOff(a)) this.addLines(a, raw);
      this.lastWallTouch.set(a.id, { x: a.x, y: a.y });
    } else {
      this.lastWallTouch.delete(a.id);
      this.lastWallTouch.delete(b.id);
    }
    const contact: Contact = { ...raw, id: ++this.lastContactId, time: this.time };
    return listener({ type: 'contact', contact });
  }

  /** Entre dois toques a esfera anda em linha reta: o meio dessa corda é onde mais se afastou. */
  private liftedOff({ id, x, y, r }: Body): boolean {
    const last = this.lastWallTouch.get(id);
    if (!last) return true;
    const closest = Math.hypot((x + last.x) / 2, (y + last.y) / 2);
    return this.arenaRadius - r - closest > LIFT_OFF;
  }

  private addLines(owner: Body, { nx, ny }: Pick<Contact, 'nx' | 'ny'>): void {
    const center = Math.atan2(ny, nx);
    for (let i = 0; i < LINES_PER_TOUCH; i++) {
      const angle = center + (i - (LINES_PER_TOUCH - 1) / 2) * LINE_SPREAD;
      this.lines.push({
        id: ++this.lastLineId,
        owner: owner.id,
        x: Math.cos(angle) * this.arenaRadius,
        y: Math.sin(angle) * this.arenaRadius,
      });
    }
  }

  /** Afasta as esferas entre si e da parede até todas as restrições valerem juntas. */
  private separate(): void {
    for (let i = 0; i < 200; i++) {
      let moved = false;
      this.bodies.forEach((a, index) => {
        for (const b of this.bodies.slice(index + 1)) {
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let dist = Math.hypot(dx, dy);
          const reach = a.r + b.r;
          if (dist >= reach) continue;
          const push = (reach - dist) * 0.5 + PLACEMENT_MARGIN;
          if (dist < 1e-9) [dx, dy, dist] = [1, 0, 1];
          a.x -= (dx / dist) * push;
          a.y -= (dy / dist) * push;
          b.x += (dx / dist) * push;
          b.y += (dy / dist) * push;
          moved = true;
        }
      });
      for (const b of this.bodies) {
        const limit = this.arenaRadius - b.r;
        const d = Math.hypot(b.x, b.y);
        if (d <= limit) continue;
        const k = (limit - PLACEMENT_MARGIN) / d;
        b.x *= k;
        b.y *= k;
        moved = true;
      }
      if (!moved) return;
    }
  }
}
