import type { Body, Contact, Line, Point, WorldEvent } from '../physics/types';
import { FONT_SANS, type RenderContext } from './context';
import { bodyColor } from './palette';

export const SEVER_MS = 420;
const MARK_MS = 1400;
const FAREWELL_MS = 700;
const COMBO_MS = 900;
/** Cortes da mesma esfera com intervalo menor que este formam um combo */
const COMBO_GAP_MS = 700;

interface Severed {
  owner: number;
  anchor: Point;
  at: Point;
  ownerCenter: Point;
  bornAt: number;
}

interface Mark {
  contact: Contact;
  bornAt: number;
}

interface Farewell {
  body: Body;
  bornAt: number;
}

interface Combo {
  by: number;
  count: number;
  at: Point;
  bornAt: number;
}

/** Efeitos decorativos. Apenas mostram o que a física calculou, sem interferir nela. */
export class Effects {
  marks: Mark[] = [];
  severed: Severed[] = [];
  farewells: Farewell[] = [];
  combos: Combo[] = [];
  lineBornAt = new Map<number, number>();

  add(event: WorldEvent, now: number): void {
    if (event.type === 'contact') {
      this.marks.push({ contact: event.contact, bornAt: now });
    } else if (event.type === 'cut') {
      const { line, at, ownerCenter } = event;
      this.severed.push({
        owner: line.owner,
        anchor: { x: line.x, y: line.y },
        at,
        ownerCenter,
        bornAt: now,
      });
      this.addToCombo(event.by, at, now);
    } else if (event.type === 'eliminated') {
      this.farewells.push({ body: { ...event.body }, bornAt: now });
    }
  }

  /** Quantos cortes seguidos a esfera acumula agora */
  comboOf(id: number): number {
    return this.combos.find((c) => c.by === id)?.count ?? 0;
  }

  private addToCombo(by: number, at: Point, now: number): void {
    const last = this.combos.find((c) => c.by === by);
    const count = last && now - last.bornAt < COMBO_GAP_MS ? last.count + 1 : 1;
    this.combos = [...this.combos.filter((c) => c !== last), { by, count, at, bornAt: now }];
  }

  /** Descarta o que já terminou. Retorna `true` enquanto houver algo a animar. */
  update(now: number, lines: Line[]): boolean {
    const wasActive =
      this.marks.length + this.severed.length + this.farewells.length + this.combos.length > 0;
    this.marks = this.marks.filter((m) => now - m.bornAt < MARK_MS);
    this.severed = this.severed.filter((s) => now - s.bornAt < SEVER_MS);
    this.farewells = this.farewells.filter((f) => now - f.bornAt < FAREWELL_MS);
    this.combos = this.combos.filter((c) => now - c.bornAt < COMBO_MS);
    this.lineBornAt = new Map(lines.map((l) => [l.id, this.lineBornAt.get(l.id) ?? now]));
    return wasActive;
  }

  clear(): void {
    this.marks = [];
    this.severed = [];
    this.farewells = [];
    this.combos = [];
    this.lineBornAt.clear();
  }
}

/**
 * Marca de toque com a largura real da área de contato: na parede, um arco que segue a
 * curva do círculo; entre esferas, um traço sobre a tangente comum. Raspões deixam marcas
 * curtas e batidas de frente, longas.
 */
export function drawMarks({ ctx, camera, settings, effects, world, now }: RenderContext): void {
  if (!settings.showTouchMarks) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const { contact, bornAt } of effects.marks) {
    const fade = (1 - (now - bornAt) / MARK_MS) ** 2;
    const first = contact.bodies[0];
    const isWall = contact.kind === 'wall';
    const color = isWall && first ? bodyColor(first.id).base : '255, 255, 255';
    const a = contact.patch.radius;

    ctx.beginPath();
    if (isWall) {
      const { x, y } = camera.center;
      const angle = -Math.atan2(contact.ny, contact.nx);
      const half = a / world.arenaRadius;
      ctx.arc(x, y, world.arenaRadius * camera.scale + 1, angle - half, angle + half);
    } else {
      const p = camera.toScreen(contact.x - contact.tx * a, contact.y - contact.ty * a);
      const q = camera.toScreen(contact.x + contact.tx * a, contact.y + contact.ty * a);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.strokeStyle = `rgba(${color}, ${(fade * 0.22).toFixed(3)})`;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = `rgba(${color}, ${(fade * (isWall ? 1 : 0.7)).toFixed(3)})`;
    ctx.lineWidth = isWall ? 3 : 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

/** A esfera eliminada se dissolve num anel que se expande. */
export function drawFarewells({ ctx, camera, effects, now }: RenderContext): void {
  ctx.save();
  for (const { body, bornAt } of effects.farewells) {
    const t = Math.min(1, (now - bornAt) / FAREWELL_MS);
    const eased = 1 - (1 - t) ** 3;
    const { base } = bodyColor(body.id);
    const p = camera.toScreen(body.x, body.y);
    const r = body.r * camera.scale;
    ctx.fillStyle = `rgba(${base}, ${(0.5 * (1 - t) ** 3).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * (1 - eased * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${base}, ${(0.8 * (1 - t)).toFixed(3)})`;
    ctx.lineWidth = 2 * (1 - t) + 0.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * (1 + eased * 1.8), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Contagem de cortes seguidos, subindo a partir do último corte. */
export function drawCombos({ ctx, camera, effects, now }: RenderContext): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { by, count, at, bornAt } of effects.combos) {
    if (count < 3) continue;
    const t = Math.min(1, (now - bornAt) / COMBO_MS);
    const p = camera.toScreen(at.x, at.y);
    const size = Math.min(34, 15 + count * 1.1) * (1 + 0.35 * (1 - Math.min(1, t * 6)));
    ctx.font = `800 ${size.toFixed(1)}px ${FONT_SANS}`;
    ctx.fillStyle = `rgba(${bodyColor(by).light}, ${(1 - t ** 3).toFixed(3)})`;
    ctx.fillText(`×${count}`, p.x, p.y - 22 - t * 18);
  }
  ctx.restore();
}
