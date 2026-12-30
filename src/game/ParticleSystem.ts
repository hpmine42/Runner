import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import type { RunnerWorld } from '../world/RunnerWorld';
import { createRadialTexture } from '../world/textures';

const MAX_PARTICLES = 180;

type Particle = {
  position: Vector3;
  velocity: Vector3;
  color: Color;
  life: number;
  maxLife: number;
};

/** A fixed-size particle pool for coin pickups and other short-lived effects. */
export class ParticleSystem {
  readonly points: Points;
  private readonly world: RunnerWorld;
  private readonly geometry = new BufferGeometry();
  private readonly particleTexture = createRadialTexture(32);
  private readonly material = new PointsMaterial({
    size: 0.22,
    map: this.particleTexture,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly positions = new Float32Array(MAX_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_PARTICLES * 3);
  private readonly particles: Particle[] = [];
  private readonly gold = new Color('#ffd27a');
  private readonly cyan = new Color('#83e6ed');
  private readonly impactRed = new Color('#ff6f61');
  private readonly impactOrange = new Color('#ff9f68');
  private cursor = 0;

  constructor(world: RunnerWorld) {
    this.world = world;

    for (let index = 0; index < MAX_PARTICLES; index += 1) {
      this.particles.push({
        position: new Vector3(0, -100, 0),
        velocity: new Vector3(),
        color: new Color('#000000'),
        life: 0,
        maxLife: 1,
      });
      this.positions[index * 3 + 1] = -100;
    }

    this.geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    this.points = new Points(this.geometry, this.material);
    this.points.name = 'pickup-particles';
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.world.addObject(this.points);
  }

  burst(position: Vector3, count = 14, yOffset = 0, impact = false): void {
    const force = impact ? 1.35 : 1;
    for (let index = 0; index < count; index += 1) {
      const particle = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      particle.position.set(
        position.x + (Math.random() - 0.5) * 0.35,
        position.y + yOffset + Math.random() * 0.25,
        position.z + (Math.random() - 0.5) * 0.35,
      );
      particle.velocity.set(
        (Math.random() - 0.5) * 2.4 * force,
        (1.2 + Math.random() * 2.2) * force,
        (Math.random() - 0.5) * 2.4 * force,
      );
      particle.color.copy(
        impact
          ? index % 2 === 0
            ? this.impactRed
            : this.impactOrange
          : index % 4 === 0
            ? this.cyan
            : this.gold,
      );
      particle.maxLife = 0.45 + Math.random() * 0.35;
      particle.life = particle.maxLife;
    }
  }

  update(delta: number): void {
    const step = Math.min(Math.max(delta, 0), 0.05);

    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      const offset = index * 3;

      if (particle.life <= 0) {
        this.colors[offset] = 0;
        this.colors[offset + 1] = 0;
        this.colors[offset + 2] = 0;
        continue;
      }

      particle.life -= step;
      if (particle.life <= 0) {
        particle.position.y = -100;
        this.positions[offset + 1] = -100;
        this.colors[offset] = 0;
        this.colors[offset + 1] = 0;
        this.colors[offset + 2] = 0;
        continue;
      }

      particle.velocity.y -= 4.5 * step;
      particle.position.addScaledVector(particle.velocity, step);
      const alpha = particle.life / particle.maxLife;
      this.positions[offset] = particle.position.x;
      this.positions[offset + 1] = particle.position.y;
      this.positions[offset + 2] = particle.position.z;
      this.colors[offset] = particle.color.r * alpha;
      this.colors[offset + 1] = particle.color.g * alpha;
      this.colors[offset + 2] = particle.color.b * alpha;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.world.removeObject(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.particleTexture.dispose();
  }
}
