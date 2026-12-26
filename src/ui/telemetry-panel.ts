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
    setText('timeBadge', `t = ${world.time.toFixed(3)} s`);

    const energy = kineticEnergy(world.bodies);
    const energyError = relativeErrorPct(energy, world.expectedEnergy);
    setText('telKE', `${energy.toFixed(4)} J`);
    setText('telKEErr', `${energyError.toFixed(6)}%`);
    setText('headerEnergyErr', `${energyError.toFixed(5)}%`);

    setText('telDissipated', `${world.dissipated.toFixed(4)} J`);

    const lz = angularMomentum(world.bodies);
    setText('telLz', `${lz.toFixed(4)} kg·m²/s`);
    setText('telLzErr', `${relativeErrorPct(lz, world.expectedAngularMomentum).toFixed(6)}%`);

    const { px, py } = linearMomentum(world.bodies);
    setText('telMomentum', `(${px.toFixed(2)}, ${py.toFixed(2)}) kg·m/s`);

    setText('countSpheres', String(world.counts.spheres));
    setText('countWall', String(world.counts.wall));
    setText('countCuts', String(world.counts.cuts));
  };
  sim.on('telemetry', render);
  render();
}
