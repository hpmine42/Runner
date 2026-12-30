import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
  WebGLRenderer,
} from 'three';
import type { WebGLRenderTarget } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Player } from '../player/Player';
import type { PlayerAction } from '../player/types';
import { SpeedFX } from './SpeedFX';
import { createRadialTexture, createSurfaceTexture } from './textures';
import { THEMES, type ThemePalette } from './themes';

const TRACK_X = [-2.6, 0, 2.6] as const;
const SIDES = [-1, 1] as const;
const SEGMENT_LENGTH = 24;
const SEGMENT_COUNT = 7;
const SLEEPER_SPACING = 2.4;
const SLEEPERS_PER_LANE = 10;

const TRACK_COLORS = {
  meadow: {
    bed: new Color('#6c5b62'),
    rail: new Color('#d7e2df'),
    platform: new Color('#7ca36b'),
    strips: [new Color('#ffd37a'), new Color('#83e6ed')],
  },
  neon: {
    bed: new Color('#343b59'),
    rail: new Color('#b8c9e8'),
    platform: new Color('#4e6382'),
    strips: [new Color('#ff6fbf'), new Color('#6ff3ed')],
  },
  candy: {
    bed: new Color('#9a6f83'),
    rail: new Color('#fff0df'),
    platform: new Color('#d99a83'),
    strips: [new Color('#ff8fbf'), new Color('#ffe08a')],
  },
} satisfies Record<ThemePalette['name'], {
  bed: Color;
  rail: Color;
  platform: Color;
  strips: [Color, Color];
}>;

