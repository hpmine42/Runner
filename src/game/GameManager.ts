import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PlayerAction } from '../player/types';
import type { RunnerWorld } from '../world/RunnerWorld';
import { ParticleSystem } from './ParticleSystem';
import { createRadialTexture } from '../world/textures';

const TRACK_X = [-2.6, 0, 2.6] as const;
const PLAYER_Z = 3;
const BASE_SPEED = 6;
const READY_SPEED = 3.5;
const MAX_SPEED = 18;
const COMBO_WINDOW = 2.4;
const MAX_COMBO_MULTIPLIER = 5;
const CRASH_DURATION = 0.8;
const THEME_DURATION = 28;
const STYLE_WINDOW = 2.2;
const MAX_STYLE_MULTIPLIER = 5;

export type GameState = 'ready' | 'running' | 'gameover';
type ObstacleKind = 'barrier' | 'train' | 'overhead' | 'cone';

type Obstacle = {
  kind: ObstacleKind;
  lane: number;
  group: Group;
};

export type PowerUpKind = 'shield' | 'magnet' | 'boost';

type PowerUp = {
  kind: PowerUpKind;
  lane: number;
  group: Group;
};

type Coin = {
  lane: number;
  group: Group;
};

/** Owns the run state, procedural spawning, scoring, and collision checks. */
export class GameManager {
  private readonly world: RunnerWorld;
  private readonly particles: ParticleSystem;
  private readonly boxGeometry = new BoxGeometry(1, 1, 1);
  private readonly trainBodyGeometry = new RoundedBoxGeometry(1.75, 2.25, 4.2, 3, 0.18);
  private readonly trainWheelGeometry = new CylinderGeometry(0.28, 0.28, 0.16, 12);
  private readonly trainHubGeometry = new CylinderGeometry(0.12, 0.12, 0.18, 12);
  private readonly coneGeometry = new ConeGeometry(0.42, 0.85, 12);
  private readonly objectShadowGeometry = new PlaneGeometry(1, 1);
  private readonly coinGeometry = new CylinderGeometry(0.31, 0.31, 0.075, 32);
  private readonly coinRimGeometry = new TorusGeometry(0.34, 0.055, 10, 32);
  private readonly powerUpGeometry = new SphereGeometry(0.32, 16, 12);
  private readonly powerUpRingGeometry = new TorusGeometry(0.46, 0.045, 8, 24);
  private readonly glowTexture = createRadialTexture(48);
  private readonly coinGlowMaterial = new SpriteMaterial({
    color: '#ffd27a',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.25,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly headlightGlowMaterial = new SpriteMaterial({
    color: '#fff0b8',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.38,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly powerUpMaterials: Record<PowerUpKind, MeshStandardMaterial> = {
    shield: new MeshStandardMaterial({
      color: '#83e6ed',
      emissive: '#2b9fb5',
      emissiveIntensity: 0.8,
      roughness: 0.35,
      metalness: 0.15,
    }),
    magnet: new MeshStandardMaterial({
      color: '#ff8fbf',
      emissive: '#b84d87',
      emissiveIntensity: 0.8,
      roughness: 0.35,
      metalness: 0.15,
    }),
    boost: new MeshStandardMaterial({
      color: '#ffd37a',
      emissive: '#c77b32',
      emissiveIntensity: 0.8,
      roughness: 0.35,
      metalness: 0.15,
    }),
  };
  private readonly powerUpGlowMaterials: Record<PowerUpKind, SpriteMaterial> = {
    shield: new SpriteMaterial({
      color: '#83e6ed',
      map: this.glowTexture,
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    magnet: new SpriteMaterial({
      color: '#ff8fbf',
      map: this.glowTexture,
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
    boost: new SpriteMaterial({
      color: '#ffd37a',
      map: this.glowTexture,
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  };
  private readonly objectShadowMaterial = new MeshBasicMaterial({
    color: '#050812',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  private readonly barrierMaterial = new MeshStandardMaterial({
    color: '#e89352',
    roughness: 0.7,
    metalness: 0.08,
    flatShading: true,
  });
  private readonly coneMaterial = new MeshStandardMaterial({
    color: '#ff8fbf',
    roughness: 0.68,
    metalness: 0.04,
    flatShading: true,
  });
  private readonly warningMaterial = new MeshStandardMaterial({
    color: '#6b4b2c',
    emissive: '#ffe0a3',
    emissiveIntensity: 1.1,
    roughness: 0.4,
    metalness: 0.08,
  });
  private readonly trainMaterial = new MeshStandardMaterial({
    color: '#71808c',
    roughness: 0.42,
    metalness: 0.38,
    flatShading: false,
  });
  private readonly trainWindowMaterial = new MeshStandardMaterial({
    color: '#6b4525',
    emissive: '#ffe2a0',
    emissiveIntensity: 1.1,
    roughness: 0.35,
    metalness: 0.12,
  });
  private readonly trainRedMaterial = new MeshStandardMaterial({
    color: '#5c2528',
    emissive: '#ff6f61',
    emissiveIntensity: 1.05,
    roughness: 0.35,
    metalness: 0.1,
  });
  private readonly overheadMaterial = new MeshStandardMaterial({
    color: '#192f3b',
    roughness: 0.65,
    metalness: 0.35,
    flatShading: true,
  });
  private readonly coinMaterial = new MeshStandardMaterial({
    color: '#ffd27a',
    emissive: '#d98232',
    emissiveIntensity: 1.1,
    roughness: 0.25,
    metalness: 0.55,
  });
  private readonly coinCoreMaterial = new MeshBasicMaterial({ color: '#fff0b8' });
  private obstacles: Obstacle[] = [];
  private coinObjects: Coin[] = [];
  private powerUps: PowerUp[] = [];
  private currentState: GameState = 'ready';
  private scoreValue = 0;
  private coinCount = 0;
  private elapsed = 0;
  private themeIndex = 0;
  private currentSpeed = BASE_SPEED;
  private comboCount = 0;
  private comboTimer = 0;
  private styleChainValue = 0;
  private styleTimer = 0;
  private bestStyleChainValue = 0;
  private speedBoost = 0;
  private crashTimer = 0;
  private crashDirection = 1;
  private crashStartSpeed = BASE_SPEED;
  private spawnTimer = 0;
  private coinTimer = 0;
  private powerUpTimer = 12;
  private shieldTime = 0;
  private magnetTime = 0;
  private powerUpBoostTime = 0;
  private lastObstacleLane = 1;

  constructor(world: RunnerWorld) {
    this.world = world;
    this.particles = new ParticleSystem(world);
    this.world.setSpeed(READY_SPEED);
    this.world.setTheme?.(0);
    this.world.player.reset();
    this.spawnOpeningPattern();
  }

  get state(): GameState {
    return this.currentState;
  }

  get score(): number {
    return Math.floor(this.scoreValue);
  }

  get coins(): number {
    return this.coinCount;
  }

  get speed(): number {
    return this.currentSpeed;
  }

  get comboMultiplier(): number {
    return Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.floor(this.comboCount / 5));
  }

  get styleChain(): number {
    return this.styleChainValue;
  }

  get bestStyleChain(): number {
    return this.bestStyleChainValue;
  }

  get styleMultiplier(): number {
    return Math.min(MAX_STYLE_MULTIPLIER, Math.max(1, this.styleChainValue));
  }

  get isBoosting(): boolean {
    return this.speedBoost > 0.05;
  }

  get activePowerUp(): { kind: PowerUpKind; remaining: number } | null {
    if (this.shieldTime > 0) return { kind: 'shield', remaining: this.shieldTime };
    if (this.magnetTime > 0) return { kind: 'magnet', remaining: this.magnetTime };
    if (this.powerUpBoostTime > 0) return { kind: 'boost', remaining: this.powerUpBoostTime };
    return null;
  }

  get isShielded(): boolean {
    return this.shieldTime > 0;
  }

  get isCrashing(): boolean {
    return this.currentState === 'gameover' && this.crashTimer < CRASH_DURATION;
  }

  get crashProgress(): number {
    return Math.min(1, this.crashTimer / CRASH_DURATION);
  }

  start(): void {
    if (this.currentState === 'running') {
      return;
    }

    this.resetRun();
    this.currentState = 'running';

    this.spawnOpeningPattern();
    this.spawnTimer = 1.15;
    this.coinTimer = 2.4;
  }

  handleAction(action: PlayerAction): void {
    if (this.currentState === 'ready') {
      this.start();
      return;
    }
    if (this.currentState === 'running') {
      const player = this.world.player;
      const wasAirborne = player.isAirborne;
      const wasRolling = player.isRolling;
      const wasAirRollActive = player.isAirRollActive;
      this.world.handleAction(action);
      if (action === 'roll' && wasAirborne && !wasRolling) {
        this.registerStyle();
      } else if (action === 'jump' && wasAirRollActive) {
        this.registerStyle();
      }
      if (action === 'roll' && !wasRolling) {
        this.particles.burst(player.group.position, 6, -0.65);
      }
    }
  }

  update(delta: number): void {
    const step = Math.min(Math.max(delta, 0), 0.05);

    if (this.currentState === 'ready') {
      this.world.setSpeed(READY_SPEED);
      const travel = READY_SPEED * step;
      for (const obstacle of this.obstacles) {
        obstacle.group.position.z += travel;
        if (obstacle.group.position.z > 16) {
          obstacle.group.position.z -= 55;
        }
      }
      for (const coin of this.coinObjects) {
        coin.group.position.z += travel;
        coin.group.position.y = Math.sin(coin.group.position.z * 0.7 + this.elapsed * 3) * 0.08;
        coin.group.rotation.y += step * 2.4;
        if (coin.group.position.z > 16) {
          coin.group.position.z -= 55;
        }
      }
      this.updatePowerUps(step, travel);
      this.world.update(step);
      this.particles.update(step);
      return;
    }
    if (this.currentState === 'gameover') {
      if (this.isCrashing) {
        this.crashTimer = Math.min(CRASH_DURATION, this.crashTimer + step);
        const progress = this.crashProgress;
        this.currentSpeed = this.crashStartSpeed * (1 - progress);
        this.world.setSpeed(this.currentSpeed);
        this.world.update(step, progress, this.crashDirection);
        this.particles.update(step);
        if (this.crashTimer >= CRASH_DURATION) {
          this.world.setSpeed(0);
        }
      } else {
        this.particles.update(step);
      }
      return;
    }

    this.elapsed += step;
    const nextTheme = Math.floor(this.elapsed / THEME_DURATION) % 3;
    if (nextTheme !== this.themeIndex) {
      this.themeIndex = nextTheme;
      this.world.setTheme?.(nextTheme);
    }
    this.comboTimer = Math.max(0, this.comboTimer - step);
    if (this.comboTimer === 0) {
      this.comboCount = 0;
    }
    if (this.styleTimer > 0) {
      this.styleTimer = Math.max(0, this.styleTimer - step);
      if (this.styleTimer === 0) {
        this.styleChainValue = 0;
      }
    }
    this.speedBoost = Math.max(0, this.speedBoost - step * 0.18);
    this.shieldTime = Math.max(0, this.shieldTime - step);
    this.magnetTime = Math.max(0, this.magnetTime - step);
    this.powerUpBoostTime = Math.max(0, this.powerUpBoostTime - step);
    if (this.shieldTime === 0) {
      this.world.player.setShield?.(false);
    }
    this.currentSpeed = Math.min(
      MAX_SPEED,
      BASE_SPEED + this.elapsed * 0.2 + this.speedBoost,
    );
    this.world.setSpeed(this.currentSpeed);
    this.scoreValue += step * this.currentSpeed * 2;

    this.spawnTimer -= step;
    if (this.spawnTimer <= 0) {
      this.spawnObstacle();
      this.spawnTimer = this.nextSpawnInterval();
    }

    this.coinTimer -= step;
    if (this.coinTimer <= 0) {
      this.spawnCoinLine();
      this.coinTimer = (this.themeIndex === 2 ? 1.8 : 2.4) + Math.random() * 1.2;
    }

    this.powerUpTimer -= step;
    if (this.powerUpTimer <= 0) {
      this.spawnPowerUp();
      this.powerUpTimer = (this.themeIndex === 2 ? 9 : 12) + Math.random() * 5;
    }

    const travel = this.currentSpeed * step;
    for (const obstacle of this.obstacles) {
      obstacle.group.position.z += travel;
    }
    for (const coin of this.coinObjects) {
      coin.group.position.z += travel;
      coin.group.position.y = Math.sin(coin.group.position.z * 0.7 + this.elapsed * 3) * 0.08;
      coin.group.rotation.y += step * 2.4;
      if (this.magnetTime > 0) {
        const dx = this.world.player.group.position.x - coin.group.position.x;
        const dz = PLAYER_Z - coin.group.position.z;
        if (Math.abs(dx) < 3 && Math.abs(dz) < 5) {
          const attraction = 1 - Math.exp(-5 * step);
          coin.group.position.x += dx * attraction;
          coin.group.position.z += dz * attraction;
        }
      }
    }
    this.updatePowerUps(step, travel);

    this.world.update(step);
    const collided = this.checkCollisions();
    this.particles.update(step);
    if (collided) {
      return;
    }
    this.removePassedObjects();
  }

  dispose(): void {
    this.clearObjects();
    this.particles.dispose();
    this.glowTexture.dispose();
    this.coinGlowMaterial.dispose();
    this.headlightGlowMaterial.dispose();
    this.objectShadowGeometry.dispose();
    this.objectShadowMaterial.dispose();
    this.coneGeometry.dispose();
    this.coneMaterial.dispose();
    this.powerUpGeometry.dispose();
    this.powerUpRingGeometry.dispose();
    Object.values(this.powerUpMaterials).forEach((material) => material.dispose());
    Object.values(this.powerUpGlowMaterials).forEach((material) => material.dispose());
  }

  private resetRun(): void {
    this.clearObjects();
    this.scoreValue = 0;
    this.coinCount = 0;
    this.elapsed = 0;
    this.themeIndex = 0;
    this.world.setTheme?.(0);
    this.currentSpeed = BASE_SPEED;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.styleChainValue = 0;
    this.styleTimer = 0;
    this.bestStyleChainValue = 0;
    this.speedBoost = 0;
    this.crashTimer = 0;
    this.crashDirection = 1;
    this.crashStartSpeed = BASE_SPEED;
    this.spawnTimer = 1.15;
    this.coinTimer = 2.4;
    this.powerUpTimer = 12 + Math.random() * 4;
    this.shieldTime = 0;
    this.magnetTime = 0;
    this.powerUpBoostTime = 0;
    this.lastObstacleLane = 1;
    this.world.setSpeed(BASE_SPEED);
    this.world.player.reset();
    this.world.player.setShield?.(false);
  }

  private registerStyle(): void {
    this.styleChainValue = this.styleTimer > 0 ? this.styleChainValue + 1 : 1;
    this.styleTimer = STYLE_WINDOW;
    this.bestStyleChainValue = Math.max(this.bestStyleChainValue, this.styleChainValue);
    const multiplier = Math.min(MAX_STYLE_MULTIPLIER, this.styleChainValue);
    this.scoreValue += 25 * multiplier;
    this.speedBoost = Math.min(2.5, this.speedBoost + 0.12);
    this.particles.burst(this.world.player.group.position, 8 + multiplier * 2, 0.1);
  }

  private nextSpawnInterval(): number {
    const themePace = this.themeIndex === 1 ? -0.08 : this.themeIndex === 2 ? 0.08 : 0;
    return Math.max(0.72, 1.25 - this.elapsed * 0.012 + themePace) + Math.random() * 0.25;
  }

  private spawnOpeningPattern(): void {
    // Barrier left, train right, and a readable coin line on the player's track.
    this.spawnObstacle('barrier', 0, -6);
    this.spawnObstacle('train', 2, -10);
    this.spawnObstacle('overhead', 2, -34);
    this.spawnCoinLine(1, -5);
    this.spawnPowerUp('shield', 1, -24);
  }

  private spawnObstacle(kind?: ObstacleKind, lane?: number, z = -38): void {
    const obstacleKind = kind ?? this.randomObstacleKind();
    const obstacleLane = lane ?? Math.floor(Math.random() * TRACK_X.length);
    let group: Group;

    if (obstacleKind === 'train') {
      group = this.createTrain(obstacleLane, z);
    } else if (obstacleKind === 'overhead') {
      group = this.createOverhead(obstacleLane, z);
    } else if (obstacleKind === 'cone') {
      group = this.createCone(obstacleLane, z);
    } else {
      group = this.createBarrier(obstacleLane, z);
    }

    this.world.addObject(group);
    this.obstacles.push({ kind: obstacleKind, lane: obstacleLane, group });
    this.lastObstacleLane = obstacleLane;
  }

  private spawnCoinLine(lane?: number, z = -28): void {
    const coinLane = lane ?? this.pickDifferentLane();
    for (let index = 0; index < 7; index += 1) {
      const group = this.createCoin(coinLane, z - index * 1.4);
      this.world.addObject(group);
      this.coinObjects.push({ lane: coinLane, group });
    }
  }

  private spawnPowerUp(kind?: PowerUpKind, lane?: number, z = -32): void {
    const kinds: PowerUpKind[] = ['shield', 'magnet', 'boost'];
    const powerUpKind = kind ?? kinds[Math.floor(Math.random() * kinds.length)];
    const powerUpLane = lane ?? this.pickDifferentLane();
    const group = this.createPowerUp(powerUpKind, powerUpLane, z);
    this.world.addObject(group);
    this.powerUps.push({ kind: powerUpKind, lane: powerUpLane, group });
  }

  private createPowerUp(kind: PowerUpKind, lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);

    const orb = new Mesh(this.powerUpGeometry, this.powerUpMaterials[kind]);
    orb.position.y = 1;
    orb.castShadow = true;
    group.add(orb);

    const ring = new Mesh(this.powerUpRingGeometry, this.powerUpMaterials[kind]);
    ring.position.y = 1;
    group.add(ring);

    const glow = new Sprite(this.powerUpGlowMaterials[kind]);
    glow.position.set(0, 1, -0.06);
    glow.scale.set(1.5, 1.5, 1);
    group.add(glow);
    return group;
  }

  private updatePowerUps(step: number, travel: number): void {
    for (let index = this.powerUps.length - 1; index >= 0; index -= 1) {
      const powerUp = this.powerUps[index];
      powerUp.group.position.z += travel;
      powerUp.group.position.y = Math.sin(powerUp.group.position.z * 0.8 + this.elapsed * 3) * 0.1;
      powerUp.group.rotation.y += step * 1.8;
      if (powerUp.group.position.z > 16) {
        this.world.removeObject(powerUp.group);
        this.powerUps.splice(index, 1);
      }
    }
  }

  private applyPowerUp(kind: PowerUpKind): void {
    if (kind === 'shield') {
      this.shieldTime = 7;
      this.world.player.setShield?.(true);
    } else if (kind === 'magnet') {
      this.magnetTime = 7;
    } else {
      this.powerUpBoostTime = 3;
      this.speedBoost = Math.min(3, this.speedBoost + 1.4);
    }
  }

  private randomObstacleKind(): ObstacleKind {
    const roll = Math.random();
    const barrierChance = this.themeIndex === 1 ? 0.28 : this.themeIndex === 2 ? 0.36 : 0.32;
    const coneChance = this.themeIndex === 2 ? 0.2 : 0.12;
    const overheadChance = this.themeIndex === 1 ? 0.62 : this.themeIndex === 2 ? 0.68 : 0.66;
    if (roll < barrierChance) {
      return 'barrier';
    }
    if (roll < barrierChance + coneChance) {
      return 'cone';
    }
    if (roll < overheadChance) {
      return 'overhead';
    }
    return 'train';
  }

  private pickDifferentLane(): number {
    const lane = Math.floor(Math.random() * TRACK_X.length);
    return lane === this.lastObstacleLane ? (lane + 1) % TRACK_X.length : lane;
  }

  private createBarrier(lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);
    const shadow = new Mesh(this.objectShadowGeometry, this.objectShadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.08, 0);
    shadow.scale.set(1.9, 1.1, 1);
    group.add(shadow);
    this.addPart(group, this.barrierMaterial, [0, 0.48, 0], [1.65, 0.55, 0.28]);

    for (const x of [-0.55, 0, 0.55]) {
      this.addPart(group, this.warningMaterial, [x, 0.48, 0.15], [0.16, 0.57, 0.03]);
    }
    for (const side of [-1, 1]) {
      this.addPart(group, this.overheadMaterial, [side * 0.65, 0.35, 0], [0.12, 0.7, 0.12]);
    }
    return group;
  }

  private createTrain(lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);
    const shadow = new Mesh(this.objectShadowGeometry, this.objectShadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.08, 0);
    shadow.scale.set(2.1, 5, 1);
    group.add(shadow);
    const body = new Mesh(this.trainBodyGeometry, this.trainMaterial);
    body.position.set(0, 1.25, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    this.addPart(group, this.overheadMaterial, [0, 2.43, 0], [1.85, 0.16, 4.3]);
    this.addPart(group, this.overheadMaterial, [0, 1.35, 2.105], [1.48, 1.25, 0.035]);
    this.addPart(group, this.trainWindowMaterial, [-0.34, 1.62, 2.12], [0.52, 0.48, 0.03]);
    this.addPart(group, this.trainWindowMaterial, [0.34, 1.62, 2.12], [0.52, 0.48, 0.03]);
    this.addPart(group, this.trainWindowMaterial, [0, 0.95, 2.12], [1.25, 0.28, 0.03]);
    this.addPart(group, this.overheadMaterial, [0, 1.62, 2.15], [0.06, 0.58, 0.04]);
    this.addPart(group, this.warningMaterial, [0, 0.48, 2.14], [0.42, 0.16, 0.04]);
    this.addPart(group, this.trainRedMaterial, [0, 0.28, 2.14], [1.55, 0.1, 0.04]);
    this.addPart(group, this.trainWindowMaterial, [0, 2.12, 2.14], [0.65, 0.16, 0.04]);

    // Window frames, destination sign and warm headlights give the front a
    // readable silhouette instead of a flat box.
    this.addPart(group, this.overheadMaterial, [0, 1.91, 2.17], [1.28, 0.06, 0.04]);
    this.addPart(group, this.overheadMaterial, [0, 1.33, 2.17], [1.28, 0.06, 0.04]);
    for (const side of [-1, 1]) {
      this.addPart(group, this.overheadMaterial, [side * 0.64, 1.62, 2.17], [0.06, 0.62, 0.04]);
      this.addPart(group, this.trainWindowMaterial, [side * 0.55, 0.5, 2.18], [0.18, 0.18, 0.04]);
      const headlight = new Sprite(this.headlightGlowMaterial);
      headlight.position.set(side * 0.55, 0.5, 2.22);
      headlight.scale.set(0.72, 0.72, 1);
      group.add(headlight);
    }
    this.addPart(group, this.overheadMaterial, [0, 2.12, 2.17], [0.78, 0.24, 0.04]);
    this.addPart(group, this.trainWindowMaterial, [0, 2.12, 2.2], [0.62, 0.12, 0.025]);
    this.addPart(group, this.overheadMaterial, [0, 0.12, 2.18], [1.65, 0.12, 0.12]);
    for (const side of [-1, 1]) {
      this.addPart(group, this.warningMaterial, [side * 0.62, 0.72, 2.14], [0.2, 0.2, 0.05]);
      for (const wheelZ of [-1.25, 1.25]) {
        const wheel = new Mesh(this.trainWheelGeometry, this.overheadMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * 0.88, 0.28, wheelZ);
        wheel.castShadow = true;
        group.add(wheel);

        const hub = new Mesh(this.trainHubGeometry, this.warningMaterial);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 0.97, 0.28, wheelZ);
        group.add(hub);
      }
    }
    for (const ventZ of [-1.2, 1.2]) {
      this.addPart(group, this.overheadMaterial, [0, 2.55, ventZ], [0.8, 0.12, 0.5]);
    }

    const trackFacingSide = lane === 2 ? -1 : 1;
    this.addPart(
      group,
      this.trainRedMaterial,
      [trackFacingSide * 0.91, 0.72, 0],
      [0.035, 0.12, 3.5],
    );
    for (const windowZ of [-1.25, 0, 1.25]) {
      this.addPart(
        group,
        this.trainWindowMaterial,
        [trackFacingSide * 0.89, 1.55, windowZ],
        [0.03, 0.36, 0.72],
      );
    }
    for (const side of [-1, 1]) {
      this.addPart(group, this.warningMaterial, [side * 0.55, 0.55, 2.14], [0.18, 0.18, 0.04]);
      this.addPart(group, this.trainRedMaterial, [side * 0.65, 1.95, 2.14], [0.12, 0.12, 0.04]);
    }
    return group;
  }

  private createCone(lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);
    const shadow = new Mesh(this.objectShadowGeometry, this.objectShadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.08, 0);
    shadow.scale.set(1.65, 1.1, 1);
    group.add(shadow);

    for (const [x, coneZ] of [
      [-0.42, 0.18],
      [0.42, 0.18],
      [0, -0.35],
    ] as const) {
      const base = new Mesh(this.boxGeometry, this.overheadMaterial);
      base.position.set(x, 0.1, coneZ);
      base.scale.set(0.72, 0.1, 0.72);
      group.add(base);

      const cone = new Mesh(this.coneGeometry, this.coneMaterial);
      cone.position.set(x, 0.53, coneZ);
      cone.castShadow = true;
      group.add(cone);

      const stripe = new Mesh(this.boxGeometry, this.warningMaterial);
      stripe.position.set(x, 0.5, coneZ + 0.34);
      stripe.scale.set(0.38, 0.1, 0.035);
      group.add(stripe);
    }
    return group;
  }

  private createOverhead(lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);
    const shadow = new Mesh(this.objectShadowGeometry, this.objectShadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.08, 0);
    shadow.scale.set(1.9, 1.1, 1);
    group.add(shadow);

    for (const side of [-1, 1]) {
      this.addPart(group, this.overheadMaterial, [side * 0.76, 1.25, 0], [0.1, 2.5, 0.12]);
    }
    this.addPart(group, this.overheadMaterial, [0, 1.55, 0], [1.7, 0.22, 0.25]);
    this.addPart(group, this.warningMaterial, [0, 1.55, 0.14], [1.4, 0.08, 0.03]);
    return group;
  }

  private createCoin(lane: number, z: number): Group {
    const group = new Group();
    group.position.set(TRACK_X[lane], 0, z);

    const coin = new Mesh(this.coinGeometry, this.coinMaterial);
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 0.85, -0.02);
    coin.castShadow = true;
    group.add(coin);

    const rim = new Mesh(this.coinRimGeometry, this.coinMaterial);
    rim.position.set(0, 0.85, 0.035);
    rim.castShadow = true;
    group.add(rim);

    const core = new Mesh(this.boxGeometry, this.coinCoreMaterial);
    core.position.set(0, 0.85, 0.075);
    core.scale.set(0.12, 0.12, 0.025);
    core.rotation.z = Math.PI / 4;
    group.add(core);

    const glow = new Sprite(this.coinGlowMaterial);
    glow.position.set(0, 0.85, -0.08);
    glow.scale.set(1.25, 1.25, 1);
    glow.renderOrder = 1;
    group.add(glow);
    return group;
  }

  private addPart(
    group: Group,
    material: MeshStandardMaterial | MeshBasicMaterial,
    position: [number, number, number],
    scale: [number, number, number],
  ): void {
    const part = new Mesh(this.boxGeometry, material);
    part.position.set(...position);
    part.scale.set(...scale);
    part.castShadow = true;
    group.add(part);
  }

  private checkCollisions(): boolean {
    const player = this.world.player;

    for (let obstacleIndex = this.obstacles.length - 1; obstacleIndex >= 0; obstacleIndex -= 1) {
      const obstacle = this.obstacles[obstacleIndex];
      const zThreshold = obstacle.kind === 'train' ? 2.35 : 1;
      if (Math.abs(obstacle.group.position.z - PLAYER_Z) > zThreshold) {
        continue;
      }
      if (Math.abs(player.group.position.x - TRACK_X[obstacle.lane]) > 0.78) {
        continue;
      }

      const cleared =
        obstacle.kind === 'overhead'
          ? player.isRolling
          : obstacle.kind === 'train'
            ? false
            : player.jumpClearance > (obstacle.kind === 'cone' ? 0.24 : 0.42);

      if (!cleared && this.shieldTime > 0) {
        this.shieldTime = 0;
        this.world.player.setShield?.(false);
        this.world.removeObject(obstacle.group);
        this.obstacles.splice(obstacleIndex, 1);
        this.particles.burst(player.group.position, 16, 0.2);
        continue;
      }
      if (!cleared) {
        this.particles.burst(player.group.position, 20, -0.5, true);
        this.crashTimer = 0;
        this.crashDirection = obstacle.group.position.x <= player.group.position.x ? 1 : -1;
        this.crashStartSpeed = this.currentSpeed;
        this.currentState = 'gameover';
        return true;
      }
    }

    for (let index = this.coinObjects.length - 1; index >= 0; index -= 1) {
      const coin = this.coinObjects[index];
      const magnetActive = this.magnetTime > 0;
      if (
        Math.abs(coin.group.position.z - PLAYER_Z) < (magnetActive ? 2.2 : 1) &&
        Math.abs(coin.group.position.x - player.group.position.x) < (magnetActive ? 1.8 : 0.7)
      ) {
        this.particles.burst(coin.group.position, 14, 0.85);
        this.world.removeObject(coin.group);
        this.coinObjects.splice(index, 1);
        this.coinCount += 1;
        this.comboCount += 1;
        this.comboTimer = COMBO_WINDOW;
        this.scoreValue += 10 * this.comboMultiplier;
        if (this.comboCount % 5 === 0) {
          this.speedBoost = Math.min(2.5, this.speedBoost + 0.65);
        }
      }
    }

    for (let index = this.powerUps.length - 1; index >= 0; index -= 1) {
      const powerUp = this.powerUps[index];
      if (
        Math.abs(powerUp.group.position.z - PLAYER_Z) < 1.1 &&
        Math.abs(powerUp.group.position.x - player.group.position.x) < 0.85
      ) {
        this.applyPowerUp(powerUp.kind);
        this.particles.burst(powerUp.group.position, 18, 0.85);
        this.world.removeObject(powerUp.group);
        this.powerUps.splice(index, 1);
        this.scoreValue += 25;
      }
    }
    return false;
  }

  private removePassedObjects(): void {
    for (let index = this.obstacles.length - 1; index >= 0; index -= 1) {
      const obstacle = this.obstacles[index];
      if (obstacle.group.position.z > 16) {
        this.world.removeObject(obstacle.group);
        this.obstacles.splice(index, 1);
      }
    }

    for (let index = this.coinObjects.length - 1; index >= 0; index -= 1) {
      const coin = this.coinObjects[index];
      if (coin.group.position.z > 16) {
        this.world.removeObject(coin.group);
        this.coinObjects.splice(index, 1);
      }
    }
  }

  private clearObjects(): void {
    for (const obstacle of this.obstacles) {
      this.world.removeObject(obstacle.group);
    }
    for (const coin of this.coinObjects) {
      this.world.removeObject(coin.group);
    }
    for (const powerUp of this.powerUps) {
      this.world.removeObject(powerUp.group);
    }
    this.obstacles = [];
    this.coinObjects = [];
    this.powerUps = [];
  }
}
