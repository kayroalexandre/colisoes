/**
 * Treina a rede do jogo do zero, sem dados externos: ela joga contra si mesma, anota cada
 * situação e quem venceu, e aprende a prever o vencedor. Uso: `npm run train`.
 */
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { Brain } from '../src/ai/brain';
import { describeBodies, FEATURE_COUNT } from '../src/ai/features';
import { forward, softmax, type Layer } from '../src/ai/network';
import type { Level } from '../src/ai/pilot';
import { Match } from '../src/game/match';
import { World } from '../src/physics/world';
import { PRESETS } from '../src/scenarios/presets';

type Role = Level | 'idle' | 'random';
interface Sample {
  features: number[][];
  winner: number;
}
interface Game {
  samples: Sample[];
  winner: number | null;
  time: number;
}
interface Job {
  games: number;
  brain: Brain;
  roles: Role[];
  shuffle: boolean;
}

const HIDDEN = [24, 12];
const STEP = 1 / 30;
const MAX_TIME = 180;

function play({ brain, roles, shuffle }: Job): Game {
  const world = new World(PRESETS.survival.create());
  const seats = shuffle ? [...roles].sort(() => Math.random() - 0.5) : roles;
  const match = new Match(world, null, (id) => seats[id] ?? 'idle', brain);
  const seen: { features: number[][]; ids: number[] }[] = [];
  let next = Math.random();
  while (world.bodies.length > 1 && world.time < MAX_TIME) {
    if (world.time >= next) {
      seen.push({ features: describeBodies(world), ids: world.bodies.map((b) => b.id) });
      next += 1;
    }
    match.update(STEP);
    world.step(STEP, (e) => {
      if (e.type === 'cut') match.rewardCut(e.by);
    });
  }
  const winner = world.bodies.length === 1 ? (world.bodies[0]?.id ?? null) : null;
  const samples =
    winner === null
      ? []
      : seen.map(({ features, ids }) => ({ features, winner: ids.indexOf(winner) }));
  return { samples, winner, time: world.time };
}

async function playMany(job: Job): Promise<Game[]> {
  const workers = availableParallelism();
  const parts = await Promise.all(
    Array.from(
      { length: workers },
      () =>
        new Promise<Game[]>((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), ['worker']);
          child.once('message', (games) => resolve(games as Game[]));
          child.once('error', reject);
          child.once('exit', (code) => code && reject(new Error(`Processo saiu com ${code}`)));
          child.send({ ...job, games: Math.ceil(job.games / workers) });
        }),
    ),
  );
  return parts.flat();
}

function newBrain(): Layer[] {
  const sizes = [FEATURE_COUNT, ...HIDDEN, 1];
  return sizes.slice(1).map((size, i) => {
    const inputs = sizes[i]!;
    const spread = Math.sqrt(3 / inputs);
    const row = () => Array.from({ length: inputs }, () => (Math.random() * 2 - 1) * spread);
    return { weights: Array.from({ length: size }, row), bias: Array<number>(size).fill(0) };
  });
}

const loss = (brain: Brain, samples: Sample[]) =>
  samples.reduce(
    (sum, s) => sum - Math.log(softmax(s.features.map((f) => forward(brain, f)))[s.winner]! + 1e-9),
    0,
  ) / samples.length;

