import { audioSynth } from './audioSynth';
import {
  applyScoreEventInPlace,
  breakComboInPlace,
  computeDifficultyProfile,
  createInitialScoreState,
  loadVerifiedBestScore,
  saveVerifiedBestScore,
  tickComboTimerInPlace,
} from './scoringEngine';
import type {
  CollectibleEntity,
  CollectibleKind,
  EnemyArchetype,
  EnemyEntity,
  FloatingTextEntity,
  GamePhase,
  HudDiscreteSnapshot,
  ParticleEntity,
  PlayerEntity,
  RunSnapshot,
  ScoreState,
} from './types';

const ENEMY_POOL_SIZE = 20;
const COLLECTIBLE_POOL_SIZE = 24;
const PARTICLE_POOL_SIZE = 240;
const FLOATING_TEXT_POOL_SIZE = 24;

export interface SimulationCallbacks {
  onHudUpdate: (snapshot: HudDiscreteSnapshot) => void;
  onGameOver: (snapshot: RunSnapshot) => void;
}

export interface SimulationBindings {
  comboBarEl: HTMLDivElement | null;
  dashBarEl: HTMLDivElement | null;
}

export class AeroVaultSimulation {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: SimulationCallbacks;
  private bindings: SimulationBindings = { comboBarEl: null, dashBarEl: null };

  private width = 1280;
  private height = 720;
  private dpr = 1;

  private phase: GamePhase = 'title';
  private rafId: number | null = null;
  private lastTimestamp = 0;

  // Clamped simulation timers & juice state
  private elapsedTitleTime = 0;
  private survivalSeconds = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private defeatBeatTimer = 0;
  private isDefeatBeating = false;

  // Spawn & scoring accumulators
  private enemySpawnTimer = 1.4;
  private orbSpawnTimer = 0.7;
  private survivalScoreTimer = 0;
  private nextEventId = 1;
  private nextEntityId = 1;
  private processedEventRing = new Int32Array(32);
  private ringCursor = { index: 0 };

  private scoreState: ScoreState;
  private runStartBestScore = 0;

  // Player & pooled entities (zero heap allocation inside rAF)
  private player: PlayerEntity;
  private enemies: EnemyEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private particles: ParticleEntity[] = [];
  private particleCursor = 0;
  private floatingTexts: FloatingTextEntity[] = [];
  private floatingTextCursor = 0;

  // Input hub
  private heldKeys = new Set<string>();
  private pointerActive = false;
  private pointerX = 0;
  private pointerY = 0;

  // Last pushed discrete HUD signature to avoid redundant React updates
  private lastHudKey = '';
  private parallaxOffset = 0;

  // Cached mountain ridge heights (deterministic, zero allocation per frame)
  private readonly farRidgeOffsets = [0.68, 0.62, 0.7, 0.59, 0.66, 0.57, 0.69, 0.61];
  private readonly midRidgeOffsets = [0.78, 0.73, 0.81, 0.72, 0.79, 0.75, 0.82, 0.74];

  // Cached gradients & static dash arrays (zero per-frame allocations)
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedHaloGrad: CanvasGradient | null = null;
  private readonly laserDashPattern = [8, 6];
  private readonly emptyDashPattern: number[] = [];
  private lastComboBarRatio = -1;
  private lastDashBarRatio = -1;
  private dirtyStaticFrame = true;

  constructor(canvas: HTMLCanvasElement, callbacks: SimulationCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Canvas 2D context unavailable.');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    const initialBest = loadVerifiedBestScore();
    this.scoreState = createInitialScoreState(initialBest);
    this.runStartBestScore = initialBest;

    this.player = this.createDefaultPlayer();
    this.initPools();
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  }

  private createDefaultPlayer(): PlayerEntity {
    return {
      x: this.width * 0.22,
      y: this.height * 0.48,
      vx: 0,
      vy: 0,
      radius: 17,
      hull: 3,
      maxHull: 3,
      tilt: 0,
      scaleX: 1,
      scaleY: 1,
      invulnTimer: 0,
      hitFlashTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashBufferTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
    };
  }

  private initPools(): void {
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      this.enemies.push({
        active: false,
        id: 0,
        archetype: 'storm_drone',
        state: 'entering',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 18,
        stateTimer: 0,
        phaseAngle: 0,
        targetY: 0,
        grazed: false,
        hitFlashTimer: 0,
        pulseRadius: 0,
      });
    }

