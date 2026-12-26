import type { Camera } from './camera';
import { FONT_MONO, get2d, type RenderContext } from './context';

/** Arena pré-desenhada fora da tela: só é refeita quando muda escala, raio ou grade. */
const cache = { canvas: document.createElement('canvas'), key: '', half: 0 };

/** Força o redesenho da arena, por exemplo quando as fontes terminam de carregar. */
export function invalidateArenaCache(): void {
  cache.key = '';
}

export function drawArena({ ctx, camera, world, settings }: RenderContext): void {
  ctx.fillStyle = '#0a0a0b';
  ctx.fillRect(0, 0, camera.width, camera.height);

  const { arenaRadius } = world;
  const key = [arenaRadius, camera.scale, camera.dpr, settings.showGrid].join('|');
  if (cache.key !== key) {
    cache.key = key;
    renderArena(camera, arenaRadius, settings.showGrid);
  }
  const { x, y } = camera.center;
  ctx.drawImage(cache.canvas, x - cache.half, y - cache.half, cache.half * 2, cache.half * 2);
}

function renderArena(camera: Camera, arenaRadius: number, showGrid: boolean): void {
  const r = arenaRadius * camera.scale;
  const half = Math.ceil(r * 1.25);
  const dpr = Math.min(camera.dpr, 1600 / half);
  cache.half = half;
  cache.canvas.width = cache.canvas.height = Math.ceil(half * 2 * dpr);
  const g = get2d(cache.canvas);
  g.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr);

  // Halo muito leve que destaca a arena do fundo
  const halo = g.createRadialGradient(0, 0, r, 0, 0, half);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = halo;
  g.fillRect(-half, -half, half * 2, half * 2);

  // Piso iluminado de cima
  const floor = g.createRadialGradient(0, -r * 0.45, 0, 0, 0, r);
  floor.addColorStop(0, '#1b1c1f');
  floor.addColorStop(0.7, '#131416');
  floor.addColorStop(1, '#0e0f10');
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = floor;
  g.fill();

  if (showGrid) drawGrid(g, camera.scale, arenaRadius);

  // A parede: o traço fica todo para fora, e sua borda interna é o limite físico exato
  const rim = g.createLinearGradient(0, -r, 0, r);
  rim.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
  rim.addColorStop(0.5, 'rgba(255, 255, 255, 0.24)');
  rim.addColorStop(1, 'rgba(255, 255, 255, 0.34)');
  g.beginPath();
  g.arc(0, 0, r + 1, 0, Math.PI * 2);
  g.strokeStyle = rim;
  g.lineWidth = 2;
  g.stroke();
}

function drawGrid(g: CanvasRenderingContext2D, scale: number, arenaRadius: number): void {
  const r = arenaRadius * scale;
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  for (let m = 1; m < arenaRadius; m++) {
    g.beginPath();
    g.arc(0, 0, m * scale, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r, 0);
  g.moveTo(0, -r);
  g.lineTo(0, r);
  g.stroke();

  g.font = `500 9px ${FONT_MONO}`;
  g.fillStyle = 'rgba(255, 255, 255, 0.34)';
  g.textAlign = 'center';
  g.textBaseline = 'top';
  const step = scale < 40 ? 2 : 1;
  for (let m = step; m < arenaRadius - 0.3; m += step) g.fillText(`${m} m`, m * scale, 5);
}
