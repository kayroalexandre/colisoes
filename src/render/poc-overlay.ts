import { drawArrow } from './arrow';
import { BODY_LIGHT_RGB, VECTOR_SCALE, type RenderContext } from './context';

/** Prévia pontilhada do próximo contato enquanto o usuário arrasta. */
export function drawAimLine({ ctx, camera, world, drag }: RenderContext): void {
  if (!drag) return;
  const next = world.nextEvent();
  if (!next || next.t > 20) return;

  const s = world.bodies[drag.index];
  const start = camera.toScreen(s.x, s.y);
  const end = camera.toScreen(s.x + s.vx * next.t, s.y + s.vy * next.t);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const aimGrad = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
  aimGrad.addColorStop(0, 'rgba(245, 158, 11, 0.06)');
  aimGrad.addColorStop(0.25, 'rgba(245, 158, 11, 0.20)');
  aimGrad.addColorStop(1, 'rgba(245, 158, 11, 0.28)');
  ctx.strokeStyle = aimGrad;
  ctx.lineWidth = 0.85;
  ctx.setLineDash([3, 5.5]);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(end.x, end.y, Math.max(4.5, s.r * camera.scale), 0, Math.PI * 2);
  ctx.stroke();

  if (next.kind === 'ss') {
    const other = world.bodies[drag.index === 0 ? 1 : 0];
    const oEnd = camera.toScreen(other.x + other.vx * next.t, other.y + other.vy * next.t);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.setLineDash([3, 4.5]);
    ctx.beginPath();
    ctx.arc(oEnd.x, oEnd.y, Math.max(4.5, other.r * camera.scale), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Eixos n̂ e t̂ do contato e vetores fantasmas da velocidade anterior. */
export function drawPocOverlay(rc: RenderContext): void {
  const { ctx, camera, settings, running, lastPoc, selectedPoc, now } = rc;
  const poc = selectedPoc ?? lastPoc;
  if (!poc) return;
  const pocS = camera.toScreen(poc.x, poc.y);
  const isHistoric = selectedPoc && lastPoc && selectedPoc.id !== lastPoc.id;
  const age = (now - poc.createdAt) / 1000;
  // Em execução, os eixos do último POC se apagam completamente para evitar poluição
  const alpha = isHistoric || !running ? 0.9 : Math.max(0, 1 - age * 0.45);
  if (alpha <= 0.01) return;

  if (settings.showPocAxes) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const nLen = poc.kind === 'ss' ? 1.45 : 1.15;
    const nA = camera.toScreen(poc.x - poc.nx * nLen, poc.y - poc.ny * nLen);
    const nB = camera.toScreen(poc.x + poc.nx * nLen, poc.y + poc.ny * nLen);

    const nGrad = ctx.createLinearGradient(nA.x, nA.y, nB.x, nB.y);
    nGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
    nGrad.addColorStop(0.22, `rgba(245, 158, 11, ${(alpha * 0.55).toFixed(3)})`);
    nGrad.addColorStop(0.78, `rgba(245, 158, 11, ${(alpha * 0.55).toFixed(3)})`);
    nGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.strokeStyle = nGrad;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([4.5, 4.5]);
    ctx.beginPath();
    ctx.moveTo(nA.x, nA.y);
    ctx.lineTo(nB.x, nB.y);
    ctx.stroke();

    const tLen = 1.05;
    const tA = camera.toScreen(poc.x - poc.tx * tLen, poc.y - poc.ty * tLen);
    const tB = camera.toScreen(poc.x + poc.tx * tLen, poc.y + poc.ty * tLen);

    const tGrad = ctx.createLinearGradient(tA.x, tA.y, tB.x, tB.y);
    tGrad.addColorStop(0, 'rgba(212, 212, 212, 0)');
    tGrad.addColorStop(0.22, `rgba(212, 212, 212, ${(alpha * 0.35).toFixed(3)})`);
    tGrad.addColorStop(0.78, `rgba(212, 212, 212, ${(alpha * 0.35).toFixed(3)})`);
    tGrad.addColorStop(1, 'rgba(212, 212, 212, 0)');
    ctx.strokeStyle = tGrad;
    ctx.lineWidth = 0.75;
    ctx.setLineDash([3, 4.5]);
    ctx.beginPath();
    ctx.moveTo(tA.x, tA.y);
    ctx.lineTo(tB.x, tB.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Símbolo geométrico de ângulo reto (∟) entre n̂ e t̂
    const sq = 0.16;
    const s1 = camera.toScreen(poc.x + poc.nx * sq, poc.y + poc.ny * sq);
    const s2 = camera.toScreen(poc.x + (poc.nx + poc.tx) * sq, poc.y + (poc.ny + poc.ty) * sq);
    const s3 = camera.toScreen(poc.x + poc.tx * sq, poc.y + poc.ty * sq);
    ctx.strokeStyle = `rgba(245, 158, 11, ${(alpha * 0.42).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.lineTo(s2.x, s2.y);
    ctx.lineTo(s3.x, s3.y);
    ctx.stroke();

    ctx.font = '600 9.5px "JetBrains Mono Variable", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.80)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.72).toFixed(3)})`;
    ctx.fillText('n̂', nB.x + (poc.nx >= 0 ? 8 : -8), nB.y + (poc.ny >= 0 ? -8 : 8));
    ctx.fillStyle = `rgba(212, 212, 212, ${(alpha * 0.56).toFixed(3)})`;
    ctx.fillText('t̂', tB.x + (poc.tx >= 0 ? 8 : -8), tB.y + (poc.ty >= 0 ? -8 : 8));
    ctx.shadowBlur = 0;

    // Ponto central suave sem outline ao marcar o POC inspecionado
    const pGrad = ctx.createRadialGradient(pocS.x, pocS.y, 0, pocS.x, pocS.y, 6);
    pGrad.addColorStop(0, `rgba(251, 191, 36, ${(alpha * 0.88).toFixed(3)})`);
    pGrad.addColorStop(0.45, `rgba(251, 191, 36, ${(alpha * 0.34).toFixed(3)})`);
    pGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(pocS.x, pocS.y, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 9px "JetBrains Mono Variable", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.88)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.8).toFixed(3)})`;
    ctx.fillText('POC', pocS.x + 7, pocS.y - 6);
    ctx.restore();
  }

  if (settings.showGhosts && alpha > 0.25) {
    for (const { index, center, before } of poc.bodies) {
      const tip = camera.toScreen(
        center.x + before.vx * VECTOR_SCALE,
        center.y + before.vy * VECTOR_SCALE,
      );
      drawArrow(rc, camera.toScreen(center.x, center.y), tip, {
        color: `rgba(${BODY_LIGHT_RGB[index]}, ${(alpha * 0.28).toFixed(3)})`,
        lineWidth: 0.95,
        dashed: true,
        headSize: 5.5,
      });
    }
  }
}
