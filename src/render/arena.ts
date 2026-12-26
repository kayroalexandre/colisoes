import type { Camera } from './camera';
import { get2d, type RenderContext } from './context';

/** Arena pré-desenhada fora da tela: só é refeita quando muda escala, raio ou grade. */
const arenaCache = { canvas: document.createElement('canvas'), key: '', pad: 0, side: 0 };

/** Força o redesenho da arena, por exemplo quando as fontes terminam de carregar. */
export function invalidateArenaCache(): void {
  arenaCache.key = '';
}

export function drawBackdrop({ ctx, camera, world }: RenderContext): void {
  const c = camera.center;
  const rPx = world.arenaRadius * camera.scale;

  const bg = ctx.createRadialGradient(
    c.x,
    c.y - rPx * 0.14,
    rPx * 0.15,
    c.x,
    c.y,
    Math.max(camera.width, camera.height) * 0.8,
  );
  bg.addColorStop(0, '#181818');
  bg.addColorStop(0.45, '#101010');
  bg.addColorStop(1, '#080808');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, camera.width, camera.height);
}

function ensureArenaCache(
  rPx: number,
  camera: Camera,
  arenaRadius: number,
  showGrid: boolean,
): void {
  const compactTicks = rPx < 130;
  const tickOuter = showGrid ? (compactTicks ? 26 : 36) : 14;
  const pad = Math.ceil(Math.max(rPx * 1.18, rPx + tickOuter + 14));
  const side = pad * 2;
  const cacheDpr = Math.min(camera.dpr, 2400 / Math.max(1, side));
  const key = `${arenaRadius.toFixed(3)}|${camera.scale.toFixed(2)}|${cacheDpr.toFixed(2)}|${showGrid ? 1 : 0}`;
  if (arenaCache.key === key) return;

  arenaCache.key = key;
  arenaCache.pad = pad;
  arenaCache.side = side;
  arenaCache.canvas.width = Math.ceil(side * cacheDpr);
  arenaCache.canvas.height = Math.ceil(side * cacheDpr);

  const g = get2d(arenaCache.canvas);
  g.setTransform(cacheDpr, 0, 0, cacheDpr, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, side, side);

  const cx = pad;
  const cy = pad;
  const snap = (v: number) => Math.round(v * cacheDpr) / cacheDpr;

  // Sombra suave realista projetada sob a câmara circular
  const outerShadow = g.createRadialGradient(
    cx,
    cy + rPx * 0.03,
    rPx * 0.94,
    cx,
    cy + rPx * 0.03,
    rPx * 1.16,
  );
  outerShadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  outerShadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  outerShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = outerShadow;
  g.beginPath();
  g.arc(cx, cy + rPx * 0.03, rPx * 1.16, 0, Math.PI * 2);
  g.fill();

  // Anel externo usinado em grafite anodizado neutro
  const bezelGrad = g.createLinearGradient(cx - rPx, cy - rPx, cx + rPx, cy + rPx);
  bezelGrad.addColorStop(0, '#232323');
  bezelGrad.addColorStop(0.5, '#141414');
  bezelGrad.addColorStop(1, '#0d0d0d');
  g.beginPath();
  g.arc(cx, cy, rPx + 6.5, 0, Math.PI * 2);
  g.fillStyle = bezelGrad;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  g.stroke();

  // Superfície interna neutra fosca com iluminação difusa suave
  const chamberGrad = g.createRadialGradient(
    cx - rPx * 0.24,
    cy - rPx * 0.28,
    rPx * 0.05,
    cx,
    cy,
    rPx * 1.05,
  );
  chamberGrad.addColorStop(0, '#1e1e1e');
  chamberGrad.addColorStop(0.65, '#131313');
  chamberGrad.addColorStop(1, '#0b0b0b');

  g.beginPath();
  g.arc(cx, cy, rPx, 0, Math.PI * 2);
  g.fillStyle = chamberGrad;
  g.fill();

  // Grade cartesiana neutra com atenuação radial suave
  if (showGrid) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, rPx - 0.5, 0, Math.PI * 2);
    g.clip();
    g.lineCap = 'round';

    const maxM = Math.ceil(arenaRadius);
    const gridStep = camera.scale < 24 ? 2 : 1;

    // Sub-grade ultra-sutil (0.5 m)
    const subAlpha = Math.max(0, Math.min(1, (camera.scale - 42) / 38)) * 0.017;
    if (subAlpha > 0.003) {
      const subGrad = g.createRadialGradient(cx, cy, 0, cx, cy, rPx);
      subGrad.addColorStop(0, `rgba(255, 255, 255, ${subAlpha.toFixed(4)})`);
      subGrad.addColorStop(0.75, `rgba(255, 255, 255, ${(subAlpha * 0.45).toFixed(4)})`);
      subGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.strokeStyle = subGrad;
      g.lineWidth = 0.45;
      g.beginPath();
      for (let m = -maxM; m < maxM; m++) {
        const half = m + 0.5;
        const xv = snap(cx + half * camera.scale);
        const yv = snap(cy - half * camera.scale);
        g.moveTo(xv, cy - rPx);
        g.lineTo(xv, cy + rPx);
        g.moveTo(cx - rPx, yv);
        g.lineTo(cx + rPx, yv);
      }
      g.stroke();
    }

    // Grade principal neutra bem fina e discreta
    const mainGridGrad = g.createRadialGradient(cx, cy, 0, cx, cy, rPx);
    mainGridGrad.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
    mainGridGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.026)');
    mainGridGrad.addColorStop(0.95, 'rgba(255, 255, 255, 0.008)');
    mainGridGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.strokeStyle = mainGridGrad;
    g.lineWidth = 0.5;
    g.beginPath();
    for (let m = -maxM; m <= maxM; m += gridStep) {
      if (m === 0) continue;
      const xv = snap(cx + m * camera.scale);
      const yv = snap(cy - m * camera.scale);
      g.moveTo(xv, cy - rPx);
      g.lineTo(xv, cy + rPx);
      g.moveTo(cx - rPx, yv);
      g.lineTo(cx + rPx, yv);
    }
    g.stroke();

    // Anéis concêntricos neutros bem sutis
    g.lineWidth = 0.45;
    for (let m = gridStep; m < arenaRadius; m += gridStep) {
      const ratio = m / arenaRadius;
      const ringAlpha = 0.036 * (1 - ratio * 0.45);
      g.strokeStyle = `rgba(255, 255, 255, ${ringAlpha.toFixed(3)})`;
      g.beginPath();
      g.arc(cx, cy, m * camera.scale, 0, Math.PI * 2);
      g.stroke();
    }

    // Eixos X e Y principais finos
    const axisGrad = g.createRadialGradient(cx, cy, 0, cx, cy, rPx);
    axisGrad.addColorStop(0, 'rgba(255, 255, 255, 0.105)');
    axisGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.055)');
    axisGrad.addColorStop(1, 'rgba(255, 255, 255, 0.015)');
    g.strokeStyle = axisGrad;
    g.lineWidth = 0.65;
    g.beginPath();
    g.moveTo(cx - rPx, snap(cy));
    g.lineTo(cx + rPx, snap(cy));
    g.moveTo(snap(cx), cy - rPx);
    g.lineTo(snap(cx), cy + rPx);
    g.stroke();

    // Rótulos de escala no eixo +X
    if (rPx >= 85) {
      const labelStep = camera.scale < 34 || arenaRadius > 6.5 ? 2 : 1;
      const fs = compactTicks ? 8.0 : 8.8;
      g.font = `500 ${fs}px "JetBrains Mono Variable", monospace`;
      g.fillStyle = 'rgba(212, 212, 212, 0.26)';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      for (let m = labelStep; m < arenaRadius - 0.35; m += labelStep) {
        g.fillText(`${m}m`, cx + m * camera.scale, cy + 5);
      }
    }

    // Marcador neutro discreto na origem (0, 0)
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.lineWidth = 0.65;
    g.beginPath();
    g.arc(cx, cy, 2.4, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(245, 245, 245, 0.34)';
    g.beginPath();
    g.arc(cx, cy, 1.0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Graduação angular fina e discreta na borda externa
    const tickStep = compactTicks ? 10 : 5;
    const labelFontSize = compactTicks ? 8.0 : 9.0;
    g.lineCap = 'round';
    g.font = `500 ${labelFontSize}px "JetBrains Mono Variable", monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let deg = 0; deg < 360; deg += tickStep) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 90 === 0;
      const isMid = deg % 45 === 0;
      const isStep = deg % 15 === 0;
      const tIn = rPx + 7.2;
      const tOut = rPx + (isMajor ? (compactTicks ? 13 : 15) : isMid ? 12 : isStep ? 10.6 : 9);
      g.lineWidth = isMajor ? 0.85 : isStep ? 0.55 : 0.4;
      g.strokeStyle = isMajor
        ? 'rgba(229, 229, 229, 0.30)'
        : isStep
          ? 'rgba(175, 175, 175, 0.17)'
          : 'rgba(140, 140, 140, 0.08)';
      g.beginPath();
      g.moveTo(cx + Math.cos(rad) * tIn, cy - Math.sin(rad) * tIn);
      g.lineTo(cx + Math.cos(rad) * tOut, cy - Math.sin(rad) * tOut);
      g.stroke();

      if (isMajor) {
        const labelDist = rPx + (compactTicks ? 22 : 27);
        g.fillStyle = 'rgba(195, 195, 195, 0.38)';
        g.fillText(`${deg}°`, cx + Math.cos(rad) * labelDist, cy - Math.sin(rad) * labelDist);
      }
    }
  }

  // Oclusão ambiente interna sutil
  const innerAO = g.createRadialGradient(cx, cy, rPx * 0.86, cx, cy, rPx);
  innerAO.addColorStop(0, 'rgba(0, 0, 0, 0)');
  innerAO.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  g.fillStyle = innerAO;
  g.beginPath();
  g.arc(cx, cy, rPx, 0, Math.PI * 2);
  g.fill();

  // Borda principal em alumínio escovado / grafite neutro
  g.beginPath();
  g.arc(cx, cy, rPx, 0, Math.PI * 2);
  const rimGrad = g.createLinearGradient(cx - rPx, cy - rPx, cx + rPx, cy + rPx);
  rimGrad.addColorStop(0, 'rgba(230, 230, 230, 0.40)');
  rimGrad.addColorStop(0.45, 'rgba(138, 138, 138, 0.22)');
  rimGrad.addColorStop(0.82, 'rgba(78, 78, 78, 0.28)');
  rimGrad.addColorStop(1, 'rgba(170, 170, 170, 0.24)');
  g.strokeStyle = rimGrad;
  g.lineWidth = 1.35;
  g.stroke();

  // Reflexo especular fino no arco superior esquerdo interno
  g.beginPath();
  g.arc(cx, cy, Math.max(2, rPx - 2.0), Math.PI * 1.12, Math.PI * 1.56);
  g.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  g.lineWidth = 0.9;
  g.lineCap = 'round';
  g.stroke();
}

export function drawArena({ ctx, camera, world, settings }: RenderContext): void {
  const c = camera.center;
  const rPx = world.arenaRadius * camera.scale;

  ensureArenaCache(rPx, camera, world.arenaRadius, settings.showGrid);
  ctx.drawImage(
    arenaCache.canvas,
    c.x - arenaCache.pad,
    c.y - arenaCache.pad,
    arenaCache.side,
    arenaCache.side,
  );
}
