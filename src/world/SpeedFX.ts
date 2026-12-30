import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Scene,
} from 'three';

const STREAK_COUNT = 42;

type Streak = {
  x: number;
  y: number;
  z: number;
  length: number;
};

/** Colorful, pooled speed streaks that become visible as the run accelerates. */
export class SpeedFX {
  private readonly geometry = new BufferGeometry();
  private readonly material = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly lines: LineSegments;
  private readonly positions = new Float32Array(STREAK_COUNT * 6);
  private readonly colors = new Float32Array(STREAK_COUNT * 6);
  private readonly streaks: Streak[] = [];
  private readonly palette = ['#83e6ed', '#ffd18a', '#ff7ac8', '#b58cff'].map(
    (color) => new Color(color),
  );

  constructor(scene: Scene) {
    for (let index = 0; index < STREAK_COUNT; index += 1) {
      this.streaks.push(this.createStreak());
      const color = this.palette[index % this.palette.length];
      for (let vertex = 0; vertex < 2; vertex += 1) {
        const offset = (index * 2 + vertex) * 3;
        this.colors[offset] = color.r;
        this.colors[offset + 1] = color.g;
        this.colors[offset + 2] = color.b;
      }
    }

    this.geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    this.lines = new LineSegments(this.geometry, this.material);
    this.lines.name = 'speed-streaks';
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 3;
    scene.add(this.lines);
    this.writePositions();
  }

  update(delta: number, speed: number): void {
    const step = Math.min(Math.max(delta, 0), 0.05);
    const travel = (speed * 1.8 + 2) * step;

    for (let index = 0; index < this.streaks.length; index += 1) {
      const streak = this.streaks[index];
      streak.z += travel;
      if (streak.z > 16) {
        Object.assign(streak, this.createStreak(-35 - Math.random() * 8));
      }
    }

    this.material.opacity = Math.max(0, Math.min(0.18, (speed - 6) * 0.02));
    this.writePositions();
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  private createStreak(z = -35 + Math.random() * 50): Streak {
    const side = Math.random() < 0.5 ? -1 : 1;
    return {
      x: side * (2.8 + Math.random() * 5),
      y: 0.3 + Math.random() * 2.2,
      z,
      length: 0.4 + Math.random() * 1.2,
    };
  }

  private writePositions(): void {
    for (let index = 0; index < this.streaks.length; index += 1) {
      const streak = this.streaks[index];
      const offset = index * 6;
      this.positions[offset] = streak.x;
      this.positions[offset + 1] = streak.y;
      this.positions[offset + 2] = streak.z;
      this.positions[offset + 3] = streak.x;
      this.positions[offset + 4] = streak.y;
      this.positions[offset + 5] = streak.z - streak.length;
    }
    this.geometry.attributes.position.needsUpdate = true;
  }
}
