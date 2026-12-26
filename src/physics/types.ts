/** Índice de uma das duas esferas do sistema. */
export type BodyIndex = 0 | 1;

export interface Velocity {
  vx: number;
  vy: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Esfera rígida. Unidades no SI: metros, quilogramas e segundos. */
export interface Body extends Point, Velocity {
  /** Massa (kg) */
  m: number;
  /** Raio (m) */
  r: number;
}

export type BodyPair = [Body, Body];

/** `ss`: esfera com esfera. `w1` e `w2`: esfera 1 ou 2 com a parede. */
export type CollisionKind = 'ss' | 'w1' | 'w2';

export interface CollisionEvent {
  kind: CollisionKind;
  /** Tempo até o contato (s) */
  t: number;
}

/** Estado de uma esfera decomposto na base local (n̂, t̂) do contato. */
export interface ContactBody {
  index: BodyIndex;
  center: Point;
  before: Velocity;
  after: Velocity;
  vnBefore: number;
  vnAfter: number;
  vtBefore: number;
  vtAfter: number;
}

/** Registro completo de um ponto de contato (POC). */
export interface Contact extends Point {
  id: number;
  kind: CollisionKind;
  /** Instante da simulação (s) */
  time: number;
  /** Normal unitária */
  nx: number;
  ny: number;
  /** Tangente unitária */
  tx: number;
  ty: number;
  /** Módulo do impulso (N·s) */
  impulse: number;
  angleDeg: number;
  /** Uma esfera em contatos com a parede, duas em contatos entre esferas. */
  bodies: [ContactBody] | [ContactBody, ContactBody];
}

export interface Scene {
  arenaRadius: number;
  bodies: BodyPair;
}
