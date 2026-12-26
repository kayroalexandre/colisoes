/** Arraste de esferas e vetores com mouse, toque ou caneta. */
import type { Simulator } from '../app/simulator';
import type { Point } from '../physics/types';
import { hideDragHint } from './drag-hint';

export function mountPointer(canvas: HTMLCanvasElement, sim: Simulator): void {
  let activePointer: number | null = null;

  const position = (evt: PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  };
  const updateHover = (evt: PointerEvent) => {
    if (evt.pointerType === 'touch') return;
    const hit = sim.hitTest(position(evt));
    sim.setHover(hit);
    canvas.style.cursor = hit ? (hit.type === 'vel' ? 'crosshair' : 'grab') : 'default';
  };

  canvas.addEventListener('pointerdown', (evt) => {
    if (activePointer !== null || evt.button !== 0) return;
    const hit = sim.hitTest(position(evt));
    if (!hit) return;
    activePointer = evt.pointerId;
    canvas.setPointerCapture(evt.pointerId);
    canvas.style.cursor = 'grabbing';
    hideDragHint();
    sim.beginDrag(hit);
  });

  canvas.addEventListener('pointermove', (evt) => {
    if (evt.pointerId === activePointer) sim.dragTo(position(evt));
    else if (activePointer === null) updateHover(evt);
  });

  const finish = (evt: PointerEvent) => {
    if (evt.pointerId !== activePointer) return;
    activePointer = null;
    sim.endDrag();
    updateHover(evt);
  };
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('pointerleave', () => {
    if (activePointer === null) sim.setHover(null);
  });
}
