/** Histórico de quem joga, guardado só neste aparelho. */
import type { Level } from '../ai/pilot';

export interface PlayerRecord {
  matches: number;
  wins: number;
  streak: number;
  bestStreak: number;
  points: number;
}

const STORAGE_KEY = 'colisoes:record:v1';
const LEVEL_BONUS: Record<Level, number> = { easy: 1, normal: 2, hard: 4 };

/** Vencer com uma esfera desacreditada, ou contra rivais melhores, vale mais. */
export function pointsFor(chanceAtStart: number, level: Level): number {
  return Math.round(Math.min(40, 1 / Math.max(chanceAtStart, 0.01)) * LEVEL_BONUS[level]) * 5;
}

export function withResult(record: PlayerRecord, won: boolean, points: number): PlayerRecord {
  const streak = won ? record.streak + 1 : 0;
  return {
    matches: record.matches + 1,
    wins: record.wins + (won ? 1 : 0),
    streak,
    bestStreak: Math.max(record.bestStreak, streak),
    points: record.points + (won ? points : 0),
  };
}

export function parseRecord(raw: unknown): PlayerRecord {
  const record: PlayerRecord = { matches: 0, wins: 0, streak: 0, bestStreak: 0, points: 0 };
  if (typeof raw !== 'object' || raw === null) return record;
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(record) as (keyof PlayerRecord)[]) {
    const value = source[key];
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) record[key] = value;
  }
  return record;
}

export function loadRecord(): PlayerRecord {
  try {
    return parseRecord(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return parseRecord(null);
  }
}

export function saveRecord(record: PlayerRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Sem armazenamento: o histórico vale só nesta sessão.
  }
}
