/** Atração da esfera durante a partida, e arraste de esferas e vetores com ela parada. */
import type { Simulator } from '../app/simulator';
import type { Point } from '../physics/types';

export function mountPointer(canvas: HTMLCanvasElement, sim: Simulator): void {
  let active: { id: number; mode: 'pull' | 'drag' } | null = null;

  const position = (evt: PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  };
  const live = () => sim.stage === 'playing' && sim.running;
  const updateHover = (evt: PointerEvent) => {
    if (evt.pointerType === 'touch') return;
    if (live() || sim.stage === 'countdown') {
      sim.setHover(null);
      canvas.style.cursor = sim.playerBody ? 'crosshair' : 'default';
      return;
    }
    const hit = sim.hitTest(position(evt));
    sim.setHover(hit);
    canvas.style.cursor = !hit
      ? 'default'
      : sim.stage === 'choosing'
        ? 'pointer'
        : hit.type === 'vel'
          ? 'crosshair'
          : 'grab';
  };

  canvas.addEventListener('pointerdown', (evt) => {
    if (active || evt.button !== 0) return;
    // Com a partida correndo, segurar atrai a esfera. Pausada, dá para arrastar as peças.
    if (live() || sim.stage === 'countdown') {
      if (!sim.playerBody) return;
      active = { id: evt.pointerId, mode: 'pull' };
      canvas.setPointerCapture(evt.pointerId);
      sim.attract(position(evt));
      return;
    }
    const hit = sim.hitTest(position(evt));
    if (!hit) return;
    if (sim.stage === 'choosing') {
      sim.startMatch(hit.id);
      return;
    }
    active = { id: evt.pointerId, mode: 'drag' };
    canvas.setPointerCapture(evt.pointerId);
    canvas.style.cursor = 'grabbing';
    sim.beginDrag(hit);
  });

  // Segurar o dedo é o controle do jogo, então não pode abrir o menu do navegador.
  canvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

  canvas.addEventListener('pointermove', (evt) => {
    if (evt.pointerId === active?.id) {
      if (active.mode === 'pull') sim.attract(position(evt));
      else sim.dragTo(position(evt));
    } else if (!active) updateHover(evt);
  });

  const finish = (evt: PointerEvent) => {
    if (evt.pointerId !== active?.id) return;
    if (active.mode === 'pull') sim.attract(null);
    else sim.endDrag();
    active = null;
    updateHover(evt);
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('pointerleave', () => {
    if (!active) sim.setHover(null);
  });
}
