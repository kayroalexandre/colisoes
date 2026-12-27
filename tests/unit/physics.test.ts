import { describe, expect, it } from 'vitest';
import { timeToCut, timeToSphere, timeToWall } from '../../src/physics/ccd';
import { angularMomentum, kineticEnergy, linearMomentum } from '../../src/physics/invariants';
import { contactPatch, sphereCurvatureRadius, wallCurvatureRadius } from '../../src/physics/patch';
import type { Body, Contact, Line, Scene, WorldEvent } from '../../src/physics/types';
import { effectiveRestitution } from '../../src/physics/collisions';
import { LINES_PER_TOUCH, World } from '../../src/physics/world';
import { PRESETS } from '../../src/scenarios/presets';

const body = (patch: Partial<Body> = {}): Body => ({
  id: 0,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  m: 1,
  r: 0.5,
  spin: 0,
  angle: 0,
  ...patch,
});
const scene = (bodies: Body[], patch: Partial<Scene> = {}): Scene => ({
  arenaRadius: 5,
  bodies,
  material: { restitution: 1, friction: 0 },
  linesRule: false,
  ...patch,
});
const ignore = () => {};

function collect(world: World, dt: number): WorldEvent[] {
  const events: WorldEvent[] = [];
  world.step(dt, (e) => void events.push(e));
  return events;
}
function firstContact(world: World): Contact {
  let found: Contact | undefined;
  world.step(60, (e) => {
    if (e.type !== 'contact') return;
    found = e.contact;
    return 'stop';
  });
  return found!;
}

