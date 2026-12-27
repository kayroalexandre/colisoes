import { SKILLS, type Level } from '../ai/pilot';
import { DEFAULT_PRESET, isPresetKey, type PresetKey } from '../scenarios/presets';

/** Preferências mantidas entre sessões. */
export interface Settings {
  showVectors: boolean;
  showPocAxes: boolean;
  showGhosts: boolean;
  showTouchMarks: boolean;
  showTrails: boolean;
  showGrid: boolean;
  trailLength: number;
  pauseOnPoc: boolean;
  pauseOnlySpheres: boolean;
  soundEnabled: boolean;
  /** 0 a 1 */
  volume: number;
  timeScale: number;
  preset: PresetKey;
  /** Habilidade dos rivais */
  level: Level;
}

type KeysOfType<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never;
}[keyof Settings];
export type BooleanSetting = KeysOfType<boolean>;
type NumericSetting = KeysOfType<number>;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  showVectors: false,
  showPocAxes: true,
  showGhosts: true,
  showTouchMarks: true,
  showTrails: true,
  showGrid: false,
  trailLength: 70,
  pauseOnPoc: false,
  pauseOnlySpheres: true,
  soundEnabled: true,
  volume: 0.75,
  timeScale: 1,
  preset: DEFAULT_PRESET,
  level: 'easy',
};

const RANGES: Record<NumericSetting, readonly [number, number]> = {
  trailLength: [15, 400],
  volume: [0, 1],
  timeScale: [0.1, 3],
};

const STORAGE_KEY = 'colisoes:settings:v2';

/** Aceita qualquer valor e devolve configurações válidas, usando o padrão no que não servir. */
export function parseSettings(raw: unknown): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (typeof raw !== 'object' || raw === null) return settings;
  const source = raw as Record<string, unknown>;

  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (typeof DEFAULT_SETTINGS[key] === 'boolean' && typeof source[key] === 'boolean') {
      settings[key as BooleanSetting] = source[key];
    }
  }
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      settings[key as NumericSetting] = Math.max(min, Math.min(max, value));
    }
  }
  if (isPresetKey(source.preset)) settings.preset = source.preset;
  if (typeof source.level === 'string' && Object.hasOwn(SKILLS, source.level)) {
    settings.level = source.level as Level;
  }
  return settings;
}

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_SETTINGS }; // armazenamento bloqueado ou conteúdo corrompido
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sem armazenamento (modo privado ou cota cheia): a sessão continua normalmente.
  }
}