/** Descida de gradiente (Adam) sobre a entropia cruzada, com a mesma rede para todas as esferas. */
function train(brain: Layer[], samples: Sample[], epochs: number): void {
  const zeros = () =>
    brain.map((l) => ({
      weights: l.weights.map((r) => r.map(() => 0)),
      bias: l.bias.map(() => 0),
    }));
  const m = zeros();
  const v = zeros();
  let t = 0;
  const batch = 64;
  for (let epoch = 0; epoch < epochs; epoch++) {
    const rate = 0.003 * (1 - epoch / epochs) + 0.0002;
    const order = samples.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [order[i], order[k]] = [order[k]!, order[i]!];
    }
    for (let from = 0; from < order.length; from += batch) {
      const g = zeros();
      const chunk = order.slice(from, from + batch);
      for (const index of chunk) {
        const { features, winner } = samples[index]!;
        const runs = features.map((f) => {
          const activations = [f];
          brain.forEach(({ weights, bias }, d) => {
            const input = activations[d]!;
            activations.push(
              weights.map((row, n) => {
                let sum = bias[n]!;
                for (let i = 0; i < row.length; i++) sum += row[i]! * input[i]!;
                return d === brain.length - 1 ? sum : Math.tanh(sum);
              }),
            );
          });
          return activations;
        });
        const chances = softmax(runs.map((a) => a.at(-1)![0]!));
        runs.forEach((activations, k) => {
          let delta = [(chances[k]! - (k === winner ? 1 : 0)) / chunk.length];
          for (let d = brain.length - 1; d >= 0; d--) {
            const input = activations[d]!;
            const { weights } = brain[d]!;
            const back = input.map(() => 0);
            delta.forEach((e, n) => {
              g[d]!.bias[n]! += e;
              for (let i = 0; i < input.length; i++) {
                g[d]!.weights[n]![i]! += e * input[i]!;
                back[i]! += e * weights[n]![i]!;
              }
            });
            delta = back.map((e, i) => e * (1 - input[i]! ** 2));
          }
        });
      }
      t++;
      const adjust = (p: number[], gs: number[], ms: number[], vs: number[], decay: number) => {
        for (let i = 0; i < p.length; i++) {
          const grad = gs[i]! + decay * p[i]!;
          ms[i] = 0.9 * ms[i]! + 0.1 * grad;
          vs[i] = 0.999 * vs[i]! + 0.001 * grad * grad;
          p[i]! -=
            (rate * (ms[i]! / (1 - 0.9 ** t))) / (Math.sqrt(vs[i]! / (1 - 0.999 ** t)) + 1e-8);
        }
      };
      brain.forEach((l, d) => {
        l.weights.forEach((row, n) =>
          adjust(row, g[d]!.weights[n]!, m[d]!.weights[n]!, v[d]!.weights[n]!, 1e-4),
        );
        adjust(l.bias, g[d]!.bias, m[d]!.bias, v[d]!.bias, 0);
      });
    }
  }
}

function report(name: string, games: Game[]): void {
  const times = games.map((g) => g.time).sort((a, b) => a - b);
  const at = (q: number) => times[Math.floor(q * (times.length - 1))]!.toFixed(0);
  const first = games.filter((g) => g.winner === 0).length / games.length;
  const open = games.filter((g) => g.winner === null).length;
  console.log(
    `${name}: lugar 0 vence ${(first * 100).toFixed(1)}% (acaso 16,7%), duração p10/50/90 ${at(0.1)}/${at(0.5)}/${at(0.9)} s, sem fim ${open}/${games.length}`,
  );
}

function save(brain: Brain): Brain {
  const rounded = brain.map((l) => ({
    weights: l.weights.map((r) => r.map((w) => Number(w.toFixed(4)))),
    bias: l.bias.map((b) => Number(b.toFixed(4))),
  }));
  writeFileSync('src/ai/weights.json', `${JSON.stringify(rounded)}\n`);
  return rounded;
}

async function main(): Promise<void> {
  const size = Number(process.argv[2] ?? 4000);
  let brain = newBrain();
  const rounds: { roles: Role[]; games: number }[] = [
    { roles: ['random', 'random', 'random', 'random', 'idle', 'idle'], games: size },
    { roles: ['normal', 'normal', 'normal', 'easy', 'random', 'random'], games: size / 2 },
    { roles: ['hard', 'normal', 'normal', 'normal', 'normal', 'easy'], games: size / 2 },
  ];
  for (const [i, round] of rounds.entries()) {
    console.time(`rodada ${i + 1}`);
    const games = await playMany({ ...round, brain, shuffle: true });
    const split = Math.floor(games.length * 0.9);
    const learn = games.slice(0, split).flatMap((g) => g.samples);
    const check = games.slice(split).flatMap((g) => g.samples);
    if (i === 0) brain = newBrain();
    train(brain, learn, 12);
    const chance = check.reduce((s, x) => s + Math.log(x.features.length), 0) / check.length;
    console.log(
      `rodada ${i + 1}: ${learn.length} situações, erro ${loss(brain, check).toFixed(3)} (no palpite ${chance.toFixed(3)})`,
    );
    console.timeEnd(`rodada ${i + 1}`);
    save(brain); // se o treino for interrompido, a rodada concluída não se perde
  }
  const rounded = save(brain);
  console.log('pesos finais gravados');

  const games = Math.min(240, size);
  const against = async (level: Role, rival: Role) =>
    report(
      `${level} contra 5 ${rival}`,
      await playMany({
        games,
        brain: rounded,
        roles: [level, rival, rival, rival, rival, rival],
        shuffle: false,
      }),
    );
  await against('hard', 'random');
  await against('hard', 'easy');
  await against('hard', 'normal');
  await against('normal', 'easy');
  await against('random', 'normal');
  await against('normal', 'normal');
}

if (process.argv[2] === 'worker') {
  process.once('message', (job: Job) => {
    process.send!(
      Array.from({ length: job.games }, () => play(job)),
      () => process.exit(0),
    );
  });
} else {
  await main();
}
