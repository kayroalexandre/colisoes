export interface Point {
  x: number;
  y: number;
}

export interface Velocity {
  vx: number;
  vy: number;
}

/** Esfera maciça. Unidades no SI: metros, quilogramas, segundos e radianos. */
export interface Body extends Point, Velocity {
  id: number;
  /** Massa (kg) */
  m: number;
  /** Raio (m) */
  r: number;
  /** Velocidade angular (rad/s), positiva no sentido anti-horário */
  spin: number;
  /** Orientação acumulada (rad), usada apenas para desenhar a rotação */
  angle: number;
}

export interface Material {
  /** Coeficiente de restituição: 1 devolve toda a energia normal */
  restitution: number;
  /** Coeficiente de atrito de Coulomb no contato */
  friction: number;
}

export interface Scene {
  arenaRadius: number;
  bodies: Body[];
  material: Material;
  /** Ativa a regra das linhas: ganhar na parede, perder no corte e sumir sem nenhuma */
  linesRule: boolean;
  /** Quando presente, a parede avança para dentro até o raio mínimo */
  closing?: Closing;
  /** Até este instante as linhas não podem ser cortadas (s) */
  shieldUntil?: number;
}

export interface Closing {
  /** Instante em que a parede começa a andar (s) */
  after: number;
  /** Rapidez da parede (m/s) */
  speed: number;
  minRadius: number;
}

/** Linha presa à parede em (`x`, `y`) e, na outra ponta, ao centro da esfera dona. */
export interface Line extends Point {
  id: number;
  owner: number;
}

export type CollisionKind = 'spheres' | 'wall';

/** Estado de uma esfera decomposto na base local (n̂, t̂) do contato. */
export interface ContactBody {
  id: number;
  center: Point;
  before: Velocity;
  after: Velocity;
  vnBefore: number;
  vnAfter: number;
  vtBefore: number;
  vtAfter: number;
  spinBefore: number;
  spinAfter: number;
}

/** Tamanho real do toque, que depende das curvaturas, das massas e da força. */
export interface ContactPatch {
  /** Raio da área circular de toque (m) */
  radius: number;
  /** Quanto as superfícies se comprimem (m) */
  compression: number;
  /** Quanto tempo ficam encostadas (s) */
  duration: number;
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
  /** Impulso na direção normal (N·s) */
  impulse: number;
  /** Impulso de atrito, na direção tangente (N·s) */
  frictionImpulse: number;
  /** 0° é uma batida de frente; perto de 90° é um raspão */
  angleDeg: number;
  patch: ContactPatch;
  /** Uma esfera em contatos com a parede, duas em contatos entre esferas. */
  bodies: ContactBody[];
}

export type WorldEvent =
  | { type: 'contact'; contact: Contact }
  | { type: 'cut'; line: Line; by: number; at: Point; ownerCenter: Point }
  | { type: 'eliminated'; body: Body }
  | { type: 'closing' };
