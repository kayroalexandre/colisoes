import { BODY_RGB, type RenderContext } from './context';

const BANDS = 14;

export function drawTrails({ ctx, camera, settings, trails }: RenderContext): void {
  if (!settings.showTrails) return;
  trails.forEach((points, i) => {
    const color = BODY_RGB[i === 0 ? 0 : 1];
    const n = points.length;
    if (n < 2) return;
    const totalSegs = n - 1;
    const bandCount = Math.min(BANDS, totalSegs);

    ctx.save();
    ctx.lineJoin = 'round';

    for (let band = 0; band < bandCount; band++) {
      const startIdx = Math.floor((band * totalSegs) / bandCount);
      const endIdx = Math.floor(((band + 1) * totalSegs) / bandCount);
      if (endIdx <= startIdx) continue;

      const ratio = endIdx / totalSegs;
      const coreAlpha = ratio * ratio * 0.52;
      const haloAlpha = ratio * ratio * 0.08;
      const coreWidth = 0.8 + ratio * 1.85;
      const haloWidth = coreWidth + 2.0 + ratio * 1.6;
      const cap = band === bandCount - 1 ? 'round' : 'butt';

      ctx.beginPath();
      for (const point of points.slice(startIdx, endIdx + 1)) {
        const p = camera.toScreen(point.x, point.y);
        ctx.lineTo(p.x, p.y);
      }

      ctx.lineCap = cap;
      ctx.strokeStyle = `rgba(${color}, ${haloAlpha.toFixed(3)})`;
      ctx.lineWidth = haloWidth;
      ctx.stroke();

      ctx.strokeStyle = `rgba(${color}, ${coreAlpha.toFixed(3)})`;
      ctx.lineWidth = coreWidth;
      ctx.stroke();
    }
    ctx.restore();
  });
}
