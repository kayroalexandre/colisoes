/** Busca um elemento pelo id e confere o tipo. Falha cedo se o HTML e o código divergirem. */
export function byId<T extends Element = HTMLElement>(
  id: string,
  type: new () => T = HTMLElement as unknown as new () => T,
): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`Elemento #${id} ausente ou de tipo inesperado.`);
  return el;
}

export function onClick(id: string, handler: (evt: MouseEvent) => void): void {
  byId(id).addEventListener('click', handler);
}

export function setText(id: string, text: string): void {
  byId(id).textContent = text;
}
