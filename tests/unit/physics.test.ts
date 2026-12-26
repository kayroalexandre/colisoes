import { describe, expect, it } from 'vitest';
import { timeToSphere, timeToWall } from '../../src/physics/ccd';
import { angularMomentum, kineticEnergy, linearMomentum } from '../../src/physics/invariants';
import type { Body, Contact } from '../../src/physics/types';
import { World } from '../../src/physics/world';
import { PRESETS } from '../../src/scenarios/presets';

const body = (patch: Partial<Body> = {}): Body => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  m: 1,
  r: 0.5,
  ...patch,
});
const ignore = () => {};

describe('tempo até o contato', () => {
  it('acerta a parede no instante exato', () => {
    expect(timeToWall(body({ vx: 2 }), 5)).toBeCloseTo(2.25, 12);
  });

  it('acerta a outra esfera no instante exato', () => {
    expect(timeToSphere(body({ vx: 1 }), body({ x: 4, vx: -1 }))).toBeCloseTo(1.5, 12);
  });

  it('nunca colide quando parada, afastando-se ou passando ao largo', () => {
    expect(timeToWall(body(), 5)).toBe(Infinity);
    expect(timeToSphere(body({ vx: -1 }), body({ x: 4, vx: 1 }))).toBe(Infinity);
    expect(timeToSphere(body({ vx: 1 }), body({ x: 4, y: 2 }))).toBe(Infinity);
  });

  it('encostada na parede: colide agora se sai, atravessa a corda se entra', () => {
    expect(timeToWall(body({ x: 4.5, vx: 1 }), 5)).toBe(0);
    expect(timeToWall(body({ x: 4.5, vx: -1 }), 5)).toBeCloseTo(9, 9);
  });
});

describe('colisões', () => {
  it('massas iguais de frente trocam as velocidades', () => {
    const world = new World(PRESETS.headon);
    world.jumpTo(world.nextEvent()!);
    expect(world.bodies[0].vx).toBeCloseTo(-1.5, 12);
    expect(world.bodies[1].vx).toBeCloseTo(4.2, 12);
  });

  it('entre esferas, conserva momento linear e as componentes tangenciais', () => {
    const world = new World(PRESETS.oblique);
    const before = linearMomentum(world.bodies);
    const contact = world.jumpTo(world.nextEvent()!)!;
    expect(contact.kind).toBe('ss');
    expect(linearMomentum(world.bodies).px).toBeCloseTo(before.px, 10);
    expect(linearMomentum(world.bodies).py).toBeCloseTo(before.py, 10);
    for (const b of contact.bodies) expect(b.vtAfter).toBeCloseTo(b.vtBefore, 10);
  });
});

describe('mundo', () => {
  it.each(Object.entries(PRESETS))(
    '%s: conserva E_c e L_z por 10 minutos simulados',
    (_, preset) => {
      const world = new World(preset);
      for (let i = 0; i < 36_000; i++) {
        world.step(1 / 60, ignore);
        const [a, b] = world.bodies;
        if (Math.hypot(a.x, a.y) > world.arenaRadius - a.r + 1e-9) throw new Error('E1 escapou');
        if (Math.hypot(b.x, b.y) > world.arenaRadius - b.r + 1e-9) throw new Error('E2 escapou');
        if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + b.r - 1e-9) throw new Error('sobreposição');
      }
      expect(world.time).toBeCloseTo(600, 6);
      expect(Math.abs(kineticEnergy(world.bodies) / world.referenceEnergy - 1)).toBeLessThan(1e-10);
      expect(Math.abs(angularMomentum(world.bodies) - world.referenceAngularMomentum)).toBeLessThan(
        1e-9,
      );
    },
  );

  it('o resultado não depende da taxa de quadros', () => {
    const fine = new World(PRESETS.oblique);
    const coarse = new World(PRESETS.oblique);
    for (let i = 0; i < 480; i++) fine.step(1 / 240, ignore);
    for (let i = 0; i < 20; i++) coarse.step(1 / 10, ignore);
    expect(fine.counts).toEqual(coarse.counts);
    expect(fine.bodies[0].x).toBeCloseTo(coarse.bodies[0].x, 9);
    expect(fine.bodies[1].y).toBeCloseTo(coarse.bodies[1].y, 9);
  });

  it('trajetória rasante com vários toques por quadro não atravessa a parede', () => {
    const world = new World({
      arenaRadius: 5,
      bodies: [body({ x: 4.499, vy: 12 }), body({ x: 0 })],
    });
    for (let i = 0; i < 600; i++) {
      const before = world.counts.w1;
      world.step(0.15, ignore);
      expect(world.counts.w1 - before).toBeGreaterThan(5);
    }
    expect(angularMomentum(world.bodies)).toBeCloseTo(world.referenceAngularMomentum, 8);
  });

  it("para exatamente no contato quando o ouvinte devolve 'stop'", () => {
    const world = new World(PRESETS.oblique);
    const t = world.nextEvent()!.t;
    world.step(10, () => 'stop');
    expect(world.time).toBeCloseTo(t, 12);
  });

  it('numera os contatos sem repetir', () => {
    const contacts: Contact[] = [];
    const world = new World(PRESETS.oblique);
    world.step(30, (c) => void contacts.push(c));
    expect(contacts.length).toBeGreaterThan(24);
    expect(new Set(contacts.map((c) => c.id)).size).toBe(contacts.length);
  });

  it('mudar raios ou arena refaz a referência e mantém as esferas separadas', () => {
    const world = new World(PRESETS.symmetric);
    world.setRadius(0, 0.9);
    world.setRadius(1, 0.9);
    world.setArenaRadius(1);
    const [a, b] = world.bodies;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(a.r + b.r);
    expect(angularMomentum(world.bodies)).toBe(world.referenceAngularMomentum);
  });

  it('arrastar para cima da outra esfera ou para fora nunca gera sobreposição', () => {
    const world = new World({ ...PRESETS.heavyLight, arenaRadius: 3 });
    for (let i = 0; i < 400; i++) {
      const angle = i * 0.7;
      world.place(i % 2 === 0 ? 0 : 1, {
        x: Math.cos(angle) * (i % 5),
        y: Math.sin(angle) * (i % 5),
      });
      const [a, b] = world.bodies;
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(a.r + b.r);
      expect(Math.hypot(a.x, a.y)).toBeLessThan(3 - a.r);
      expect(Math.hypot(b.x, b.y)).toBeLessThan(3 - b.r);
    }
  });
});