    for (let i = 0; i < COLLECTIBLE_POOL_SIZE; i++) {
      this.collectibles.push({
        active: false,
        id: 0,
        kind: 'solar_orb',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 13,
        bobPhase: 0,
      });
    }

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 0.4,
        color: '#FBBF24',
      });
    }

    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -38,
        text: '',
        color: '#FEF3C7',
        life: 0,
        maxLife: 0.65,
      });
    }
  }

  public setDomBindings(bindings: SimulationBindings): void {
    this.bindings = bindings;
  }

  public resize(clientWidth: number, clientHeight: number): void {
    const safeW = Math.max(320, Math.floor(clientWidth));
    const safeH = Math.max(320, Math.floor(clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = safeW;
    this.height = safeH;
    this.dpr = dpr;

    this.canvas.width = Math.floor(safeW * dpr);
    this.canvas.height = Math.floor(safeH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pre-build sky & solar halo gradients on resize (never allocate per frame)
    const skyGrad = this.ctx.createLinearGradient(0, 0, 0, safeH);
    skyGrad.addColorStop(0, '#141923');
    skyGrad.addColorStop(0.45, '#212B3D');
    skyGrad.addColorStop(0.78, '#6B4947');
    skyGrad.addColorStop(1, '#C47746');
    this.cachedSkyGrad = skyGrad;

    const sunX = safeW * 0.74;
    const sunY = safeH * 0.34;
    const haloGrad = this.ctx.createRadialGradient(
      sunX,
      sunY,
      18,
      sunX,
      sunY,
      Math.min(safeW, safeH) * 0.34
    );
    haloGrad.addColorStop(0, 'rgba(248, 216, 156, 0.36)');
    haloGrad.addColorStop(0.5, 'rgba(224, 122, 56, 0.12)');
    haloGrad.addColorStop(1, 'rgba(224, 122, 56, 0)');
    this.cachedHaloGrad = haloGrad;
    this.dirtyStaticFrame = true;

    // Keep player inside new viewport bounds
    this.player.x = Math.min(Math.max(40, this.player.x), safeW - 40);
    this.player.y = Math.min(Math.max(40, this.player.y), safeH - 40);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      if (this.phase === 'paused' || this.phase === 'gameover') {
        if (this.dirtyStaticFrame) {
          this.render();
          this.dirtyStaticFrame = false;
        }
      } else {
        this.step(dt);
        this.render();
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setPhase(nextPhase: GamePhase): void {
    this.phase = nextPhase;
    this.dirtyStaticFrame = true;
    if (nextPhase !== 'playing') {
      this.clearHeldInputs();
    }
    if (nextPhase === 'paused') {
      audioSynth.silenceAll();
    }
  }

  public startNewRun(): void {
    const currentBest = Math.max(this.scoreState.bestScore, loadVerifiedBestScore());
    this.scoreState = createInitialScoreState(currentBest);
    this.runStartBestScore = currentBest;
    this.processedEventRing.fill(0);
    this.ringCursor.index = 0;

    this.survivalSeconds = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.defeatBeatTimer = 0;
    this.isDefeatBeating = false;
    this.enemySpawnTimer = 1.45;
    this.orbSpawnTimer = 0.55;
    this.survivalScoreTimer = 0;

    this.player = this.createDefaultPlayer();

    for (let i = 0; i < this.enemies.length; i++) this.enemies[i].active = false;
    for (let i = 0; i < this.collectibles.length; i++) this.collectibles[i].active = false;
    for (let i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (let i = 0; i < this.floatingTexts.length; i++) this.floatingTexts[i].active = false;

    // Seed an inviting opening trail of solar orbs ahead of the glider
    for (let i = 0; i < 4; i++) {
      this.spawnCollectible(
        'solar_orb',
        this.width * (0.58 + i * 0.09),
        this.height * 0.48 + Math.sin(i * 0.8) * 36
      );
    }

    this.clearHeldInputs();
    this.phase = 'playing';
    this.lastHudKey = '';
    this.emitHudIfChanged(true);
    this.updateRefBars();
  }

  public clearHeldInputs(): void {
    this.heldKeys.clear();
    this.pointerActive = false;
  }

  public handleKeyDown(code: string, repeat: boolean): void {
    this.heldKeys.add(code);
    if (this.phase === 'playing' && !repeat && (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')) {
      this.player.dashBufferTimer = 0.13;
    }
  }

  public handleKeyUp(code: string): void {
    this.heldKeys.delete(code);
  }

  public handlePointerDown(clientX: number, clientY: number): void {
    if (this.phase !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerActive = true;
    this.pointerX = clientX - rect.left;
    this.pointerY = clientY - rect.top;
  }

  public handlePointerMove(clientX: number, clientY: number): void {
    if (!this.pointerActive || this.phase !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = clientX - rect.left;
    this.pointerY = clientY - rect.top;
  }

  public handlePointerUp(): void {
    this.pointerActive = false;
  }

  public triggerMobileDash(): void {
    if (this.phase === 'playing') {
      this.player.dashBufferTimer = 0.13;
    }
  }

  private step(dt: number): void {
    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    if (this.phase === 'title') {
      this.elapsedTitleTime += dt;
      this.parallaxOffset += dt * 78;
      // Gentle autopilot bob on Title screen
      this.player.x = this.width * 0.64;
      this.player.y = this.height * 0.46 + Math.sin(this.elapsedTitleTime * 1.45) * 18;
      this.player.tilt = Math.cos(this.elapsedTitleTime * 1.45) * 0.1;
      this.emitAmbientContrail(dt);
      this.updateParticles(dt);
      return;
    }

    // Decay camera trauma & flashes in real dt even during hitstop freeze
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.player.hitFlashTimer > 0) {
      this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    }

    if (this.isDefeatBeating) {
      this.defeatBeatTimer -= dt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.defeatBeatTimer <= 0) {
        this.isDefeatBeating = false;
        this.finalizeGameOver();
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt);
      return;
    }

    this.survivalSeconds += dt;
    this.parallaxOffset += dt * (140 + Math.min(120, this.survivalSeconds * 1.6));

    // Tick combo timer
    const comboExpired = tickComboTimerInPlace(this.scoreState, dt);
    if (comboExpired) {
      this.emitHudIfChanged(true);
    }

    // Periodic survival score tick (every 1.0s)
    this.survivalScoreTimer += dt;
    if (this.survivalScoreTimer >= 1.0) {
      this.survivalScoreTimer -= 1.0;
      applyScoreEventInPlace(
        this.scoreState,
        { eventId: this.nextEventId++, kind: 'survival_tick', rawPoints: 15 },
        this.processedEventRing,
        this.ringCursor
      );
    }

    this.updatePlayer(dt);
    this.updateSpawners(dt);
    this.updateCollectibles(dt);
    this.updateEnemies(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.emitAmbientContrail(dt);

    this.emitHudIfChanged(false);
    this.updateRefBars();
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.dashBufferTimer > 0) p.dashBufferTimer = Math.max(0, p.dashBufferTimer - dt);

    // Exponentially damp squash-and-stretch back to (1, 1)
    const damp = 1 - Math.exp(-14 * dt);
    p.scaleX += (1 - p.scaleX) * damp;
    p.scaleY += (1 - p.scaleY) * damp;

    // Input direction
    let ix = 0;
    let iy = 0;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) ix -= 1;
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) ix += 1;
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) iy -= 1;
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) iy += 1;

    if (ix === 0 && iy === 0 && this.pointerActive) {
      const dx = this.pointerX - p.x;
      const dy = this.pointerY - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        ix = dx / dist;
        iy = dy / dist;
      }
    } else if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }

    // Consume buffered dash if off cooldown
    if (p.dashBufferTimer > 0 && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashBufferTimer = 0;
      p.dashTimer = 0.2;
      p.dashCooldown = 1.15;
      p.invulnTimer = Math.max(p.invulnTimer, 0.24);
      p.dashDirX = ix !== 0 || iy !== 0 ? ix : 1;
      p.dashDirY = ix !== 0 || iy !== 0 ? iy : 0;
      p.scaleX = 1.32;
      p.scaleY = 0.74;
      audioSynth.playDash();
      this.spawnBurst(p.x - 10, p.y, 12, '#14B8A6', 180);
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      const dashSpeed = 760;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      if (Math.random() < 0.75) {
        this.spawnParticle(p.x - 12, p.y + (Math.random() - 0.5) * 12, -90, (Math.random() - 0.5) * 30, 4.5, 0.22, '#5EEAD4');
      }
    } else {
      const moveSpeed = 390;
      const targetVx = ix * moveSpeed;
      const targetVy = iy * moveSpeed;
      const accel = 1 - Math.exp(-13 * dt);
      p.vx += (targetVx - p.vx) * accel;
      p.vy += (targetVy - p.vy) * accel;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Keep inside safe playfield margins
    const marginX = 36;
    const marginY = 58;
    p.x = Math.min(Math.max(marginX, p.x), this.width - marginX);
    p.y = Math.min(Math.max(marginY, p.y), this.height - marginY);

    const targetTilt = Math.max(-0.34, Math.min(0.34, p.vy / 720));
    p.tilt += (targetTilt - p.tilt) * (1 - Math.exp(-15 * dt));
  }

  private updateSpawners(dt: number): void {
    const profile = computeDifficultyProfile(this.survivalSeconds);

    // Orbs & occasional Aegis shield cells
    this.orbSpawnTimer -= dt;
    if (this.orbSpawnTimer <= 0) {
      this.orbSpawnTimer = 0.95 + Math.random() * 0.45;
      const wantsShield = this.player.hull < this.player.maxHull && Math.random() < 0.16;
      const y = 76 + Math.random() * (this.height - 152);
      this.spawnCollectible(wantsShield ? 'aegis_cell' : 'solar_orb', this.width + 30, y);

      // Occasionally spawn a 3-orb diagonal arc
      if (!wantsShield && Math.random() < 0.35) {
        const dir = y > this.height * 0.5 ? -1 : 1;
        this.spawnCollectible('solar_orb', this.width + 82, y + dir * 40);
        this.spawnCollectible('solar_orb', this.width + 134, y + dir * 72);
      }
    }

    // Enemy spawning respecting maxConcurrentEnemies
    this.enemySpawnTimer -= dt;
    if (this.enemySpawnTimer <= 0) {
      this.enemySpawnTimer = profile.spawnIntervalSeconds * (0.88 + Math.random() * 0.24);
      let activeCount = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].active) activeCount++;
      }
      if (activeCount < profile.maxConcurrentEnemies) {
        const roll = Math.random();
        let archetype: EnemyArchetype = 'storm_drone';
        if (profile.unlockShrike && roll > 0.66) {
          archetype = 'dive_shrike';
        } else if (profile.unlockMine && roll > 0.36) {
          archetype = 'vortex_mine';
        }
        this.spawnEnemy(archetype, profile.speedMultiplier);
      }
    }
  }

  private spawnCollectible(kind: CollectibleKind, x: number, y: number): void {
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.active) {
        c.active = true;
        c.id = this.nextEntityId++;
        c.kind = kind;
        c.x = x;
        c.y = Math.min(Math.max(66, y), this.height - 66);
        c.vx = -225 - Math.min(110, this.survivalSeconds * 1.1);
        c.vy = 0;
        c.radius = kind === 'aegis_cell' ? 15 : 13;
        c.bobPhase = Math.random() * Math.PI * 2;
        return;
      }
    }
  }

  private spawnEnemy(archetype: EnemyArchetype, speedMult: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) {
        e.active = true;
        e.id = this.nextEntityId++;
        e.archetype = archetype;
        e.state = 'entering';
        e.grazed = false;
        e.hitFlashTimer = 0;
        e.pulseRadius = 0;
        e.phaseAngle = Math.random() * Math.PI * 2;

        if (archetype === 'storm_drone') {
          e.x = this.width + 36;
          e.y = 74 + Math.random() * (this.height - 148);
          e.vx = -230 * speedMult;
          e.vy = 0;
          e.radius = 18;
          e.stateTimer = 0.55;
          e.targetY = e.y;
        } else if (archetype === 'vortex_mine') {
          e.x = this.width + 36;
          e.y = 110 + Math.random() * (this.height - 220);
          e.vx = -155 * speedMult;
          e.vy = 0;
          e.radius = 20;
          e.stateTimer = 1.1;
          e.targetY = e.y;
        } else {
          // dive_shrike enters from upper/lower right edge and locks onto player Y
          const topSide = Math.random() < 0.5;
          e.x = this.width * (0.72 + Math.random() * 0.22);
          e.y = topSide ? -28 : this.height + 28;
          e.vx = -90;
          e.vy = topSide ? 160 : -160;
          e.radius = 17;
          e.stateTimer = 0.45;
          e.targetY = this.player.y;
        }
        return;
      }
    }
  }

  private updateCollectibles(dt: number): void {
    const p = this.player;
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.active) continue;

      c.bobPhase += dt * 4.2;
      c.x += c.vx * dt;
      c.y += Math.sin(c.bobPhase) * 26 * dt;

      if (c.x < -50) {
        c.active = false;
        continue;
      }

      // Subtle magnetic pull when close
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 105 && dist > 1) {
        const pull = (1 - dist / 105) * 280 * dt;
        c.x += (dx / dist) * pull;
        c.y += (dy / dist) * pull;
      }

      if (dist <= p.radius + c.radius + 6) {
        c.active = false;
        if (c.kind === 'aegis_cell') {
          if (p.hull < p.maxHull) {
            p.hull += 1;
          }
          const res = applyScoreEventInPlace(
            this.scoreState,
            { eventId: this.nextEventId++, kind: 'aegis', rawPoints: 150 },
            this.processedEventRing,
            this.ringCursor
          );
          audioSynth.playShieldRestore();
          this.spawnBurst(c.x, c.y, 14, '#14B8A6', 165);
          this.spawnFloatingText(c.x, c.y - 14, `+${res.awardedPoints} AEGIS`, '#5EEAD4');
          this.emitHudIfChanged(true);
        } else {
          const res = applyScoreEventInPlace(
            this.scoreState,
            { eventId: this.nextEventId++, kind: 'orb', rawPoints: 100 },
            this.processedEventRing,
            this.ringCursor
          );
          audioSynth.playOrbPickup(res.newMultiplier);
          this.spawnBurst(c.x, c.y, 9, '#FBBF24', 140);
          const multTag = res.newMultiplier > 1 ? ` x${res.newMultiplier}` : '';
          this.spawnFloatingText(c.x, c.y - 12, `+${res.awardedPoints}${multTag}`, '#FDE68A');
          this.emitHudIfChanged(true);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const speedMult = computeDifficultyProfile(this.survivalSeconds).speedMultiplier;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      }

      if (e.state === 'dissolve') {
        e.stateTimer -= dt;
        e.x += e.vx * 0.4 * dt;
        e.y += e.vy * 0.4 * dt;
        if (e.stateTimer <= 0) {
          e.active = false;
        }
        continue;
      }

      if (e.archetype === 'storm_drone') {
        if (e.state === 'entering') {
          e.x += e.vx * dt;
          e.stateTimer -= dt;
          if (e.stateTimer <= 0 || e.x < this.width * 0.84) {
            e.state = 'telegraph';
            e.stateTimer = 0.55;
            e.vx = 0;
            audioSynth.playTelegraph();
          }
        } else if (e.state === 'telegraph') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'active';
            e.vx = -560 * speedMult;
            this.spawnBurst(e.x + 12, e.y, 6, '#F87171', 110);
          }
        } else {
          e.x += e.vx * dt;
        }
      } else if (e.archetype === 'vortex_mine') {
        e.phaseAngle += dt * 3.1;
        e.x += e.vx * dt;
        e.y += Math.sin(e.phaseAngle) * 72 * dt;

        if (e.state === 'entering') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'telegraph';
            e.stateTimer = 0.65;
            e.pulseRadius = 0;
          }
        } else if (e.state === 'telegraph') {
          e.stateTimer -= dt;
          e.pulseRadius = (1 - e.stateTimer / 0.65) * 58;
          if (e.stateTimer <= 0) {
            e.state = 'active';
            e.stateTimer = 0.25;
            e.pulseRadius = 58;
            this.spawnBurst(e.x, e.y, 10, '#C084FC', 150);
          }
        } else {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'entering';
            e.stateTimer = 1.05;
            e.pulseRadius = 0;
          }
        }
      } else {
        // dive_shrike
        if (e.state === 'entering') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'telegraph';
            e.stateTimer = 0.48;
            e.targetY = p.y;
            e.vx = 0;
            e.vy = 0;
            audioSynth.playTelegraph();
          }
        } else if (e.state === 'telegraph') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'active';
            const dx = p.x - e.x;
            const dy = e.targetY - e.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const diveSpeed = 520 * speedMult;
            e.vx = (dx / len) * diveSpeed;
            e.vy = (dy / len) * diveSpeed;
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
      }

      if (e.x < -80 || e.y < -90 || e.y > this.height + 90) {
        e.active = false;
        continue;
      }

      // Collision & Near-Miss Graze Detection
      const effectiveRadius =
        e.archetype === 'vortex_mine' && e.state === 'active' ? e.radius + 32 : e.radius;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);

      if (dist <= p.radius + effectiveRadius - 3) {
        if (p.invulnTimer <= 0) {
          this.handlePlayerDamage(e);
        }
      } else if (!e.grazed && dist <= p.radius + effectiveRadius + 34) {
        e.grazed = true;
        const res = applyScoreEventInPlace(
          this.scoreState,
          { eventId: this.nextEventId++, kind: 'graze', rawPoints: 75 },
          this.processedEventRing,
          this.ringCursor
        );
        audioSynth.playGraze();
        this.spawnBurst((p.x + e.x) * 0.5, (p.y + e.y) * 0.5, 6, '#38BDF8', 130);
        this.spawnFloatingText(p.x, p.y - 24, `GRAZE +${res.awardedPoints}`, '#7DD3FC');
        this.emitHudIfChanged(true);
      }
    }
  }

  private handlePlayerDamage(sourceEnemy: EnemyEntity): void {
    const p = this.player;
    p.hull = Math.max(0, p.hull - 1);
    p.invulnTimer = 1.25;
    p.hitFlashTimer = 0.08;
    p.scaleX = 0.72;
    p.scaleY = 1.32;

    // Knockback impulse away from hazard
    const dx = p.x - sourceEnemy.x;
    const dy = p.y - sourceEnemy.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    p.vx = (dx / len) * 280;
    p.vy = (dy / len) * 280;

    // Enemy enters brief KO dissolve transition rather than popping abruptly
    sourceEnemy.state = 'dissolve';
    sourceEnemy.stateTimer = 0.28;
    sourceEnemy.hitFlashTimer = 0.07;

    breakComboInPlace(this.scoreState);
    this.hitstopTimer = 0.055;
    this.trauma = Math.min(1, this.trauma + 0.72);
    this.spawnBurst(p.x, p.y, 20, '#F87171', 230);
    audioSynth.playHeavyHit();
    this.emitHudIfChanged(true);

    if (p.hull <= 0) {
      this.isDefeatBeating = true;
      this.defeatBeatTimer = 0.45;
      audioSynth.playDefeat();
    }
  }

  private finalizeGameOver(): void {
    this.phase = 'gameover';
    this.clearHeldInputs();
    const isNewBest = this.scoreState.score > this.runStartBestScore;
    saveVerifiedBestScore(this.scoreState.bestScore);

    this.callbacks.onGameOver({
      score: Math.round(this.scoreState.score),
      bestScore: Math.round(this.scoreState.bestScore),
      isNewBest,
      maxCombo: this.scoreState.maxCombo,
      maxMultiplier: this.scoreState.maxMultiplier,
      survivalSeconds: Math.round(this.survivalSeconds),
      orbsCollected: this.scoreState.orbsCollected,
      grazesCount: this.scoreState.grazesCount,
    });
  }

  private emitAmbientContrail(dt: number): void {
    if (Math.random() < dt * 32) {
      this.spawnParticle(
        this.player.x - 20,
        this.player.y + (Math.random() - 0.5) * 6,
        -120 - Math.random() * 45,
        (Math.random() - 0.5) * 14,
        2.5,
        0.26,
        this.player.dashTimer > 0 ? '#5EEAD4' : '#F3D4A0'
      );
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const mag = speed * (0.45 + Math.random() * 0.75);
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * mag,
        Math.sin(angle) * mag,
        2.5 + Math.random() * 3,
        0.24 + Math.random() * 0.22,
        color
      );
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.color = color;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const slot = this.floatingTexts[this.floatingTextCursor];
    this.floatingTextCursor = (this.floatingTextCursor + 1) % FLOATING_TEXT_POOL_SIZE;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -44;
    slot.text = text;
    slot.color = color;
    slot.life = 0.65;
    slot.maxLife = 0.65;
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private emitHudIfChanged(force: boolean): void {
    const dashReady = this.player.dashCooldown <= 0;
    const sec = Math.floor(this.survivalSeconds);
    const lowHull = this.player.hull === 1;
    const key = `${this.scoreState.score}|${this.scoreState.bestScore}|${this.scoreState.multiplier}|${this.scoreState.comboCount}|${this.player.hull}|${dashReady ? 1 : 0}|${sec}|${lowHull ? 1 : 0}`;
    if (!force && key === this.lastHudKey) {
      return;
    }
    this.lastHudKey = key;
    this.callbacks.onHudUpdate({
      score: Math.round(this.scoreState.score),
      bestScore: Math.round(this.scoreState.bestScore),
      multiplier: this.scoreState.multiplier,
      comboCount: this.scoreState.comboCount,
      hull: this.player.hull,
      maxHull: this.player.maxHull,
      dashReady,
      survivalSeconds: sec,
      lowHullWarning: lowHull,
    });
  }

  private updateRefBars(): void {
    if (this.bindings.comboBarEl) {
      const rawRatio =
        this.scoreState.comboCount > 0 && this.scoreState.comboDuration > 0
          ? Math.max(0, Math.min(1, this.scoreState.comboTimer / this.scoreState.comboDuration))
          : 0;
      const quantized = Math.round(rawRatio * 60) / 60;
      if (quantized !== this.lastComboBarRatio) {
        this.lastComboBarRatio = quantized;
        this.bindings.comboBarEl.style.transform = `scaleX(${quantized})`;
      }
    }

    if (this.bindings.dashBarEl) {
      const rawReady =
        this.player.dashCooldown <= 0
          ? 1
          : Math.max(0, Math.min(1, 1 - this.player.dashCooldown / 1.15));
      const quantized = Math.round(rawReady * 60) / 60;
      if (quantized !== this.lastDashBarRatio) {
        this.lastDashBarRatio = quantized;
        this.bindings.dashBarEl.style.transform = `scaleX(${quantized})`;
      }
    }
  }

  // =========================================================================
  // RENDERING (Multi-plane Parallax Backdrop + Crisp Vector Silhouettes)
  // =========================================================================

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.save();

    // Decaying trauma^2 camera shake
    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma * 13;
      const sx = (Math.random() - 0.5) * 2 * shake;
      const sy = (Math.random() - 0.5) * 2 * shake;
      ctx.translate(sx, sy);
    }

    // 1. Atmospheric Dusk Sky Gradient (cached on resize)
    if (this.cachedSkyGrad) {
      ctx.fillStyle = this.cachedSkyGrad;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }

    // 2. Solar Disc & Atmospheric Halo (cached on resize)
    const sunX = w * 0.74;
    const sunY = h * 0.34;
    if (this.cachedHaloGrad) {
      ctx.fillStyle = this.cachedHaloGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(w, h) * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#F7DBA7';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();

    // 3. Far & Mid Parallax Mountain Silhouettes
    this.drawRidgeLayer(ctx, w, h, this.parallaxOffset * 0.18, this.farRidgeOffsets, '#272F40');
    this.drawRidgeLayer(ctx, w, h, this.parallaxOffset * 0.42, this.midRidgeOffsets, '#181E2B');

    // 4. Wind Streaks for speed sensation
    ctx.strokeStyle = 'rgba(244, 239, 230, 0.08)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const span = w + 260;
      const sx = span - ((this.parallaxOffset * (1.2 + (i % 3) * 0.35) + i * 210) % span);
      const sy = ((i * 117) % (h - 140)) + 70;
      const len = 65 + (i % 4) * 28;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + len, sy);
      ctx.stroke();
    }

    // 5. Collectibles
    for (let i = 0; i < this.collectibles.length; i++) {
      const c = this.collectibles[i];
      if (!c.active) continue;
      this.drawCollectible(ctx, c);
    }

    // 6. Enemies & Telegraph Lines
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      this.drawEnemy(ctx, e);
    }

    // 7. Player Glider (hidden if defeat beat completed)
    if (!(this.isDefeatBeating && this.player.hull <= 0 && this.defeatBeatTimer < 0.15)) {
      this.drawPlayer(ctx, this.player);
    }

    // 8. Pooled Particles
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 9. Floating Score Popups
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#141923';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawRidgeLayer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scroll: number,
    heights: number[],
    fillColor: string
  ): void {
    const segW = Math.max(180, w / 4);
    const period = segW * heights.length;
    const offset = scroll % period;

    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.moveTo(-40, h + 20);
    for (let repeat = 0; repeat < 2; repeat++) {
      for (let i = 0; i < heights.length; i++) {
        const x = repeat * period + i * segW - offset;
        const y = h * heights[i];
        ctx.lineTo(x, y);
      }
    }
    ctx.lineTo(w + period, h + 20);
    ctx.closePath();
    ctx.fill();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerEntity): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt);
    ctx.scale(p.scaleX, p.scaleY);

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.45;
    }

    // Subtle dash aura ring
    if (p.dashTimer > 0) {
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bodyColor = p.hitFlashTimer > 0 ? '#FFFFFF' : '#F4EFE6';
    const trimColor = p.hitFlashTimer > 0 ? '#FFFFFF' : '#E07A38';

    // Dark outline silhouette
    ctx.fillStyle = '#111620';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-18, -15);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-18, 15);
    ctx.closePath();
    ctx.fill();

    // Main delta fuselage
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(-15, -12);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-15, 12);
    ctx.closePath();
    ctx.fill();

    // Burnt amber wing stripe
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-12, -8);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill();

    // Teal canopy & thruster core
    ctx.fillStyle = '#14B8A6';
    ctx.beginPath();
    ctx.ellipse(4, 0, 6.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawCollectible(ctx: CanvasRenderingContext2D, c: CollectibleEntity): void {
    ctx.save();
    ctx.translate(c.x, c.y);

    if (c.kind === 'solar_orb') {
      // Halo
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, c.radius + 6, 0, Math.PI * 2);
      ctx.fill();

      // Dark outer diamond silhouette
      ctx.fillStyle = '#141923';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();

      // Warm gold core
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Aegis Cell (hexagonal teal shield pickup)
      ctx.fillStyle = 'rgba(20, 184, 166, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, c.radius + 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#141923';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k - Math.PI / 6;
        const px = Math.cos(a) * 15;
        const py = Math.sin(a) * 15;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#14B8A6';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k - Math.PI / 6;
        const px = Math.cos(a) * 12;
        const py = Math.sin(a) * 12;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#CCFBF1';
      ctx.fillRect(-2, -6, 4, 12);
      ctx.fillRect(-6, -2, 12, 4);
    }

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    ctx.save();
    if (e.state === 'dissolve') {
      ctx.globalAlpha = Math.max(0, e.stateTimer / 0.28);
    }

    // Telegraph cues BEFORE active hitbox
    if (e.archetype === 'storm_drone' && e.state === 'telegraph') {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash(this.laserDashPattern);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(0, e.y);
      ctx.stroke();
      ctx.setLineDash(this.emptyDashPattern);
    }

    if (e.archetype === 'dive_shrike' && e.state === 'telegraph') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash(this.laserDashPattern);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(this.player.x, e.targetY);
      ctx.stroke();
      ctx.setLineDash(this.emptyDashPattern);
    }

    if (e.archetype === 'vortex_mine' && (e.state === 'telegraph' || e.state === 'active')) {
      ctx.strokeStyle =
        e.state === 'active' ? 'rgba(192, 132, 252, 0.85)' : 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = e.state === 'active' ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + e.pulseRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(e.x, e.y);
    const flash = e.hitFlashTimer > 0;

    if (e.archetype === 'storm_drone') {
      ctx.fillStyle = '#111620';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(14, -16);
      ctx.lineTo(8, 0);
      ctx.lineTo(14, 16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flash ? '#FFFFFF' : '#DC2626';
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(11, -12);
      ctx.lineTo(6, 0);
      ctx.lineTo(11, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FCA5A5';
      ctx.beginPath();
      ctx.arc(-4, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.archetype === 'vortex_mine') {
      ctx.rotate(e.phaseAngle * 0.6);
      ctx.fillStyle = '#111620';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 4) * k;
        const r = k % 2 === 0 ? 22 : 13;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flash ? '#FFFFFF' : '#7C3AED';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // dive_shrike
      ctx.fillStyle = '#111620';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(16, -14);
      ctx.lineTo(16, 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flash ? '#FFFFFF' : '#EA580C';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(13, -10);
      ctx.lineTo(13, 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(2, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
