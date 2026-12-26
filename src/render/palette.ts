/** Cores das esferas, compartilhadas entre o canvas e a interface. */
export interface BodyColor {
  name: string;
  /** Cor principal */
  base: string;
  light: string;
  dark: string;
}

export const BODY_COLORS: readonly BodyColor[] = [
  { name: 'Azul', base: '86, 180, 250', light: '214, 238, 255', dark: '20, 66, 116' },
  { name: 'Coral', base: '251, 122, 134', light: '255, 222, 224', dark: '116, 28, 44' },
  { name: 'Menta', base: '82, 214, 168', light: '212, 250, 234', dark: '14, 88, 66' },
  { name: 'Âmbar', base: '248, 190, 84', light: '255, 240, 206', dark: '118, 72, 12' },
  { name: 'Violeta', base: '176, 138, 250', light: '234, 224, 255', dark: '66, 38, 128' },
  { name: 'Prata', base: '206, 210, 218', light: '250, 251, 253', dark: '82, 88, 100' },
];

export function bodyColor(id: number): BodyColor {
  const color = BODY_COLORS[id % BODY_COLORS.length];
  if (!color) throw new Error('Paleta de cores vazia');
  return color;
}
