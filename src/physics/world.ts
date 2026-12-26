import { findNextEvent } from './ccd';
import { resolveSpheres, resolveWall } from './collisions';
import { angularMomentum, kineticEnergy } from './invariants';
import type {
  BodyIndex,
  BodyPair,
  CollisionEvent,
  CollisionKind,
  Contact,
  Point,
  Scene,
} from './types';

const EPS_TIME = 1e-12;
const MAX_EVENTS_PER_STEP = 512;
/** Folga mínima (m) mantida ao reposicionar esferas manualmente. */
const PLACEMENT_MARGIN = 1e-4;
const DRAG_MARGIN = 0.01;

export const LIMITS = {
  arenaRadius: { min: 3, max: 8 },
  mass: { min: 0.5, max: 20 },
  radius: { min: 0.1, max: 0.9 },
  /** Limite por componente ao digitar a velocidade (m/s) */
  velocityComponent: 15,
  /** Limite do módulo ao arrastar o vetor (m/s) */
  dragSpeed: 12,
} as const;

function cloneBodies(bodies: BodyPair): BodyPair {
  return [{ ...bodies[0] }, { ...bodies[1] }];
}

/** Retorne `'stop'` para congelar o tempo exatamente neste contato. */
export type ContactListener = (contact: Contact) => 'stop' | void;

/**
 * Sistema isolado: duas esferas num círculo rígido, sem gravidade nem atrito.
 * Não conhece DOM, canvas ou áudio, o que permite testá-lo sozinho.
 */
export class World {
  arenaRadius: number;
  bodies: BodyPair;
  time = 0;
  counts: Record<CollisionKind, number> = { ss: 0, w1: 0, w2: 0 };
  referenceEnergy = 0;
  referenceAngularMomentum = 0;
  private lastContactId = 0;

  constructor(scene: Scene) {
    this.arenaRadius = scene.arenaRadius;
    this.bodies = cloneBodies(scene.bodies);
    this.enforceConstraints();
  }

  /** Recomeça a contagem de tempo e eventos a partir de uma nova cena. */
  load(scene: Scene): void {
    this.arenaRadius = scene.arenaRadius;
    this.bodies = cloneBodies(scene.bodies);
    this.time = 0;
    this.counts = { ss: 0, w1: 0, w2: 0 };
    this.lastContactId = 0;
    this.enforceConstraints();
  }

  /** Fotografa os invariantes. Chame sempre que o usuário alterar o sistema. */
  resetBaseline(): void {
    this.referenceEnergy = kineticEnergy(this.bodies);
    this.referenceAngularMomentum = angularMomentum(this.bodies);
  }

  nextEvent(): CollisionEvent | null {
    return findNextEvent(this.bodies, this.arenaRadius);
  }

  /** Avança `dt` segundos resolvendo, em ordem, todos os contatos do intervalo. */
  step(dt: number, onContact: ContactListener): void {
    let remaining = dt;
    for (let i = 0; i < MAX_EVENTS_PER_STEP && remaining > EPS_TIME; i++) {
      const next = this.nextEvent();
      if (!next || next.t > remaining) {
        this.advance(remaining);
        return;
      }
      this.advance(next.t);
      remaining -= next.t;
      const contact = this.resolve(next.kind);
      if (contact && onContact(contact) === 'stop') return;
    }
    // Contatos demais no intervalo (esfera deslizando rente à parede): conclui o
    // tempo restante e devolve as esferas para dentro, sem travar a simulação.
    if (remaining > EPS_TIME) {
      this.advance(remaining);
      this.separate();
    }
  }

  /** Salta exatamente até o contato informado por `nextEvent`. */
  jumpTo(event: CollisionEvent): Contact | null {
    this.advance(event.t);
    return this.resolve(event.kind);
  }

  setArenaRadius(value: number): number {
    const min = Math.max(this.bodies[0].r + this.bodies[1].r + 0.4, 2.5);
    this.arenaRadius = Math.max(value, min);
    this.enforceConstraints();
    return this.arenaRadius;
  }

