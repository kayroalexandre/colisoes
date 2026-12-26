import { byId } from './dom';

export function hideDragHint(): void {
  byId('dragHint').style.opacity = '0';
}

export function mountDragHint(): void {
  setTimeout(hideDragHint, 5500);
}
