import {
  AdditiveBlending,
  Box3,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PlayerAction } from './types';
import { getSkin, type SkinId } from './skins';
import { createRadialTexture } from '../world/textures';

const TRACK_X = [-2.6, 0, 2.6] as const;
const BASE_Y = 1.15;
const ROLL_DURATION = 0.48;
const GRAVITY = 18;
const JUMP_VELOCITY = 6.8;
const DEFAULT_SKIN = getSkin('sunset');

/** The runner with a small procedural animation rig and crash animation. */
export class Player {
  readonly group = new Group();
  private readonly model = new Group();
  private readonly leftLeg = new Group();
  private readonly rightLeg = new Group();
  private readonly leftKnee = new Group();
  private readonly rightKnee = new Group();
  private readonly leftArm = new Group();
  private readonly rightArm = new Group();
  private readonly leftElbow = new Group();
  private readonly rightElbow = new Group();
  private readonly head = new Group();
  private readonly backpack = new Group();
  private readonly partGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  private readonly headGeometry = new SphereGeometry(0.23, 20, 16);
  private readonly shirtMaterial = new MeshStandardMaterial({
    color: DEFAULT_SKIN.shirt,
    roughness: 0.52,
    metalness: 0.08,
    flatShading: false,
  });
  private readonly pantsMaterial = new MeshStandardMaterial({
    color: DEFAULT_SKIN.pants,
    roughness: 0.72,
    flatShading: false,
  });
  private readonly backpackMaterial = new MeshStandardMaterial({
    color: DEFAULT_SKIN.backpack,
    roughness: 0.62,
    flatShading: false,
  });
  private readonly accentMaterial = new MeshStandardMaterial({
    color: DEFAULT_SKIN.accent,
    emissive: DEFAULT_SKIN.accentEmissive,
    emissiveIntensity: 0.65,
    roughness: 0.5,
    flatShading: false,
  });
  private readonly shadowTexture = createRadialTexture(32);
  private readonly shadowMaterial = new MeshBasicMaterial({
    color: '#02080d',
    map: this.shadowTexture,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  private readonly shadow: Mesh;
  private readonly shieldGeometry = new TorusGeometry(0.65, 0.035, 8, 32);
  private readonly shieldMaterial = new MeshBasicMaterial({
    color: '#83e6ed',
    transparent: true,
    opacity: 0.3,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly shield: Mesh;
  private currentSkin: SkinId = 'sunset';
  private laneIndex = 1;
  private currentX = 0;
  private laneVelocity = 0;
  private laneLean = 0;
  private jumpHeight = 0;
  private verticalVelocity = 0;
  private jumping = false;
  private rollRemaining = 0;
  private runTime = 0;
  private gaitPhase = 0;
  private tuck = 0;
  private wasRolling = false;
  private airRoll = false;
  private rollExitOffset = 0;
  private readonly rollBounds = new Box3();

  constructor() {
    this.group.name = 'player';
    this.group.position.set(0, BASE_Y, 3);

    this.shadow = new Mesh(new PlaneGeometry(1.25, 1.25), this.shadowMaterial);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.17 - BASE_Y;
    this.group.add(this.shadow);

    this.shield = new Mesh(this.shieldGeometry, this.shieldMaterial);
    this.shield.rotation.x = Math.PI / 2;
    this.shield.position.y = -0.1;
    this.shield.visible = false;
    this.group.add(this.shield);

    this.group.add(this.model);
    this.createModel();
  }

  get lane(): number {
    return this.laneIndex;
  }

  get isJumping(): boolean {
    return this.jumping;
  }

  get isRolling(): boolean {
    return this.rollRemaining > 0;
  }

  get isAirRolling(): boolean {
    return this.airRoll && this.isRolling;
  }

  get isAirRollActive(): boolean {
    return this.airRoll;
  }

  get jumpClearance(): number {
    return this.jumpHeight;
  }

  get isAirborne(): boolean {
    return this.jumping || this.jumpHeight > 0;
  }

  get canJump(): boolean {
    const cancelingRoll =
      this.isRolling || (this.airRoll && (this.isAirborne || this.verticalVelocity !== 0));
    return cancelingRoll || (!this.isAirborne && this.verticalVelocity === 0);
  }

  get skin(): SkinId {
    return this.currentSkin;
  }

  setSkin(id: SkinId): void {
    const skin = getSkin(id);
    this.currentSkin = skin.id;
    this.shirtMaterial.color.set(skin.shirt);
    this.pantsMaterial.color.set(skin.pants);
    this.backpackMaterial.color.set(skin.backpack);
    this.accentMaterial.color.set(skin.accent);
    this.accentMaterial.emissive.set(skin.accentEmissive);
  }

  setShield(active: boolean): void {
    this.shield.visible = active;
  }

  handleAction(action: PlayerAction): void {
    switch (action) {
      case 'left':
        this.move(-1);
        break;
      case 'right':
        this.move(1);
        break;
      case 'jump':
        this.jump();
        break;
      case 'roll':
        this.roll();
        break;
    }
  }

  update(delta: number, speed = 6): void {
    const step = Math.min(Math.max(delta, 0), 0.05);
    const speedRatio = this.clamp((speed - 6) / 12, 0, 1);
    this.runTime += step;
    this.gaitPhase += step * (9 + speed * 0.55);
    if (this.shield.visible) {
      this.shield.rotation.z += step * 2;
      this.shield.scale.setScalar(1 + Math.sin(this.runTime * 6) * 0.06);
    }

    const targetX = TRACK_X[this.laneIndex];
    const previousX = this.currentX;
    const laneBlend = 1 - Math.exp(-18 * step);
    this.currentX += (targetX - this.currentX) * laneBlend;
    this.laneVelocity = step > 0 ? (this.currentX - previousX) / step : 0;
    if (Math.abs(targetX - this.currentX) < 0.001 && Math.abs(this.laneVelocity) < 0.01) {
      this.currentX = targetX;
      this.laneVelocity = 0;
    }
    this.group.position.x = this.currentX;
    this.group.position.z = 3;

    const targetLean = this.clamp(
      (targetX - this.currentX) * -0.16 - this.laneVelocity * 0.025,
      -0.22,
      0.22,
    );
    this.laneLean = this.damp(this.laneLean, targetLean, 1 - Math.exp(-10 * step));

    const inAir = this.jumping || this.jumpHeight > 0 || this.verticalVelocity !== 0;
    if (inAir) {
      this.verticalVelocity -= GRAVITY * step;
      this.jumpHeight += this.verticalVelocity * step;

      if (this.jumpHeight <= 0 && this.verticalVelocity < 0) {
        this.jumpHeight = 0;
        this.verticalVelocity = 0;
        this.jumping = false;
        this.airRoll = false;
      }
    }

    const rolling = this.rollRemaining > 0;
    // Keep the dive state until landing or a new jump, even after the roll
    // animation ends, so a quick second jump is still possible.
    if (rolling) {
      this.rollRemaining = Math.max(0, this.rollRemaining - step);
    }
    const rollProgress = rolling ? 1 - this.rollRemaining / ROLL_DURATION : 0;
    const rollEase = rollProgress * rollProgress * (3 - 2 * rollProgress);
    const rollArc = rolling ? Math.sin(rollProgress * Math.PI) : 0;
    this.tuck = this.damp(
      this.tuck,
      this.jumping || this.jumpHeight > 0 || rolling ? 1 : 0,
      1 - Math.exp(-14 * step),
    );

    const blend = 1 - Math.exp(-14 * step);
    const runAmount = 1 - this.tuck;
    const rollPose = rolling ? Math.sin(rollProgress * Math.PI) : 0;
    const leftSwing = Math.sin(this.gaitPhase);
    const rightSwing = Math.sin(this.gaitPhase + Math.PI);

    this.leftLeg.rotation.x = this.damp(
      this.leftLeg.rotation.x,
      leftSwing * 0.72 * runAmount - this.tuck * (0.65 + rollPose * 0.35),
      blend,
    );
    this.rightLeg.rotation.x = this.damp(
      this.rightLeg.rotation.x,
      rightSwing * 0.72 * runAmount - this.tuck * (0.65 + rollPose * 0.35),
      blend,
    );
    this.leftKnee.rotation.x = this.damp(
      this.leftKnee.rotation.x,
      -Math.max(0, Math.sin(this.gaitPhase + Math.PI / 2)) * 0.5 * runAmount -
      this.tuck * (0.9 + rollPose * 0.45),
      blend,
    );
    this.rightKnee.rotation.x = this.damp(
      this.rightKnee.rotation.x,
      -Math.max(0, Math.sin(this.gaitPhase + Math.PI * 1.5)) * 0.5 * runAmount -
      this.tuck * (0.9 + rollPose * 0.45),
      blend,
    );

    this.leftArm.rotation.x = this.damp(
      this.leftArm.rotation.x,
      -leftSwing * 0.55 * runAmount + this.tuck * (0.35 - rollPose),
      blend,
    );
    this.rightArm.rotation.x = this.damp(
      this.rightArm.rotation.x,
      -rightSwing * 0.55 * runAmount + this.tuck * (0.35 - rollPose),
      blend,
    );
    this.leftElbow.rotation.x = this.damp(
      this.leftElbow.rotation.x,
      -0.22 - Math.max(0, leftSwing) * 0.35 * runAmount - this.tuck * (0.45 + rollPose * 0.55),
      blend,
    );
    this.rightElbow.rotation.x = this.damp(
      this.rightElbow.rotation.x,
      -0.22 - Math.max(0, rightSwing) * 0.35 * runAmount - this.tuck * (0.45 + rollPose * 0.55),
      blend,
    );
    this.leftArm.rotation.z = this.damp(this.leftArm.rotation.z, -this.tuck * 0.28, blend);
    this.rightArm.rotation.z = this.damp(this.rightArm.rotation.z, this.tuck * 0.28, blend);
    this.leftLeg.rotation.z = this.damp(this.leftLeg.rotation.z, this.laneLean * 0.15, blend);
    this.rightLeg.rotation.z = this.damp(this.rightLeg.rotation.z, this.laneLean * 0.15, blend);

    if (rolling) {
      this.model.rotation.x = rollEase * Math.PI * 2;
    } else if (this.wasRolling) {
      this.model.rotation.x = 0;
    } else {
      this.model.rotation.x = this.damp(
        this.model.rotation.x,
        this.isAirborne ? -0.12 : speedRatio * 0.1,
        blend,
      );
    }
    this.wasRolling = rolling;
    this.model.rotation.y = this.damp(
      this.model.rotation.y,
      this.clamp(-this.laneVelocity * 0.015, -0.08, 0.08),
      blend,
    );
    this.model.rotation.z = this.laneLean;

    const bounce = Math.abs(Math.sin(this.gaitPhase)) * 0.055 * runAmount;
    const rollForward = rolling ? rollArc * (this.airRoll ? 0.32 : 0.14) : 0;
    const rollCenter = this.airRoll ? 0.28 : 0.18;
    const rollAngle = rolling ? this.model.rotation.x : 0;
    const pivotY = rolling ? rollCenter * (1 - Math.cos(rollAngle)) : 0;
    const pivotZ = rolling ? -rollCenter * Math.sin(rollAngle) : 0;
    const poseBlend = rolling ? 1 - Math.exp(-20 * step) : blend;
    this.model.position.y = this.damp(
      this.model.position.y,
      bounce + rollArc * (this.airRoll ? 0.03 : 0.12) + pivotY,
      poseBlend,
    );
    this.model.position.z = this.damp(this.model.position.z, -rollForward + pivotZ, poseBlend);

    const squash = rolling ? rollArc : 0;
    this.model.scale.x = this.damp(this.model.scale.x, 1 + squash * 0.06, poseBlend);
    this.model.scale.y = this.damp(this.model.scale.y, 1 - squash * 0.1, poseBlend);
    this.model.scale.z = this.damp(this.model.scale.z, 1 + squash * 0.06, poseBlend);
    this.head.rotation.z = this.damp(
      this.head.rotation.z,
      -this.laneLean * 0.35 + Math.sin(this.gaitPhase * 2) * 0.025 * runAmount,
      blend,
    );
    this.head.rotation.x = this.damp(this.head.rotation.x, this.isAirborne ? -0.08 : 0, blend);
    this.backpack.rotation.x = this.damp(
      this.backpack.rotation.x,
      -this.tuck * 0.18 + Math.sin(this.gaitPhase * 2) * 0.035 * runAmount,
      blend,
    );

    const baseY = BASE_Y + this.jumpHeight + rollArc * (this.airRoll ? 0.04 : 0.22);
    this.group.position.y = baseY;
    if (rolling && !this.airRoll && this.jumpHeight <= 0) {
      // A tumbling mesh changes its lowest point every frame. Keep the short
      // ground roll planted instead of letting the runner float or clip.
      this.group.updateMatrixWorld(true);
      this.rollBounds.setFromObject(this.model);
      const correction = 0.17 - this.rollBounds.min.y;
      this.group.position.y += correction;
      this.rollExitOffset = correction;
    } else {
      this.rollExitOffset = this.damp(
        this.rollExitOffset,
        0,
        1 - Math.exp(-12 * step),
      );
      this.group.position.y = baseY + this.rollExitOffset;
    }
    this.shadow.position.y = 0.17 - this.group.position.y;
    const shadowScale = Math.max(0.55, 1 - this.jumpHeight * 0.22) * (1 - rollArc * 0.15);
    this.shadow.scale.setScalar(shadowScale);
    this.shadowMaterial.opacity = 0.34 * shadowScale;
  }

  /** Smoothly knock the runner into a fall while the game-over UI waits. */
  updateCrash(delta: number, progress: number, direction: number): void {
    const step = Math.min(Math.max(delta, 0), 0.05);
    const t = this.clamp(progress, 0, 1);
    const dir = direction === 0 ? 1 : direction > 0 ? 1 : -1;
    const blend = step > 0 ? 1 - Math.exp(-12 * step) : 0;
    const flail = Math.sin(t * Math.PI);

    this.group.position.x = this.damp(
      this.group.position.x,
      this.currentX + dir * t * 0.45,
      blend,
    );
    this.group.position.y = this.damp(
      this.group.position.y,
      BASE_Y + Math.sin(t * Math.PI) * 0.32 - t * 0.22,
      blend,
    );
    this.group.position.z = this.damp(this.group.position.z, 3 + t * 0.55, blend);
    this.model.rotation.x = this.damp(this.model.rotation.x, -t * 1.35, blend);
    this.model.rotation.y = this.damp(this.model.rotation.y, 0, blend);
    this.model.rotation.z = this.damp(this.model.rotation.z, dir * t * 0.5, blend);
    this.model.position.y = this.damp(this.model.position.y, -t * 0.12, blend);
    this.model.position.z = this.damp(this.model.position.z, 0, blend);
    this.model.scale.x = this.damp(this.model.scale.x, 1, blend);
    this.model.scale.y = this.damp(this.model.scale.y, 1, blend);
    this.model.scale.z = this.damp(this.model.scale.z, 1, blend);

    this.leftLeg.rotation.x = this.damp(this.leftLeg.rotation.x, -0.65 + flail * 0.35, blend);
    this.rightLeg.rotation.x = this.damp(this.rightLeg.rotation.x, -0.65 - flail * 0.25, blend);
    this.leftKnee.rotation.x = this.damp(this.leftKnee.rotation.x, -1, blend);
    this.rightKnee.rotation.x = this.damp(this.rightKnee.rotation.x, -0.85, blend);
    this.leftArm.rotation.x = this.damp(this.leftArm.rotation.x, -0.8 + flail * 0.4, blend);
    this.rightArm.rotation.x = this.damp(this.rightArm.rotation.x, -0.8 - flail * 0.3, blend);
    this.leftArm.rotation.z = this.damp(this.leftArm.rotation.z, -0.55 * t, blend);
    this.rightArm.rotation.z = this.damp(this.rightArm.rotation.z, 0.55 * t, blend);
    this.leftElbow.rotation.x = this.damp(this.leftElbow.rotation.x, -0.65, blend);
    this.rightElbow.rotation.x = this.damp(this.rightElbow.rotation.x, -0.65, blend);
    this.head.rotation.z = this.damp(this.head.rotation.z, dir * t * 0.25, blend);
    this.backpack.rotation.x = this.damp(this.backpack.rotation.x, -0.35 * t, blend);
    this.tuck = this.damp(this.tuck, 1, blend);
    this.wasRolling = false;
    this.airRoll = false;
    this.rollExitOffset = 0;
    this.shield.visible = false;

    this.shadow.position.y = 0.17 - this.group.position.y;
    this.shadow.scale.setScalar(1 - t * 0.35);
    this.shadowMaterial.opacity = 0.34 * (1 - t * 0.55);
  }

  dispose(): void {
    this.partGeometry.dispose();
    this.headGeometry.dispose();
    this.shadow.geometry.dispose();
    this.shadowMaterial.dispose();
    this.shadowTexture.dispose();
    this.shieldGeometry.dispose();
    this.shieldMaterial.dispose();
    this.shirtMaterial.dispose();
    this.pantsMaterial.dispose();
    this.backpackMaterial.dispose();
    this.accentMaterial.dispose();
  }

  reset(): void {
    this.laneIndex = 1;
    this.currentX = 0;
    this.laneVelocity = 0;
    this.laneLean = 0;
    this.jumpHeight = 0;
    this.verticalVelocity = 0;
    this.jumping = false;
    this.rollRemaining = 0;
    this.runTime = 0;
    this.gaitPhase = 0;
    this.tuck = 0;
    this.wasRolling = false;
    this.airRoll = false;
    this.rollExitOffset = 0;
    this.group.position.set(0, BASE_Y, 3);
    this.model.position.y = 0;
    this.model.position.z = 0;
    this.model.rotation.set(0, 0, 0);
    this.model.scale.setScalar(1);
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0, 0, 0);
    this.rightKnee.rotation.set(0, 0, 0);
    this.leftArm.rotation.set(0, 0, 0);
    this.rightArm.rotation.set(0, 0, 0);
    this.leftElbow.rotation.set(0, 0, 0);
    this.rightElbow.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.backpack.rotation.set(0, 0, 0);
    this.shadow.position.y = 0.17 - BASE_Y;
    this.shadow.scale.setScalar(1);
    this.shadowMaterial.opacity = 0.34;
    this.shield.visible = false;
    this.shield.scale.setScalar(1);
  }

  private move(direction: -1 | 1): void {
    this.laneIndex = Math.max(0, Math.min(TRACK_X.length - 1, this.laneIndex + direction));
  }

  private jump(): void {
    if (!this.canJump) {
      return;
    }

    const height = this.jumpHeight;
    this.rollRemaining = 0;
    this.airRoll = false;
    this.rollExitOffset = 0;
    this.jumping = true;
    this.verticalVelocity =
      height > 0 ? Math.max(this.verticalVelocity, JUMP_VELOCITY * 0.86) : JUMP_VELOCITY;
  }

  private roll(): void {
    if (this.isRolling) {
      return;
    }
    const airborne = this.isAirborne || this.verticalVelocity !== 0;
    this.airRoll = airborne;
    if (airborne) {
      // Cancel the upward jump and make a quick, controllable dive-roll.
      this.jumping = false;
      this.verticalVelocity = Math.min(this.verticalVelocity, -4.5);
    }
    this.rollRemaining = ROLL_DURATION;
  }

  private createModel(): void {
    const shirt = this.shirtMaterial;
    const skin = new MeshStandardMaterial({ color: '#d99a73', roughness: 0.72, flatShading: false });
    const pants = this.pantsMaterial;
    const dark = new MeshStandardMaterial({ color: '#202b38', roughness: 0.65, flatShading: false });
    const hair = new MeshStandardMaterial({ color: '#5a3b32', roughness: 0.82, flatShading: false });
    const hairHighlight = new MeshStandardMaterial({
      color: '#76503d',
      roughness: 0.76,
      flatShading: false,
    });
    const shoe = new MeshStandardMaterial({
      color: '#1d2b38',
      roughness: 0.48,
      metalness: 0.12,
      flatShading: false,
    });
    const backpackMaterial = this.backpackMaterial;
    const sole = new MeshStandardMaterial({ color: '#d9e4e5', roughness: 0.55, flatShading: false });
    const accent = this.accentMaterial;

    this.addPart(this.model, shirt, [0, 0.25, 0], [0.62, 0.72, 0.36]);
    this.addPart(this.model, dark, [0, -0.08, 0], [0.64, 0.08, 0.38]);
    this.addPart(this.model, pants, [0, -0.2, 0], [0.5, 0.24, 0.32]);
    this.addPart(this.model, dark, [0, 0.58, 0.17], [0.3, 0.08, 0.08]);
    this.addPart(this.model, accent, [0, -0.08, 0.2], [0.1, 0.06, 0.025]);

    this.head.position.set(0, 0.92, 0);
    const headMesh = new Mesh(this.headGeometry, skin);
    headMesh.scale.set(1, 1.08, 0.96);
    headMesh.castShadow = true;
    this.head.add(headMesh);
    this.addPart(this.head, hair, [0, 0.26, 0], [0.46, 0.18, 0.46]);
    this.addPart(this.head, hair, [0, 0.1, 0.19], [0.42, 0.28, 0.08]);
    this.addPart(this.head, hairHighlight, [-0.19, 0.12, 0.04], [0.08, 0.3, 0.3]);
    this.addPart(this.head, hairHighlight, [0.19, 0.12, 0.04], [0.08, 0.3, 0.3]);
    this.addPart(this.head, hairHighlight, [0, 0.31, 0.2], [0.25, 0.06, 0.06]);
    this.model.add(this.head);

    this.backpack.position.set(0, 0.3, 0.29);
    this.addPart(this.backpack, backpackMaterial, [0, 0, 0], [0.5, 0.56, 0.2]);
    this.addPart(this.backpack, dark, [0, 0.32, 0], [0.34, 0.1, 0.16]);
    this.addPart(this.backpack, accent, [0, 0, 0.115], [0.07, 0.38, 0.035]);
    this.addPart(this.backpack, dark, [0, -0.13, 0.13], [0.36, 0.2, 0.035]);
    this.addPart(this.backpack, accent, [0, -0.03, 0.15], [0.26, 0.025, 0.02]);
    this.model.add(this.backpack);
    this.addPart(this.model, dark, [-0.23, 0.43, 0.19], [0.07, 0.52, 0.06]);
    this.addPart(this.model, dark, [0.23, 0.43, 0.19], [0.07, 0.52, 0.06]);

    this.leftLeg.position.set(-0.16, -0.25, 0);
    this.rightLeg.position.set(0.16, -0.25, 0);
    this.addPart(this.leftLeg, pants, [0, -0.21, 0], [0.2, 0.42, 0.22]);
    this.addPart(this.rightLeg, pants, [0, -0.21, 0], [0.2, 0.42, 0.22]);
    this.leftKnee.position.set(0, -0.42, 0);
    this.rightKnee.position.set(0, -0.42, 0);
    this.leftLeg.add(this.leftKnee);
    this.rightLeg.add(this.rightKnee);
    for (const knee of [this.leftKnee, this.rightKnee]) {
      this.addPart(knee, pants, [0, -0.14, 0], [0.18, 0.28, 0.2]);
      this.addPart(knee, shoe, [0, -0.28, -0.06], [0.24, 0.12, 0.36]);
      this.addPart(knee, accent, [0, -0.25, -0.245], [0.25, 0.055, 0.055]);
      this.addPart(knee, dark, [0, -0.31, 0.13], [0.25, 0.08, 0.1]);
      this.addPart(knee, sole, [0, -0.34, -0.08], [0.25, 0.06, 0.42]);
    }
    this.model.add(this.leftLeg, this.rightLeg);

    this.leftArm.position.set(-0.41, 0.48, 0);
    this.rightArm.position.set(0.41, 0.48, 0);
    this.addPart(this.leftArm, shirt, [0, -0.16, 0], [0.18, 0.32, 0.2]);
    this.addPart(this.rightArm, shirt, [0, -0.16, 0], [0.18, 0.32, 0.2]);
    this.leftElbow.position.set(0, -0.32, 0);
    this.rightElbow.position.set(0, -0.32, 0);
    this.leftArm.add(this.leftElbow);
    this.rightArm.add(this.rightElbow);
    for (const elbow of [this.leftElbow, this.rightElbow]) {
      this.addPart(elbow, dark, [0, 0, 0], [0.19, 0.06, 0.21]);
      this.addPart(elbow, skin, [0, -0.12, 0], [0.17, 0.24, 0.18]);
      this.addPart(elbow, skin, [0, -0.28, 0], [0.2, 0.14, 0.22]);
    }
    this.model.add(this.leftArm, this.rightArm);
  }

  private addPart(
    parent: Group,
    material: MeshStandardMaterial,
    position: [number, number, number],
    scale: [number, number, number],
  ): void {
    const part = new Mesh(this.partGeometry, material);
    part.position.set(...position);
    part.scale.set(...scale);
    part.castShadow = true;
    parent.add(part);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  private damp(current: number, target: number, blend: number): number {
    return current + (target - current) * blend;
  }
}