  setRadius(index: BodyIndex, value: number): number {
    const other = this.bodies[index === 0 ? 1 : 0];
    const max = Math.max(LIMITS.radius.min, this.arenaRadius * 0.9 - other.r);
    this.bodies[index].r = Math.min(value, max);
    this.enforceConstraints();
    return this.bodies[index].r;
  }

  setMass(index: BodyIndex, value: number): void {
    this.bodies[index].m = value;
    this.resetBaseline();
  }

  setVelocity(index: BodyIndex, vx: number, vy: number): void {
    const max = LIMITS.velocityComponent;
    this.bodies[index].vx = Math.max(-max, Math.min(max, vx));
    this.bodies[index].vy = Math.max(-max, Math.min(max, vy));
    this.resetBaseline();
  }

  /** Aponta a velocidade limitando o módulo e preservando a direção. */
  aim(index: BodyIndex, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    const k = speed > LIMITS.dragSpeed ? LIMITS.dragSpeed / speed : 1;
    this.setVelocity(index, vx * k, vy * k);
  }

  /** Move a esfera até o ponto válido mais próximo. Retorna `false` se não couber. */
  place(index: BodyIndex, target: Point): boolean {
    const body = this.bodies[index];
    const other = this.bodies[index === 0 ? 1 : 0];
    const limit = this.arenaRadius - body.r - DRAG_MARGIN;
    const reach = body.r + other.r + DRAG_MARGIN;

    let { x, y } = target;
    const clampToArena = () => {
      const d = Math.hypot(x, y);
      if (d > limit) {
        x *= limit / d;
        y *= limit / d;
      }
    };

    clampToArena();
    const dx = x - other.x;
    const dy = y - other.y;
    const d = Math.hypot(dx, dy);
    if (d < reach) {
      x = other.x + (d > 1e-9 ? dx / d : 1) * reach;
      y = other.y + (d > 1e-9 ? dy / d : 0) * reach;
      clampToArena();
      if (Math.hypot(x - other.x, y - other.y) < reach - 1e-6) return false;
    }

    body.x = x;
    body.y = y;
    this.resetBaseline();
    return true;
  }

  private advance(dt: number): void {
    for (const b of this.bodies) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.time += dt;
  }

  private resolve(kind: CollisionKind): Contact | null {
    const raw =
      kind === 'ss'
        ? resolveSpheres(this.bodies)
        : kind === 'w1'
          ? resolveWall(this.bodies[0], 0, this.arenaRadius)
          : resolveWall(this.bodies[1], 1, this.arenaRadius);
    if (!raw) return null;
    this.counts[kind]++;
    return { ...raw, id: ++this.lastContactId, time: this.time };
  }

  /** Aplica a separação e refaz a referência, pois mudar posições altera L_z. */
  private enforceConstraints(): void {
    this.separate();
    this.resetBaseline();
  }

  /** Afasta as esferas entre si e da parede até as duas restrições valerem juntas. */
  private separate(): void {
    const [b1, b2] = this.bodies;
    for (let i = 0; i < 64; i++) {
      let moved = false;

      let dx = b2.x - b1.x;
      let dy = b2.y - b1.y;
      let dist = Math.hypot(dx, dy);
      const reach = b1.r + b2.r;
      if (dist < reach) {
        const push = (reach - dist) * 0.5 + PLACEMENT_MARGIN;
        if (dist < 1e-9) [dx, dy, dist] = [1, 0, 1];
        b1.x -= (dx / dist) * push;
        b1.y -= (dy / dist) * push;
        b2.x += (dx / dist) * push;
        b2.y += (dy / dist) * push;
        moved = true;
      }

      for (const b of this.bodies) {
        const limit = this.arenaRadius - b.r;
        const d = Math.hypot(b.x, b.y);
        if (d > limit) {
          const k = (limit - PLACEMENT_MARGIN) / d;
          b.x *= k;
          b.y *= k;
          moved = true;
        }
      }
      if (!moved) return;
    }
  }
}
