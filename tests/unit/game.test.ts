import { describe, expect, it } from 'vitest';
import { TRAINED_BRAIN, winChances } from '../../src/ai/brain';
import { describeBodies, FEATURE_COUNT } from '../../src/ai/features';
import { SKILLS } from '../../src/ai/pilot';
import { tune } from '../../src/audio/collision-audio';
import { Match } from '../../src/game/match';
import { parseRecord, pointsFor, withResult } from '../../src/game/record';
import { kineticEnergy } from '../../src/physics/invariants';
import { World } from '../../src/physics/world';
import { PRESETS } from '../../src/scenarios/presets';

const STEP = 1 / 60;
const ignore = () => {};

/** Uma esfera sozinha no centro, indo para a direita a 2 m/s. */
function solo() {
  const world = new World(PRESETS.survival.create());
  world.bodies = world.bodies.slice(0, 1);
  Object.assign(world.bodies[0]!, { x: 0, y: 0, vx: 2, vy: 0 });
  world.resetBaseline();
  const id = world.bodies[0]!.id;
  return { world, id, body: world.bodies[0]!, match: new Match(world, id, 'normal') };
}

const run = (world: World, match: Match, seconds: number) => {
  for (let i = 0; i < seconds / STEP - 1e-9; i++) {
    match.update(STEP);
    world.step(STEP, ignore);
  }
};

describe('atração', () => {
  it('curva aos poucos, sem anular a velocidade que a esfera já tinha', () => {
    const { world, body, match } = solo();
    match.target = { x: 0, y: 100 };
    run(world, match, 0.5);
    expect(body.vx).toBeCloseTo(2, 1);
    expect(body.vy).toBeGreaterThan(1.3);
    expect(body.vy).toBeLessThan(1.6);
  });

  it('puxar contra o movimento freia, e soltar mantém a inércia', () => {
    const { world, body, match } = solo();
    match.target = { x: -100, y: 0 };
    run(world, match, 0.3);
    const { vx } = body;
    expect(vx).toBeLessThan(1.3);
    expect(vx).toBeGreaterThan(0.9);
    match.target = null;
    run(world, match, 0.5);
    expect(body.vx).toBe(vx);
  });

  it('o fôlego acaba, solta sozinho e volta com o tempo', () => {
    const { world, id, match } = solo();
    match.target = { x: 100, y: 0 };
    run(world, match, 1.6);
    expect(match.target).toBeNull();
    expect(match.stamina.get(id)).toBeLessThan(0.1);
    run(world, match, 4.2);
    expect(match.stamina.get(id)).toBe(1);
  });

  it('mantém a conta de energia fechada numa partida com todos os pilotos', () => {
    const world = new World(PRESETS.survival.create());
    const match = new Match(world, null, 'easy');
    for (let i = 0; i < 1200 && world.bodies.length === 6; i++) {
      match.update(STEP);
      world.step(STEP, ignore);
      if (world.bodies.length === 6) {
        expect(kineticEnergy(world.bodies)).toBeCloseTo(world.expectedEnergy, 6);
      }
    }
  });
});

describe('inteligência artificial', () => {
  it('a rede treinada combina com as medidas e distribui 100% de chance', () => {
    expect(TRAINED_BRAIN[0]?.weights[0]).toHaveLength(FEATURE_COUNT);
    const world = new World(PRESETS.survival.create());
    world.step(8, ignore);
    for (const row of describeBodies(world)) {
      expect(row).toHaveLength(FEATURE_COUNT);
      expect(row.every(Number.isFinite)).toBe(true);
    }
    const total = [...winChances(world).values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it('não olha a cor: trocar os números das esferas não muda as chances', () => {
    const world = new World(PRESETS.survival.create());
    world.step(3, ignore);
    const before = [...winChances(world).values()];
    const rename = (id: number) => 5 - id;
    for (const b of world.bodies) b.id = rename(b.id);
    for (const l of world.lines) l.owner = rename(l.owner);
    expect([...winChances(world).values()]).toEqual(before);
  });

  it('o piloto difícil vence muito mais que o acaso contra pilotos fáceis', () => {
    let wins = 0;
    const games = 48;
    for (let game = 0; game < games; game++) {
      const world = new World(PRESETS.survival.create());
      const match = new Match(world, null, (id) => (id === 0 ? 'hard' : 'easy'));
      while (world.bodies.length > 1 && world.time < 180) {
        match.update(1 / 30);
        world.step(1 / 30, (e) => {
          if (e.type === 'cut') match.rewardCut(e.by);
        });
      }
      if (world.bodies.length === 1 && world.bodies[0]!.id === 0) wins++;
    }
    // Pelo acaso seriam 8 de 48; chegar a 17 por sorte tem chance menor que 1 em 1000.
    expect(wins).toBeGreaterThan(16);
  }, 60_000);

  it('os níveis ficam cada vez mais atentos', () => {
    const { easy, normal, hard } = SKILLS;
    expect(easy.reaction).toBeGreaterThan(normal.reaction);
    expect(normal.reaction).toBeGreaterThan(hard.reaction);
  });
});

describe('histórico de quem joga', () => {
  it('conta sequência, recorde e pontos', () => {
    let record = parseRecord({ wins: -3, points: 'muitos' });
    expect(record).toEqual({ matches: 0, wins: 0, streak: 0, bestStreak: 0, points: 0 });
    for (const won of [true, true, false, true]) record = withResult(record, won, 50);
    expect(record).toEqual({ matches: 4, wins: 3, streak: 1, bestStreak: 2, points: 150 });
  });

  it('azarão e rivais difíceis valem mais', () => {
    expect(pointsFor(0.1, 'normal')).toBeGreaterThan(pointsFor(0.3, 'normal'));
    expect(pointsFor(0.2, 'hard')).toBeGreaterThan(pointsFor(0.2, 'normal'));
  });
});

it('as batidas são afinadas na nota mais próxima da escala', () => {
  expect(tune(196)).toBe(196);
  expect(tune(400)).toBeCloseTo(392, 6);
  expect(tune(300)).toBeCloseTo(196 * 2 ** (7 / 12), 6);
});
