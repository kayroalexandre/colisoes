import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/app/settings';
import { World } from '../../src/physics/world';
import { PRESETS } from '../../src/scenarios/presets';
import { randomScene } from '../../src/scenarios/random';
import { formatRadius, formatTimeScale } from '../../src/ui/format';
import { contactToText } from '../../src/ui/poc-text';

describe('configurações salvas', () => {
  it('usa o padrão quando não há nada válido', () => {
    for (const raw of [null, 'texto', 42, [], {}])
      expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('aproveita o que é válido e descarta o resto', () => {
    const parsed = parseSettings({
      showGrid: true,
      showTrails: 'sim',
      volume: 9,
      timeScale: NaN,
      preset: 'toString',
      invasor: 1,
    });
    expect(parsed).toEqual({ ...DEFAULT_SETTINGS, showGrid: true, volume: 1 });
  });
});

describe('cenário aleatório', () => {
  it('mantém massas e raios, sem sobrepor as esferas', () => {
    for (let i = 0; i < 200; i++) {
      const base = PRESETS.survival.create();
      const scene = randomScene(base);
      scene.bodies.forEach((a, k) => {
        const original = base.bodies[k]!;
        expect([a.m, a.r]).toEqual([original.m, original.r]);
        expect(Math.hypot(a.vx, a.vy)).toBeCloseTo(Math.hypot(original.vx, original.vy), 10);
        for (const b of scene.bodies.slice(k + 1)) {
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(a.r + b.r);
        }
      });
    }
  });
});

describe('textos', () => {
  it('formata raio e escala temporal', () => {
    expect(formatRadius(0.325)).toBe('0.325 m');
    expect(formatRadius(0.35)).toBe('0.35 m');
    expect([1, 0.25, 0.3, 2].map(formatTimeScale)).toEqual(['1.0×', '0.25×', '0.3×', '2.0×']);
  });

  it('descreve as duas esferas no relatório do POC', () => {
    const world = new World(PRESETS.oblique.create());
    let text = '';
    world.step(2, (event) => {
      if (event.type === 'contact') text ||= contactToText(event.contact);
    });
    expect(text).toContain('POC #1 (E1 ↔ E2)');
    expect(text).toContain('Área de toque');
    expect(text).toContain('E1: vn');
    expect(text).toContain('E2: vn');
  });
});