describe('tempo até o contato', () => {
  it('acerta parede e esfera no instante exato', () => {
    expect(timeToWall(body({ vx: 2 }), 5)).toBeCloseTo(2.25, 12);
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

describe('corte das linhas', () => {
  const line: Line = { id: 1, owner: 1, x: -5, y: 0 };

  it('conta a partir da superfície da esfera, não do centro', () => {
    const owner = body({ id: 1, x: 4 });
    expect(timeToCut(body({ y: 2, vy: -1 }), line, owner, 10)).toBeCloseTo(1.5, 6);
  });

  it('ignora quem passa além das pontas', () => {
    const owner = body({ id: 1, x: 0 });
    expect(timeToCut(body({ x: 2, y: 2, vy: -1 }), line, owner, 10)).toBe(Infinity);
  });

  it('coincide com a força bruta em situações sorteadas', () => {
    const rnd = (scale: number) => (Math.random() - 0.5) * scale;
    let hits = 0;
    for (let i = 0; i < 300; i++) {
      const owner = body({ id: 1, x: rnd(6), y: rnd(6), vx: rnd(8), vy: rnd(8) });
      const by = body({ x: rnd(6), y: rnd(6), vx: rnd(8), vy: rnd(8), r: 0.3 });
      const gapAt = (t: number) => {
        const [px, py] = [by.x + by.vx * t - line.x, by.y + by.vy * t - line.y];
        const [lx, ly] = [owner.x + owner.vx * t - line.x, owner.y + owner.vy * t - line.y];
        const s = Math.max(0, Math.min(1, (px * lx + py * ly) / (lx * lx + ly * ly)));
        return Math.hypot(px - lx * s, py - ly * s) - by.r;
      };
      let brute = Infinity;
      for (let t = 0; t <= 1; t += 0.0005) {
        if (gapAt(t) <= 0) {
          brute = t;
          break;
        }
      }
      const exact = timeToCut(by, line, owner, 1);
      if (brute === Infinity) {
        // A força bruta pode perder um raspão entre duas amostras; o inverso não pode.
        if (exact !== Infinity) expect(gapAt(exact)).toBeLessThan(1e-6);
      } else {
        hits++;
        expect(Math.abs(exact - brute)).toBeLessThan(0.0006);
      }
    }
    expect(hits).toBeGreaterThan(50);
  });
});

describe('área de toque', () => {
  it('é maior na parede côncava do que entre esferas iguais', () => {
    const wall = contactPatch(wallCurvatureRadius(0.4, 5), 1, 4);
    const spheres = contactPatch(sphereCurvatureRadius(0.4, 0.4), 1, 4);
    expect(wall.radius).toBeGreaterThan(spheres.radius);
  });

  it('cresce com a força e encolhe num raspão', () => {
    const touch = (vx: number, vy: number) =>
      firstContact(new World(scene([body({ vx, vy, x: 3 })])));
    const frontal = touch(4, 0);
    const grazing = touch(0.4, 3.98);
    expect(frontal.angleDeg).toBeCloseTo(0, 6);
    expect(grazing.angleDeg).toBeGreaterThan(40);
    expect(grazing.patch.radius).toBeLessThan(frontal.patch.radius);
  });
});

describe('colisões', () => {
  it('massas iguais de frente trocam as velocidades', () => {
    const world = new World(PRESETS.headon.create());
    firstContact(world);
    expect(world.bodies[0]!.vx).toBeCloseTo(-1.5, 12);
    expect(world.bodies[1]!.vx).toBeCloseTo(4.2, 12);
  });

  it('com atrito, uma batida de lado gera rotação e conserva momento linear e angular', () => {
    const world = new World({
      ...PRESETS.oblique.create(),
      material: { restitution: 1, friction: 0.3 },
    });
    const [p, l] = [linearMomentum(world.bodies), angularMomentum(world.bodies)];
    const contact = firstContact(world);
    expect(contact.kind).toBe('spheres');
    expect(world.bodies[0]!.spin).not.toBe(0);
    expect(linearMomentum(world.bodies).px).toBeCloseTo(p.px, 10);
    expect(linearMomentum(world.bodies).py).toBeCloseTo(p.py, 10);
    expect(angularMomentum(world.bodies)).toBeCloseTo(l, 10);
    expect(world.dissipated).toBeGreaterThan(0);
  });

  it('atrito forte faz a esfera rolar na parede, sem deslizar', () => {
    const world = new World(
      scene([body({ x: 3, vx: 3, vy: 3 })], { material: { restitution: 1, friction: 5 } }),
    );
    const [b] = firstContact(world).bodies;
    expect(b!.vtAfter + b!.spinAfter * 0.5).toBeCloseTo(0, 10);
  });
});

describe('mundo', () => {
  const cases = Object.entries(PRESETS).map(([key, p]) => [key, p.create()] as const);

  it.each(cases)(
    '%s: a conta de energia e momento fecha, sem fuga nem sobreposição',
    (_, start) => {
      const world = new World({ ...start, linesRule: false });
      for (let i = 0; i < 12_000; i++) {
        world.step(1 / 60, ignore);
        world.bodies.forEach((a, k) => {
          if (Math.hypot(a.x, a.y) > world.arenaRadius - a.r + 1e-9) throw new Error('escapou');
          for (const b of world.bodies.slice(k + 1)) {
            if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + b.r - 1e-9)
              throw new Error('sobreposição');
          }
        });
      }
      expect(world.time).toBeCloseTo(200, 6);
      expect(kineticEnergy(world.bodies)).toBeCloseTo(world.expectedEnergy, 8);
      expect(angularMomentum(world.bodies)).toBeCloseTo(world.expectedAngularMomentum, 8);
    },
  );

  it('o resultado não depende da taxa de quadros, nem com cortes e eliminações', () => {
    const start = PRESETS.survival.create();
    const run = (dt: number) => {
      const world = new World(start);
      const log: string[] = [];
      for (let i = 0; i < Math.round(3 / dt); i++) {
        for (const e of collect(world, dt)) log.push(e.type);
      }
      return { log, lines: world.lines.length };
    };
    expect(run(1 / 20)).toEqual(run(1 / 240));
  });

  it('trajetória rasante com vários toques por quadro não atravessa a parede', () => {
    const world = new World(scene([body({ x: 4.499, vy: 12 })]));
    for (let i = 0; i < 600; i++) {
      const before = world.counts.wall;
      world.step(0.15, ignore);
      expect(world.counts.wall - before).toBeGreaterThan(5);
    }
    expect(angularMomentum(world.bodies)).toBeCloseTo(world.expectedAngularMomentum, 8);
  });

  it('arrastar e redimensionar nunca geram sobreposição', () => {
    const world = new World(PRESETS.survival.create());
    for (let i = 0; i < 400; i++) {
      const angle = i * 0.7;
      const id = i % 6;
      world.place(id, { x: Math.cos(angle) * (i % 7), y: Math.sin(angle) * (i % 7) });
      if (i % 50 === 0) world.setRadius(id, 0.9);
      if (i % 90 === 0) world.setArenaRadius(3);
      world.bodies.forEach((a, k) => {
        expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(world.arenaRadius - a.r + 1e-9);
        for (const b of world.bodies.slice(k + 1)) {
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(a.r + b.r - 1e-9);
        }
      });
    }
  });
});

describe('regra das linhas', () => {
  it('cada toque na parede prende 6 linhas da própria esfera', () => {
    const world = new World(scene([body({ vx: 5 })], { linesRule: true }));
    expect(world.lineCount(0)).toBe(6); // as da largada
    world.step(1, ignore);
    expect(world.lineCount(0)).toBe(12);
    for (const line of world.lines) expect(Math.hypot(line.x, line.y)).toBeCloseTo(5, 12);
    world.step(2, ignore);
    expect(world.lineCount(0)).toBe(18);
  });

  it('outra esfera corta as linhas, a dona some ao ficar sem nenhuma, e o corte não desvia ninguém', () => {
    const world = new World(
      scene([body({ id: 0, x: 4, vx: 2 }), body({ id: 1, x: 1, y: 4 })], { linesRule: true }),
    );
    world.step(2.8, ignore);
    expect(world.lineCount(0)).toBe(2 * LINES_PER_TOUCH);
    world.setVelocity(1, 0, -5);
    const events = collect(world, 1.5);
    expect(events.filter((e) => e.type === 'cut')).toHaveLength(2 * LINES_PER_TOUCH);
    expect(events.at(-1)?.type).toBe('eliminated');
    expect(world.bodies.map((b) => b.id)).toEqual([1]);
    expect(world.bodies[0]).toMatchObject({ x: 1, vx: 0, vy: -5 });
  });

  it('na largada protegida nada é cortado, e o fim da proteção é exato', () => {
    const bodies = [body({ id: 0, x: 4, vx: 2 }), body({ id: 1, x: 2.5, y: 4, vy: -1.5 })];
    const cutTimes = (shieldUntil: number) => {
      const world = new World(scene(bodies, { linesRule: true, shieldUntil }));
      const times: number[] = [];
      world.step(8, (e) => {
        if (e.type === 'cut') times.push(world.time);
      });
      return times;
    };
    expect(cutTimes(0).some((t) => t < 3)).toBe(true);
    expect(cutTimes(3).length).toBeGreaterThan(0);
    expect(Math.min(...cutTimes(3))).toBeGreaterThanOrEqual(3 - 1e-9);
  });

  it('rolar rente à parede é um toque só e não trava a simulação', () => {
    const world = new World(
      scene([body({ x: 4.4, vx: 0.4, vy: 3 })], {
        linesRule: true,
        material: { restitution: 0.6, friction: 0.1 },
      }),
    );
    world.step(60, ignore);
    expect(world.time).toBeCloseTo(60, 6);
    expect(world.counts.wall).toBeGreaterThan(100);
    expect(world.lines.length).toBeLessThan(60);
  });

  it('batida leve quase não perde energia, batida forte usa a elasticidade do material', () => {
    expect(effectiveRestitution(0.8, 0.01)).toBe(1);
    expect(effectiveRestitution(0.8, 2)).toBeCloseTo(0.8, 12);
  });

  it('direitos iguais: todas saem com 6 linhas, e ninguém segue em jogo sem nenhuma', () => {
    for (let game = 0; game < 40; game++) {
      const world = new World(PRESETS.survival.create());
      for (const b of world.bodies) expect(world.lineCount(b.id)).toBe(LINES_PER_TOUCH);
      while (world.bodies.length > 1 && world.time < 90) {
        world.step(0.05, ignore);
        for (const b of world.bodies) expect(world.lineCount(b.id)).toBeGreaterThan(0);
      }
    }
  });

  it('quem nunca toca a parede também pode perder', () => {
    const world = new World(
      scene([body({ id: 0 }), body({ id: 1, x: 3.5, y: 4 * -0.6, vy: 2 })], { linesRule: true }),
    );
    const events = collect(world, 3);
    expect(events.some((e) => e.type === 'eliminated' && e.body.id === 0)).toBe(true);
  });

  it('partidas terminam com um vencedor, sem favorecer nenhuma esfera', () => {
    const wins = [0, 0, 0, 0, 0, 0];
    let endless = 0;
    for (let game = 0; game < 200; game++) {
      const world = new World(PRESETS.survival.create());
      while (world.bodies.length > 1 && world.time < 400) world.step(0.1, ignore);
      if (world.bodies.length === 1) wins[world.bodies[0]!.id]!++;
      else endless++;
    }
    // Às vezes as duas últimas orbitam sem se cruzar. É física legítima, sem interferência.
    expect(endless).toBeLessThan(40);
    // Esperado: cerca de 32 cada. O limite fica a uns 4 desvios padrão.
    for (const count of wins) expect(count).toBeGreaterThan(10);
  });
});

describe('parede que avança', () => {
  const closing = { after: 1, speed: 0.2, minRadius: 3 };

  it('acerta o instante do encontro, mesmo com a esfera parada', () => {
    expect(timeToWall(body({ vx: 2 }), 5, 0.5)).toBeCloseTo(4.5 / 2.5, 12);
    expect(timeToWall(body({ x: 1 }), 5, 0.5)).toBeCloseTo(7, 12);
  });

  it('transfere trabalho às esferas, com a conta de energia fechada e sem fuga', () => {
    const world = new World({
      ...PRESETS.oblique.create(),
      closing,
      material: { restitution: 0.95, friction: 0.2 },
    });
    for (let i = 0; i < 1800; i++) {
      world.step(1 / 60, ignore);
      for (const b of world.bodies) {
        expect(Math.hypot(b.x, b.y)).toBeLessThanOrEqual(world.arenaRadius - b.r + 1e-9);
      }
    }
    expect(world.arenaRadius).toBe(3);
    expect(kineticEnergy(world.bodies)).toBeCloseTo(world.expectedEnergy, 8);
    expect(angularMomentum(world.bodies)).toBeCloseTo(world.expectedAngularMomentum, 8);
    expect(world.dissipated).toBeGreaterThan(0);
  });

  it('com batida elástica, uma parede avançando acelera a esfera em 2u', () => {
    const world = new World(scene([body({ vx: 2 })], { closing: { ...closing, after: 0 } }));
    firstContact(world);
    expect(world.bodies[0]!.vx).toBeCloseTo(-2.4, 12);
  });

  it('a cópia para prever o futuro não altera o presente', () => {
    const world = new World(PRESETS.survival.create());
    world.step(5, ignore);
    const before = JSON.stringify([world.bodies, world.lines, world.time]);
    const copy = world.fork();
    copy.push(copy.bodies[0]!.id, 2, 0);
    copy.step(3, ignore);
    expect(JSON.stringify([world.bodies, world.lines, world.time])).toBe(before);
    const twin = world.fork();
    twin.step(2, ignore);
    world.step(2, ignore);
    expect(twin.bodies).toEqual(world.bodies);
  });
});
