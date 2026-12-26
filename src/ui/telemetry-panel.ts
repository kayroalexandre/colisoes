/** Cronômetro, velocidades e invariantes de conservação. */
import type { Simulator } from '../app/simulator';
import {
  angularMomentum,
  kineticEnergy,
  linearMomentum,
  relativeErrorPct,
} from '../physics/invariants';
import { setText } from './dom';

export function mountTelemetryPanel(sim: Simulator): void {
  const render = () => {
    const { world } = sim;
    const [b1, b2] = world.bodies;
    setText('timeBadge', `t = ${world.time.toFixed(3)} s`);
    setText('e1SpeedBadge', `${Math.hypot(b1.vx, b1.vy).toFixed(2)} m/s`);
    setText('e2SpeedBadge', `${Math.hypot(b2.vx, b2.vy).toFixed(2)} m/s`);

    const energy = kineticEnergy(world.bodies);
    const energyError = relativeErrorPct(energy, world.referenceEnergy);
    setText('telKE', `${energy.toFixed(4)} J`);
    setText('telKEErr', `${energyError.toFixed(6)}%`);
    setText('headerEnergyErr', `${energyError.toFixed(5)}%`);

    const lz = angularMomentum(world.bodies);
    setText('telLz', `${lz.toFixed(4)} kg·m²/s`);
    setText('telLzErr', `${relativeErrorPct(lz, world.referenceAngularMomentum).toFixed(6)}%`);

    const { px, py } = linearMomentum(world.bodies);
    setText('telMomentum', `(${px.toFixed(2)}, ${py.toFixed(2)}) kg·m/s`);

    setText('countSS', String(world.counts.ss));
    setText('countW1', String(world.counts.w1));
    setText('countW2', String(world.counts.w2));
  };
  sim.on('telemetry', render);
  render();
}
