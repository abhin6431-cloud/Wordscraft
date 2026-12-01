export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type EnemyArchetype = 'storm_drone' | 'vortex_mine' | 'dive_shrike';

export type EnemyState = 'entering' | 'telegraph' | 'active' | 'dissolve';

export type CollectibleKind = 'solar_orb' | 'aegis_cell';

export interface ScoreState {
  score: number;
  bestScore: number;
  comboCount: number;
  maxCombo: number;
  multiplier: number;
  maxMultiplier: number;
  comboTimer: number;
  comboDuration: number;
  sequence: number;
  orbsCollected: number;
  grazesCount: number;
}

export interface ScoreEventInput {
  eventId: number;
  kind: 'orb' | 'graze' | 'survival_tick' | 'aegis';
  rawPoints: number;
}

export interface ScoreValidationResult {
  accepted: boolean;
  awardedPoints: number;
  newMultiplier: number;
  reason?: string;
}

export interface RunSnapshot {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  maxCombo: number;
  maxMultiplier: number;
  survivalSeconds: number;
  orbsCollected: number;
  grazesCount: number;
}

export interface HudDiscreteSnapshot {
  score: number;
  bestScore: number;
  multiplier: number;
  comboCount: number;
  hull: number;
  maxHull: number;
  dashReady: boolean;
  survivalSeconds: number;
  lowHullWarning: boolean;
}

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hull: number;
  maxHull: number;
  tilt: number;
  scaleX: number;
  scaleY: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashBufferTimer: number;
  dashDirX: number;
  dashDirY: number;
}

export interface EnemyEntity {
  active: boolean;
  id: number;
  archetype: EnemyArchetype;
  state: EnemyState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  stateTimer: number;
  phaseAngle: number;
  targetY: number;
  grazed: boolean;
  hitFlashTimer: number;
  pulseRadius: number;
}

export interface CollectibleEntity {
  active: boolean;
  id: number;
  kind: CollectibleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bobPhase: number;
}

export interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingTextEntity {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}