function random(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

/** The scrolling city, railway, lighting, and mobile-friendly render pipeline. */
export class RunnerWorld {
  private readonly container: HTMLElement;
  private readonly mobile: boolean;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(50, 1, 0.1, 220);
  private readonly backgroundColor = new Color('#91b7e8');
  private readonly fog = new Fog('#c2b5df', 35, 170);
  private skyMaterial: ShaderMaterial | null = null;
  private readonly renderer: WebGLRenderer;
  private environmentTarget: WebGLRenderTarget | null = null;
  private cyanBounce: PointLight | null = null;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly speedFX: SpeedFX;
  readonly player = new Player();
  private readonly segments: Group[] = [];
  private readonly cityProps: Group[] = [];
  private readonly meadowProps: Group[] = [];
  private readonly candyProps: Group[] = [];
  private readonly boxGeometry = new BoxGeometry(1, 1, 1);
  private readonly buildingGeometry = new RoundedBoxGeometry(1, 1, 1, 1, 0.06);
  private readonly lightPoolGeometry = new CircleGeometry(1, 24);
  private readonly meadowGeometry = new PlaneGeometry(18, 24);
  private readonly hillGeometry = new DodecahedronGeometry(1, 0);
  private readonly mountainGeometry = new ConeGeometry(1, 1, 5, 1);
  private readonly treeTrunkGeometry = new CylinderGeometry(0.12, 0.18, 1, 6);
  private readonly treeCrownGeometry = new ConeGeometry(1, 1, 7, 1);
  private readonly flowerGeometry = new SphereGeometry(0.07, 6, 4);
  private readonly candyGeometry = new SphereGeometry(1, 12, 8);
  private readonly candyMaterials = ['#ff8fbf', '#8fe3c0', '#ffd37a'].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.04 }),
  );
  private readonly sleeperGeometry = new RoundedBoxGeometry(1.82, 0.12, 0.38, 1, 0.035);
  private readonly ballastGeometry = new DodecahedronGeometry(0.13, 0);
  private readonly poleGeometry = new CylinderGeometry(0.045, 0.065, 4.2, 6);
  private readonly glowTexture = createRadialTexture(64);
  private readonly surfaceTexture = createSurfaceTexture(128);
  private readonly groundMaterial = new MeshStandardMaterial({
    color: THEMES[0].ground,
    map: this.surfaceTexture,
    roughness: 0.94,
    metalness: 0.05,
  });
  private readonly trackBedMaterial = new MeshStandardMaterial({
    color: TRACK_COLORS.meadow.bed,
    roughness: 0.9,
    metalness: 0.06,
  });
  private readonly trackRailMaterial = new MeshStandardMaterial({
    color: TRACK_COLORS.meadow.rail,
    emissive: '#3b3542',
    emissiveIntensity: 0.04,
    roughness: 0.5,
    metalness: 0.3,
  });
  private readonly platformMaterial = new MeshStandardMaterial({
    color: TRACK_COLORS.meadow.platform,
    roughness: 0.88,
    metalness: 0.06,
  });
  private readonly stripMaterials = TRACK_COLORS.meadow.strips.map(
    (color) =>
      new MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.62,
        metalness: 0.04,
      }),
  );
  private readonly sleeperMaterial = new MeshStandardMaterial({
    color: '#756b78',
    roughness: 0.78,
    metalness: 0.1,
    flatShading: false,
  });
  private readonly ballastMaterial = new MeshStandardMaterial({
    color: '#8b7f8e',
    roughness: 0.92,
    flatShading: true,
  });
  private readonly railFastenerMaterial = new MeshStandardMaterial({
    color: '#343542',
    roughness: 0.58,
    metalness: 0.35,
  });
  private readonly darkMaterial = new MeshStandardMaterial({
    color: '#252b3d',
    roughness: 0.72,
    metalness: 0.25,
    flatShading: true,
  });
  private readonly poleMaterial = new MeshStandardMaterial({
    color: '#303b4c',
    roughness: 0.55,
    metalness: 0.55,
  });
  private readonly warmLightMaterial = new MeshStandardMaterial({
    color: '#5b3b24',
    emissive: '#ffd18a',
    emissiveIntensity: 0.55,
    roughness: 0.68,
    metalness: 0.03,
  });
  private readonly cyanLightMaterial = new MeshStandardMaterial({
    color: '#24434d',
    emissive: '#83e6ed',
    emissiveIntensity: 0.5,
    roughness: 0.65,
    metalness: 0.04,
  });
  private readonly buildingMaterials = ['#354b70', '#465577', '#2f416a', '#55607e'].map(
    (color) =>
      new MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02, flatShading: false }),
  );
  private readonly neonColors = ['#ff7ac8', '#83e6ed', '#ffd18a', '#b58cff'].map(
    (color) => new Color(color),
  );
  private readonly neonMaterials = this.neonColors.map(
    (color) =>
      new MeshStandardMaterial({
        color: '#20243a',
        emissive: color,
        emissiveIntensity: 0.48,
        roughness: 0.62,
        metalness: 0.06,
      }),
  );
  private readonly warmPoolMaterial = new MeshBasicMaterial({
    color: '#ffd18a',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.24,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly cyanPoolMaterial = new MeshBasicMaterial({
    color: '#83e6ed',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.2,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly warmGlowMaterial = new SpriteMaterial({
    color: '#ffd18a',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.22,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly cyanGlowMaterial = new SpriteMaterial({
    color: '#83e6ed',
    map: this.glowTexture,
    transparent: true,
    opacity: 0.2,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly meadowMaterials = ['#4f9862', '#67b66c', '#82c877'].map(
    (color) =>
      new MeshStandardMaterial({
        color,
        map: this.surfaceTexture,
        roughness: 0.9,
        flatShading: false,
      }),
  );
  private readonly mountainMaterials = ['#637b98', '#7893ad', '#5f7f89'].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.94, flatShading: true }),
  );
  private readonly snowMaterial = new MeshStandardMaterial({
    color: '#d9e5e8',
    roughness: 0.82,
    flatShading: true,
  });
  private readonly treeTrunkMaterial = new MeshStandardMaterial({
    color: '#6b4934',
    roughness: 0.92,
    flatShading: true,
  });
  private readonly treeCrownMaterials = ['#2f7d4f', '#48a85c', '#79c86a'].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.88, flatShading: true }),
  );
  private readonly flowerMaterial = new MeshBasicMaterial({ color: '#ffffff' });
  private readonly flowerColors = ['#ffd76a', '#ff8fc7', '#f4f0ff', '#ff9f68'].map(
    (color) => new Color(color),
  );
  private speed = 6;
  private elapsed = 0;
  private targetTheme: ThemePalette = THEMES[0];
  private cameraX = 0;
  private cameraLookX = 0;

  constructor(container: HTMLElement) {
    this.container = container;
    const coarsePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.mobile = window.innerWidth < 700 || coarsePointer;
    this.renderer = new WebGLRenderer({
      antialias: !this.mobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.mobile ? 1 : 1.5);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    // Contact shadows keep mobile grounded without a second shadow render pass.
    this.renderer.shadowMap.enabled = !this.mobile;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.domElement.className = 'game-canvas';
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Three railway tracks scrolling through colorful meadows and mountains',
    );
    this.container.appendChild(this.renderer.domElement);

    this.scene.background = this.backgroundColor;
    this.scene.fog = this.fog;
    this.addEnvironment();
    this.camera.position.set(0, 4.8, 13.5);
    this.camera.lookAt(0, 1.1, -18);

    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new Vector2(1, 1), 0.12, 0.28, 1);
    this.bloomPass.enabled = !this.mobile;
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.speedFX = new SpeedFX(this.scene);

    this.addSky();
    this.addLights();
    this.addGround();
    this.addTracks();
    this.addMeadowBackdrop();
    this.addSegments();
    this.scene.add(this.player.group);
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  update(delta: number, crashProgress: number | null = null, crashDirection = 0): void {
    const step = Math.min(Math.max(delta, 0), 0.05);
    const travel = this.speed * step;
    this.elapsed += step;
    this.updateTheme(step);
    this.neonMaterials.forEach((material, index) => {
      const next = (index + 1) % this.neonColors.length;
      const blend = (Math.sin(this.elapsed * 0.32 + index * 1.7) + 1) * 0.16;
      material.emissive.copy(this.neonColors[index]).lerp(this.neonColors[next], blend);
    });

    for (const segment of this.segments) {
      segment.position.z += travel;
      if (segment.position.z > 28) {
        segment.position.z -= SEGMENT_COUNT * SEGMENT_LENGTH;
      }
    }

    if (crashProgress === null) {
      this.player.update(step, this.speed);
    } else {
      this.player.updateCrash(step, crashProgress, crashDirection);
    }
    const playerX = this.player.group.position.x;
    const speedRatio = Math.max(0, Math.min(1, (this.speed - 6) / 12));
    const portrait = this.camera.aspect < 0.8;
    const baseFov = portrait ? 68 : 50;
    const targetFov = baseFov + speedRatio * (portrait ? 2 : 3);
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-4 * step));
    this.camera.updateProjectionMatrix();
    const cameraBlend = 1 - Math.exp(-9 * step);
    this.cameraX += (playerX * (portrait ? 0.15 : 0.24) - this.cameraX) * cameraBlend;
    this.cameraLookX +=
      (playerX * (portrait ? 0.1 : 0.16) - this.cameraLookX) * cameraBlend;
    const crashAmount = crashProgress === null ? 0 : Math.sin(crashProgress * Math.PI) * (1 - crashProgress);
    const crashShake =
      crashProgress === null
        ? 0
        : Math.sin(crashProgress * 32) * (1 - crashProgress) * 0.07 * crashDirection;
    this.camera.position.x = this.cameraX + crashShake;
    const jumpFollow =
      this.player.jumpClearance *
      (portrait ? 0.12 : 0.06) *
      (crashProgress === null ? 1 : 1 - crashProgress);
    this.camera.position.y =
      (portrait ? 5 : 4.8) +
      jumpFollow +
      Math.sin(this.elapsed * 17) * speedRatio * 0.012 +
      crashAmount * Math.sin((crashProgress ?? 0) * 28) * 0.035;
    this.camera.lookAt(
      this.cameraLookX,
      1.1 + jumpFollow * 0.5 - (crashProgress ?? 0) * 0.18,
      -18,
    );
    this.bloomPass.strength = 0.12 + speedRatio * 0.03 + crashAmount * 0.03;
    this.speedFX.update(step, this.speed);
  }

  handleAction(action: PlayerAction): void {
    this.player.handleAction(action);
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setTheme(index: number): void {
    const normalized = ((index % THEMES.length) + THEMES.length) % THEMES.length;
    this.targetTheme = THEMES[normalized];
    this.applyThemeVisibility();
  }

  private applyThemeVisibility(): void {
    const theme = this.targetTheme.name;
    for (const props of this.cityProps) {
      props.visible = theme === 'neon';
    }
    for (const props of this.meadowProps) {
      props.visible = theme !== 'neon';
    }
    for (const props of this.candyProps) {
      props.visible = theme === 'candy';
    }
  }

  get themeName(): string {
    return this.targetTheme.name;
  }

  addObject(object: Object3D): void {
    this.scene.add(object);
  }

  removeObject(object: Object3D): void {
    this.scene.remove(object);
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.speedFX.dispose();
    this.player.dispose();
    for (const pass of this.composer.passes) {
      if (pass !== this.bloomPass) {
        pass.dispose();
      }
    }
    this.bloomPass.dispose();
    this.composer.dispose();
    this.environmentTarget?.dispose();
    this.environmentTarget = null;
    this.scene.environment = null;
    this.glowTexture.dispose();
    this.surfaceTexture.dispose();
    this.warmGlowMaterial.dispose();
    this.cyanGlowMaterial.dispose();
    this.warmPoolMaterial.dispose();
    this.cyanPoolMaterial.dispose();
    this.trackBedMaterial.dispose();
    this.trackRailMaterial.dispose();
    this.platformMaterial.dispose();
    this.stripMaterials.forEach((material) => material.dispose());
    this.candyGeometry.dispose();
    this.candyMaterials.forEach((material) => material.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly resize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const portrait = aspect < 0.8;
    this.cameraX = 0;
    this.cameraLookX = 0;
    if (this.cyanBounce) {
      this.cyanBounce.visible = !this.mobile && width >= 700;
    }

    this.camera.aspect = aspect;
    this.camera.fov = portrait ? 68 : 50;
    this.camera.position.set(0, portrait ? 5 : 4.8, portrait ? 14.5 : 13.5);
    this.camera.lookAt(0, 1.1, -18);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
  };

  private updateTheme(step: number): void {
    const blend = 1 - Math.exp(-1.8 * step);
    const target = this.targetTheme;
    this.backgroundColor.lerp(target.background, blend);
    this.fog.color.lerp(target.fog, blend);
    this.groundMaterial.color.lerp(target.ground, blend);
    const trackColors = TRACK_COLORS[target.name];
    this.trackBedMaterial.color.lerp(trackColors.bed, blend);
    this.trackRailMaterial.color.lerp(trackColors.rail, blend);
    this.platformMaterial.color.lerp(trackColors.platform, blend);
    this.stripMaterials.forEach((material, index) => {
      material.color.lerp(trackColors.strips[index], blend);
      material.emissive.copy(material.color).multiplyScalar(0.35);
    });
    this.meadowMaterials.forEach((material, index) => {
      material.color.lerp(target.meadow[index % target.meadow.length], blend);
    });
    this.buildingMaterials.forEach((material, index) => {
      material.color.lerp(target.buildings[index % target.buildings.length], blend);
    });
    this.neonColors.forEach((color, index) => {
      color.lerp(target.neon[index % target.neon.length], blend);
    });
    if (this.skyMaterial) {
      this.skyMaterial.uniforms.topColor.value.lerp(target.skyTop, blend);
      this.skyMaterial.uniforms.bottomColor.value.lerp(target.skyBottom, blend);
      this.skyMaterial.uniforms.cloudColor.value.lerp(target.cloud, blend);
    }
  }

  private addEnvironment(): void {
    if (this.mobile) {
      return;
    }
    const pmrem = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    try {
      this.environmentTarget = pmrem.fromScene(room, 0.04);
      this.scene.environment = this.environmentTarget.texture;
      this.scene.environmentIntensity = this.mobile ? 0.06 : 0.1;
    } catch (cause) {
      console.warn('Environment mapping unavailable; using direct lighting.', cause);
    } finally {
      room.dispose();
      pmrem.dispose();
    }
  }

  private addSky(): void {
    const skyMaterial = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new Color('#6f9fe0') },
        bottomColor: { value: new Color('#ffc4c9') },
        cloudColor: { value: new Color('#fff0e0') },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 cloudColor;
        varying vec3 vWorldPosition;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          float h = normalize(vWorldPosition + vec3(0.0, 20.0, 0.0)).y;
          float blend = pow(max(h, 0.0), 0.65);
          vec3 color = mix(bottomColor, topColor, blend);
          vec2 cloudUv = vec2(vWorldPosition.x * 0.025, vWorldPosition.z * 0.018);
          float cloudNoise = noise(cloudUv) * 0.65 + noise(cloudUv * 2.1) * 0.35;
          float cloudMask = smoothstep(0.58, 0.78, cloudNoise);
          cloudMask *= smoothstep(0.02, 0.18, h) * (1.0 - smoothstep(0.55, 0.85, h));
          color = mix(color, cloudColor, cloudMask * 0.4);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    this.skyMaterial = skyMaterial;
    const sky = new Mesh(new SphereGeometry(120, 32, 15), skyMaterial);
    sky.position.set(0, 0, -30);
    sky.frustumCulled = false;
    this.scene.add(sky);
  }

  private addLights(): void {
    const hemisphere = new HemisphereLight('#fff1df', '#607a78', 0.85);
    this.scene.add(hemisphere);

    const key = new DirectionalLight('#ffe0b0', 1.35);
    key.position.set(-10, 18, 8);
    key.castShadow = !this.mobile;
    const shadowResolution = this.mobile ? 512 : 1024;
    key.shadow.mapSize.set(shadowResolution, shadowResolution);
    key.shadow.camera.left = -20;
    key.shadow.camera.right = 20;
    key.shadow.camera.top = 20;
    key.shadow.camera.bottom = -20;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 80;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    key.target.position.set(0, 0, -20);
    this.scene.add(key, key.target);

    const fill = new DirectionalLight('#c5d8ff', 0.45);
    fill.position.set(12, 8, -10);
    this.scene.add(fill);

    const warmBounce = new PointLight('#ffd18a', 2.4, 18, 2);
    warmBounce.position.set(-5, 4, 2);
    warmBounce.visible = !this.mobile;
    this.scene.add(warmBounce);
    this.cyanBounce = new PointLight('#83e6ed', 1.4, 20, 2);
    this.cyanBounce.position.set(5, 4, -8);
    this.cyanBounce.visible = !this.mobile && window.innerWidth >= 700;
    this.scene.add(this.cyanBounce);
  }

  private addGround(): void {
    const ground = new Mesh(new PlaneGeometry(140, 240), this.groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.16, -75);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private addTracks(): void {
    for (const x of TRACK_X) {
      const bed = new Mesh(new BoxGeometry(2.12, 0.16, 180), this.trackBedMaterial);
      bed.position.set(x, -0.02, -70);
      bed.receiveShadow = true;
      this.scene.add(bed);

      for (const offset of [-0.76, 0.76]) {
        const rail = new Mesh(new BoxGeometry(0.11, 0.14, 180), this.trackRailMaterial);
        rail.position.set(x + offset, 0.16, -70);
        rail.castShadow = true;
        this.scene.add(rail);
      }
    }

    for (const side of SIDES) {
      const platform = new Mesh(new BoxGeometry(2.4, 0.22, 180), this.platformMaterial);
      platform.position.set(side * 4.8, -0.01, -70);
      platform.receiveShadow = true;
      this.scene.add(platform);

      const strip = new Mesh(
        new BoxGeometry(0.065, 0.04, 180),
        this.stripMaterials[side === -1 ? 0 : 1],
      );
      strip.position.set(side * 3.62, 0.14, -70);
      this.scene.add(strip);
    }
  }

  private addSegments(): void {
    for (let index = 0; index < SEGMENT_COUNT; index += 1) {
      const segment = this.createSegment(index);
      segment.position.z = 12 - index * SEGMENT_LENGTH;
      this.segments.push(segment);
      this.scene.add(segment);
    }
    this.applyThemeVisibility();
  }

  private createSegment(index: number): Group {
    const segment = new Group();
    segment.name = `track-segment-${index}`;

    const sleepers = new InstancedMesh(
      this.sleeperGeometry,
      this.sleeperMaterial,
      TRACK_X.length * SLEEPERS_PER_LANE,
    );
    const sleeperDummy = new Object3D();
    let sleeperInstance = 0;

    for (const x of TRACK_X) {
      for (let row = 0; row < SLEEPERS_PER_LANE; row += 1) {
        sleeperDummy.position.set(x, 0.1, -row * SLEEPER_SPACING);
        sleeperDummy.updateMatrix();
        sleepers.setMatrixAt(sleeperInstance, sleeperDummy.matrix);
        sleeperInstance += 1;
      }
    }
    sleepers.instanceMatrix.needsUpdate = true;
    sleepers.receiveShadow = true;
    segment.add(sleepers);

    const fasteners = new InstancedMesh(
      this.boxGeometry,
      this.railFastenerMaterial,
      TRACK_X.length * SLEEPERS_PER_LANE * 2,
    );
    const fastenerDummy = new Object3D();
    let fastenerInstance = 0;
    for (const x of TRACK_X) {
      for (let row = 0; row < SLEEPERS_PER_LANE; row += 1) {
        for (const offset of [-0.76, 0.76]) {
          fastenerDummy.position.set(x + offset, 0.245, -row * SLEEPER_SPACING);
          fastenerDummy.scale.set(0.18, 0.035, 0.12);
          fastenerDummy.updateMatrix();
          fasteners.setMatrixAt(fastenerInstance, fastenerDummy.matrix);
          fastenerInstance += 1;
        }
      }
    }
    fasteners.instanceMatrix.needsUpdate = true;
    fasteners.receiveShadow = true;
    segment.add(fasteners);

    const ballast = new InstancedMesh(
      this.ballastGeometry,
      this.ballastMaterial,
      TRACK_X.length * SLEEPERS_PER_LANE * 4,
    );
    const ballastDummy = new Object3D();
    let ballastInstance = 0;

    for (const x of TRACK_X) {
      for (let row = 0; row < SLEEPERS_PER_LANE; row += 1) {
        for (let stone = 0; stone < 4; stone += 1) {
          const seed = index * 1000 + ballastInstance * 17;
          const horizontal = random(seed);
          const depth = random(seed + 1);
          const size = random(seed + 2);
          ballastDummy.position.set(
            x + (horizontal - 0.5) * 1.9,
            0.02 + size * 0.05,
            -row * SLEEPER_SPACING + (depth - 0.5) * 1.4,
          );
          ballastDummy.rotation.set(horizontal * Math.PI, depth * Math.PI, size * Math.PI);
          ballastDummy.scale.setScalar(0.45 + size * 0.9);
          ballastDummy.updateMatrix();
          ballast.setMatrixAt(ballastInstance, ballastDummy.matrix);
          ballastInstance += 1;
        }
      }
    }
    ballast.instanceMatrix.needsUpdate = true;
    ballast.receiveShadow = true;
    segment.add(ballast);

    const city = new Group();
    city.name = 'city-props';
    segment.add(city);
    this.cityProps.push(city);

    const meadow = new Group();
    meadow.name = 'meadow-props';
    segment.add(meadow);
    this.meadowProps.push(meadow);

    for (const side of SIDES) {
      this.addMeadow(meadow, side, index);
      if (index % 2 === 0) {
        this.addCandyProps(segment, side, index);
      }
      const seed = index * 4 + (side === 1 ? 1 : 0);
      this.addBuilding(city, side, -4 - (index % 3) * 3, seed);
      this.addBuilding(city, side, -15 - (index % 2) * 4, seed + 13);
      if (index % 2 === 0) {
        this.addSkyline(city, side, index);
      }
      this.addLightPole(segment, side, -2 - (index % 2) * 7);
    }

    return segment;
  }

  private addMeadowBackdrop(): void {
    const mountains: Array<[number, number, number, number]> = [
      [-30, -105, 16, 30],
      [-15, -115, 20, 42],
      [2, -120, 18, 36],
      [20, -110, 22, 46],
      [38, -105, 16, 28],
    ];
    mountains.forEach(([x, z, radius, height], index) => {
      const mountain = new Mesh(
        this.mountainGeometry,
        this.mountainMaterials[index % this.mountainMaterials.length],
      );
      mountain.position.set(x, height / 2 - 0.2, z);
      mountain.scale.set(radius, height, radius);
      mountain.rotation.y = index * 0.73;
      this.scene.add(mountain);

      if (index % 2 === 0) {
        const cap = new Mesh(this.mountainGeometry, this.snowMaterial);
        cap.position.set(x, height * 0.86 - 0.2, z);
        cap.scale.set(radius * 0.32, height * 0.28, radius * 0.32);
        cap.rotation.y = mountain.rotation.y;
        this.scene.add(cap);
      }
    });

    for (const side of SIDES) {
      for (let index = 0; index < 4; index += 1) {
        const hill = new Mesh(
          this.hillGeometry,
          this.meadowMaterials[index % this.meadowMaterials.length],
        );
        const height = 2.2 + index * 0.65;
        hill.position.set(side * (15 + index * 3), -height * 0.35, -28 - index * 19);
        hill.scale.set(7 + index * 1.5, height, 10 + index * 2);
        hill.rotation.y = index * 0.8 + (side === 1 ? 0.4 : 0);
        this.scene.add(hill);
      }
    }
  }

  private addMeadow(segment: Group, side: number, index: number): void {
    const meadow = new Mesh(
      this.meadowGeometry,
      this.meadowMaterials[(index + (side === 1 ? 1 : 0)) % this.meadowMaterials.length],
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.set(side * 12, -0.12, -12);
    meadow.receiveShadow = true;
    segment.add(meadow);

    const hill = new Mesh(
      this.hillGeometry,
      this.meadowMaterials[(index + 1) % this.meadowMaterials.length],
    );
    hill.position.set(side * (12 + (index % 2) * 2), -0.65, -12);
    hill.scale.set(4.5, 1.8, 6.5);
    hill.rotation.y = index * 0.61;
    segment.add(hill);

    const treeCount = 2;
    const trunks = new InstancedMesh(
      this.treeTrunkGeometry,
      this.treeTrunkMaterial,
      treeCount,
    );
    const crowns = new InstancedMesh(
      this.treeCrownGeometry,
      this.treeCrownMaterials[(index + (side === 1 ? 1 : 0)) % this.treeCrownMaterials.length],
      treeCount,
    );
    const dummy = new Object3D();
    for (let tree = 0; tree < treeCount; tree += 1) {
      const seed = index * 17 + tree * 7 + (side === 1 ? 3 : 0);
      const x = side * (6.4 + tree * 1.5 + random(seed) * 0.4);
      const z = -4 - tree * 10 - random(seed + 1) * 2;
      const trunkHeight = 1.1 + random(seed + 2) * 0.45;
      const crownHeight = 1.5 + random(seed + 3) * 0.55;
      const crownRadius = 0.75 + random(seed + 4) * 0.25;

      dummy.position.set(x, trunkHeight / 2, z);
      dummy.rotation.set(0, random(seed + 5) * Math.PI, 0);
      dummy.scale.set(1, trunkHeight, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(tree, dummy.matrix);

      dummy.position.set(x, trunkHeight + crownHeight / 2 - 0.1, z);
      dummy.scale.set(crownRadius, crownHeight, crownRadius);
      dummy.updateMatrix();
      crowns.setMatrixAt(tree, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    trunks.receiveShadow = true;
    crowns.receiveShadow = true;
    crowns.castShadow = index % 2 === 0;
    segment.add(trunks, crowns);

    const flowerCount = 18;
    const flowers = new InstancedMesh(this.flowerGeometry, this.flowerMaterial, flowerCount);
    for (let flower = 0; flower < flowerCount; flower += 1) {
      const seed = index * 31 + flower * 13 + (side === 1 ? 5 : 0);
      dummy.position.set(side * (4.1 + random(seed) * 5.8), -0.02, -random(seed + 1) * 22);
      dummy.rotation.set(0, random(seed + 2) * Math.PI, 0);
      dummy.scale.setScalar(0.65 + random(seed + 3) * 0.75);
      dummy.updateMatrix();
      flowers.setMatrixAt(flower, dummy.matrix);
      flowers.setColorAt(flower, this.flowerColors[flower % this.flowerColors.length]);
    }
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) {
      flowers.instanceColor.needsUpdate = true;
    }
    segment.add(flowers);
  }

  private addCandyProps(segment: Group, side: number, index: number): void {
    const group = new Group();
    group.name = 'candy-props';
    for (let prop = 0; prop < 2; prop += 1) {
      const drop = new Mesh(this.candyGeometry, this.candyMaterials[(index + prop) % 3]);
      drop.position.set(side * (6.8 + prop * 1.3), 0.55, -5 - prop * 8);
      drop.scale.set(0.65, 0.8, 0.65);
      drop.castShadow = true;
      group.add(drop);

      const pole = new Mesh(this.poleGeometry, this.candyMaterials[(index + prop + 1) % 3]);
      pole.position.set(side * 5.7, 1.4, -3 - prop * 9);
      pole.scale.set(4, 0.65, 4);
      group.add(pole);

      const top = new Mesh(this.candyGeometry, this.candyMaterials[(index + prop + 2) % 3]);
      top.position.set(side * 5.7, 2.9, -3 - prop * 9);
      top.scale.setScalar(0.28);
      group.add(top);
    }
    group.visible = this.targetTheme.name === 'candy';
    segment.add(group);
    this.candyProps.push(group);
  }

  private addBuilding(segment: Group, side: number, z: number, seed: number): void {
    const width = 2.4 + (seed % 3) * 0.5;
    const height = 5 + (seed % 5) * 1.6;
    const depth = 2.6 + (seed % 3) * 0.5;
    const x = side * (8.2 + (seed % 3) * 0.75);
    const material = this.buildingMaterials[seed % this.buildingMaterials.length];

    const building = new Mesh(this.buildingGeometry, material);
    building.position.set(x, height / 2, z);
    building.scale.set(width, height, depth);
    building.castShadow = seed % 2 === 0;
    building.receiveShadow = true;
    segment.add(building);

    const roof = new Mesh(this.boxGeometry, this.darkMaterial);
    roof.position.set(x, height + 0.11, z);
    roof.scale.set(width * 0.78, 0.22, depth * 0.78);
    segment.add(roof);

    const faceX = x - side * (width / 2 + 0.025);
    const floorCount = Math.min(5, Math.max(3, Math.floor(height / 1.8)));
    const floorSpacing = (height - 2.2) / Math.max(1, floorCount - 1);
    for (let floor = 0; floor < floorCount; floor += 1) {
      const windowMaterial =
        (seed + floor) % 5 === 0
          ? this.neonMaterials[(seed + floor) % this.neonMaterials.length]
          : (seed + floor) % 4 === 0
            ? this.cyanLightMaterial
            : this.warmLightMaterial;
      const windowY = 1.2 + floor * floorSpacing;
      const window = new Mesh(this.boxGeometry, windowMaterial);
      window.scale.set(0.04, 0.32, 0.62);
      window.position.set(faceX, windowY, z + (floor % 2 === 0 ? -0.55 : 0.55));
      segment.add(window);

      if (seed % 2 === 0) {
        const frontWindow = new Mesh(this.boxGeometry, windowMaterial);
        frontWindow.scale.set(0.55, 0.32, 0.04);
        frontWindow.position.set(x + (floor % 2 === 0 ? -0.5 : 0.5), windowY, z + depth / 2 + 0.025);
        segment.add(frontWindow);
      }
    }

    const facadeBand = new Mesh(this.boxGeometry, this.darkMaterial);
    facadeBand.position.set(faceX - side * 0.015, height * 0.52, z);
    facadeBand.scale.set(0.055, 0.07, depth * 0.92);
    segment.add(facadeBand);

    if (seed % 2 === 0) {
      const roofUnit = new Mesh(this.buildingGeometry, this.darkMaterial);
      roofUnit.position.set(x, height + 0.32, z - depth * 0.15);
      roofUnit.scale.set(width * 0.32, 0.5, depth * 0.28);
      segment.add(roofUnit);

      const door = new Mesh(this.boxGeometry, this.darkMaterial);
      door.position.set(faceX - side * 0.02, 0.55, z + depth * 0.22);
      door.scale.set(0.06, 1.1, 0.5);
      segment.add(door);
    }

    if (seed % 4 === 1) {
      const sign = new Mesh(
        this.boxGeometry,
        this.neonMaterials[(seed + 2) % this.neonMaterials.length],
      );
      sign.position.set(faceX - side * 0.04, Math.min(3.8, height - 0.8), z);
      sign.scale.set(0.05, 0.9, 0.16);
      segment.add(sign);
    }

    if (seed % 3 === 0) {
      const roofLight = new Mesh(
        this.boxGeometry,
        this.neonMaterials[(seed + 1) % this.neonMaterials.length],
      );
      roofLight.position.set(x, height + 0.25, z + depth * 0.36);
      roofLight.scale.set(width * 0.72, 0.05, 0.06);
      segment.add(roofLight);
    }
  }

  private addSkyline(segment: Group, side: number, index: number): void {
    const seed = index * 11 + (side === 1 ? 3 : 0);
    const x = side * (13 + (seed % 3) * 1.8);
    const height = 13 + (seed % 4) * 3;
    const width = 3.2 + (seed % 2) * 1.2;
    const depth = 3.5;
    const z = -8 - (index % 2) * 5;
    const building = new Mesh(
      this.buildingGeometry,
      this.buildingMaterials[(seed + 1) % this.buildingMaterials.length],
    );
    building.position.set(x, height / 2, z);
    building.scale.set(width, height, depth);
    segment.add(building);

    const faceX = x - side * (width / 2 + 0.03);
    for (let floor = 0; floor < 3; floor += 1) {
      const windowMaterial =
        (seed + floor) % 3 === 0
          ? this.warmLightMaterial
          : this.neonMaterials[(seed + floor) % this.neonMaterials.length];
      const window = new Mesh(this.boxGeometry, windowMaterial);
      window.position.set(faceX, 2.2 + floor * 2.4, z);
      window.scale.set(0.04, 0.55, 0.7);
      segment.add(window);
    }

    const roofLight = new Mesh(
      this.boxGeometry,
      this.neonMaterials[(seed + 2) % this.neonMaterials.length],
    );
    roofLight.position.set(x, height + 0.12, z + depth / 2 + 0.03);
    roofLight.scale.set(width * 0.65, 0.06, 0.06);
    segment.add(roofLight);

    const beacon = new Mesh(this.boxGeometry, this.warmLightMaterial);
    beacon.position.set(x, height + 2.05, z);
    beacon.scale.set(0.12, 0.12, 0.12);
    segment.add(beacon);
  }

  private addLightPole(segment: Group, side: number, z: number): void {
    const pool = new Mesh(
      this.lightPoolGeometry,
      side === -1 ? this.warmPoolMaterial : this.cyanPoolMaterial,
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(side * 5.15, 0.135, z);
    pool.scale.set(1.65, 1.65, 1);
    segment.add(pool);

    const pole = new Mesh(this.poleGeometry, this.poleMaterial);
    pole.position.set(side * 5.15, 2.1, z);
    pole.castShadow = true;
    segment.add(pole);

    const lampMaterial = side === -1 ? this.warmLightMaterial : this.cyanLightMaterial;
    const lamp = new Mesh(this.boxGeometry, lampMaterial);
    lamp.position.set(side * 5.15, 4.15, z);
    lamp.scale.set(0.38, 0.48, 0.38);
    segment.add(lamp);

    const glow = new Sprite(side === -1 ? this.warmGlowMaterial : this.cyanGlowMaterial);
    glow.position.set(side * 5.15, 4.15, z + 0.08);
    glow.scale.set(1.5, 1.5, 1);
    segment.add(glow);

    const cap = new Mesh(this.boxGeometry, this.darkMaterial);
    cap.position.set(side * 5.15, 4.43, z);
    cap.scale.set(0.46, 0.1, 0.46);
    segment.add(cap);
  }

}
