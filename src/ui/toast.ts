import { byId } from './dom';

let timer = 0;

export function showToast(message: string): void {
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(timer);
  timer = window.setTimeout(() => toast.classList.add('hidden'), 2100);
}
