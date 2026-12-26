/**
 * Óptica do vidro: a beira dobra a imagem de baixo e separa um pouco as cores.
 *
 * As medidas são as mesmas do app Caderno. Só o Chromium aplica filtros SVG no
 * `backdrop-filter`; nos demais navegadores vale o desfoque definido no CSS.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Largura máxima da beira curva e quanto ela puxa a imagem para dentro (px) */
const EDGE = 20;
const PULL = 60;
/** Diferença de dobra entre o vermelho e o azul: percebe-se de perto, sem chamar atenção */
const PRISM = 0.15 * 0.6;

const filters = new Map<string, string>();
let defs: SVGSVGElement;

export function mountGlass(): void {
  if (!('userAgentData' in navigator)) return;
  defs = document.createElementNS(SVG_NS, 'svg');
  defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position:absolute;width:0;height:0';
  document.body.append(defs);

  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) refract(target as HTMLElement);
  });
  // O painel grande fica de fora: a dobra mal apareceria e custaria caro a cada quadro.
  for (const el of document.querySelectorAll('.glass:not(.glass-drawer)')) observer.observe(el);
}

function refract(el: HTMLElement): void {
  const { offsetWidth: width, offsetHeight: height } = el;
  if (!width || !height) return;
  const style = getComputedStyle(el);
  const half = Math.min(width, height) / 2;
  const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, half);
  const blur = parseFloat(style.getPropertyValue('--blur')) || 0;
  const key = [width, height, radius, blur].join('-');
  let id = filters.get(key);
  if (!id) {
    id = `glass-${filters.size}`;
    filters.set(key, id);
    defs.append(createFilter(id, width, height, radius, blur));
  }
  el.style.backdropFilter = `url(#${id}) saturate(1.3)`;
}

function createFilter(id: string, w: number, h: number, radius: number, blur: number): SVGElement {
  const half = Math.min(w, h) / 2;
  const pull = Math.min(PULL, half);
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.id = id;
  for (const [name, value] of Object.entries({ x: 0, y: 0, width: w, height: h })) {
    filter.setAttribute(name, String(value));
  }
  filter.setAttribute('filterUnits', 'userSpaceOnUse');
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  // Cada canal é dobrado com uma força própria, e os três são somados de volta.
  const channel = (name: string, row: number, strength: number) => {
    const matrix = [0, 1, 2, 3].map((r) =>
      [0, 1, 2, 3, 4].map((c) => (r === c && (r === row || r === 3) ? 1 : 0)).join(' '),
    );
    return `
      <feDisplacementMap in="soft" in2="map" scale="${2 * pull * strength}" xChannelSelector="R" yChannelSelector="G"/>
      <feColorMatrix values="${matrix.join(' ')}" result="${name}"/>`;
  };
  filter.innerHTML = `
    <feImage href="${edgeMap(w, h, radius, Math.min(EDGE, half * 0.8))}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" edgeMode="duplicate" result="soft"/>
    ${channel('r', 0, 1 - PRISM)}${channel('g', 1, 1)}${channel('b', 2, 1 + PRISM)}
    <feBlend in="r" in2="g" mode="screen" result="rg"/>
    <feBlend in="rg" in2="b" mode="screen"/>`;
  return filter;
}

/** Imagem em que R e G dizem para onde cada ponto do vidro olha; cinza médio é "em frente". */
function edgeMap(w: number, h: number, radius: number, edge: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(w, h);
  // A curva da lente é mais aberta que a do contorno, para não vincar o canto.
  const lensRadius = Math.min(radius * 1.5, w / 2, h / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const depth = -outline(px, py, w, h, radius).distance;
      const { nx, ny } = outline(px, py, w, h, lensRadius);
      const t = Math.min(1, Math.max(0, 1 - depth / edge));
      const bend = 1 - Math.sqrt(1 - 0.75 * t * t); // de 0 a 0,5
      const i = (y * w + x) * 4;
      image.data[i] = Math.round(127.5 - nx * bend * 255);
      image.data[i + 1] = Math.round(127.5 - ny * bend * 255);
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** Distância até o contorno do retângulo arredondado (negativa dentro) e direção para fora. */
function outline(px: number, py: number, w: number, h: number, r: number) {
  const qx = Math.abs(px) - w / 2 + r;
  const qy = Math.abs(py) - h / 2 + r;
  const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const distance = Math.min(Math.max(qx, qy), 0) + corner - r;
  let [nx, ny] = qx > qy ? [1, 0] : [0, 1];
  if (qx > 0 && qy > 0) [nx, ny] = [qx / corner, qy / corner];
  return { distance, nx: nx * Math.sign(px), ny: ny * Math.sign(py) };
}
