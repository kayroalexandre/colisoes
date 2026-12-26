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
      showGrid: false,
      showTrails: 'sim',
      volume: 9,
      timeScale: NaN,
      preset: 'toString',
      invasor: 1,
    });
    expect(parsed).toEqual({ ...DEFAULT_SETTINGS, showGrid: false, volume: 1 });
  });
});

describe('cenário aleatório', () => {
  it('mantém massas e raios, sem sobrepor as esferas', () => {
    for (let i = 0; i < 200; i++) {
      const scene = randomScene(PRESETS.heavyLight);
      const [a, b] = scene.bodies;
      expect([a.m, a.r, b.m, b.r]).toEqual([10, 0.525, 1, 0.21]);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(a.r + b.r);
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
    const world = new World(PRESETS.oblique);
    const text = contactToText(world.jumpTo(world.nextEvent()!)!);
    expect(text).toContain('POC #1 (Esfera 1 ↔ Esfera 2)');
    expect(text).toContain('E1: vn');
    expect(text).toContain('E2: vn');
  });
});
