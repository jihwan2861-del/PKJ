import * as THREE from 'three';
import { WEAPON_REGISTRY } from './constants';
import type {
  EnemySimState,
  PlayerProjectileState,
  ProjectileSimState,
  SlashStyle,
  WeaponId,
} from './types';

interface SlashInstance {
  active: boolean;
  age: number;
  duration: number;
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  baseAngle: number;
  sweepDir: 1 | -1;
  targetScale: number;
  scaleRatioX: number;
  scaleRatioZ: number;
  sweepSpan: number;
}

interface ShockwaveInstance {
  active: boolean;
  age: number;
  duration: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
  maxScale: number;
}

interface HitRingInstance {
  active: boolean;
  age: number;
  duration: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  maxScale: number;
}

interface HitFlashInstance {
  active: boolean;
  age: number;
  duration: number;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  baseScale: number;
  baseRotation: number;
}

interface LightningBoltInstance {
  active: boolean;
  age: number;
  duration: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  rotY: number;
  rotX: number;
  color: THREE.Color;
}

interface AfterimageInstance {
  active: boolean;
  age: number;
  duration: number;
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
}

interface TelegraphSlot {
  group: THREE.Group;
  circleOuter: THREE.Mesh;
  circleFill: THREE.Mesh;
  sectorOuter: THREE.Mesh;
  sectorFill: THREE.Mesh;
  lineOuter: THREE.Mesh;
  lineFill: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  borderMat: THREE.MeshBasicMaterial;
}

interface ProjectileVisualSlot {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

interface PlayerWaveVisualSlot {
  group: THREE.Group;
  bladeMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  wingLeft: THREE.Mesh;
  wingRight: THREE.Mesh;
  bladeMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

function createCrescentSlashGeometry(
  innerR: number,
  outerR: number,
  arcRad: number,
  segments = 26,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = -arcRad * 0.5 + t * arcRad;
    const taper = Math.sin(t * Math.PI);
    const localInner = THREE.MathUtils.lerp(outerR * 0.94, innerR, Math.pow(taper, 0.55));
    const localOuter = outerR * (0.94 + 0.08 * taper);

    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);

    positions.push(sinA * localInner, 0, cosA * localInner);
    uvs.push(t, 0);

    positions.push(sinA * localOuter, 0, cosA * localOuter);
    uvs.push(t, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWedgeGeometry(arcRad: number, segments = 18): THREE.BufferGeometry {
  const positions: number[] = [0, 0, 0];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = -arcRad * 0.5 + (i / segments) * arcRad;
    positions.push(Math.sin(a), 0, Math.cos(a));
    if (i < segments) {
      indices.push(0, i + 1, i + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Object-Pooled Multi-Weapon + Enemy Telegraph + Projectile VFX Manager.
 * Zero allocations during gameplay loop.
 */
export class VfxPoolManager {
  public readonly group = new THREE.Group();

  private slashes: SlashInstance[] = [];
  private shockwaves: ShockwaveInstance[] = [];
  private hitRings: HitRingInstance[] = [];
  private hitFlashes: HitFlashInstance[] = [];
  private lightningBolts: LightningBoltInstance[] = [];
  private particles: ParticleSlot[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;
  private afterimages: AfterimageInstance[] = [];
  private telegraphs: TelegraphSlot[] = [];
  private projectileSlots: ProjectileVisualSlot[] = [];
  private playerWaveSlots: PlayerWaveVisualSlot[] = [];

  private slashTextures: Record<WeaponId, THREE.CanvasTexture>;

  public readonly aimGroup = new THREE.Group();
  private aimOuterRing: THREE.Mesh;
  private aimOuterMat!: THREE.MeshBasicMaterial;
  private aimDotMat!: THREE.MeshBasicMaterial;

  private readonly _dummyObj = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private readonly disposableTexs: THREE.Texture[] = [];

  constructor() {
    this.slashTextures = {
      sword: this.createSlashGradientTexture([
        'rgba(15, 76, 200, 0.0)',
        'rgba(29, 108, 240, 0.78)',
        'rgba(14, 165, 233, 0.96)',
        'rgba(186, 230, 253, 1.0)',
        'rgba(255, 255, 255, 0.95)',
      ]),
      daggers: this.createSlashGradientTexture([
        'rgba(4, 120, 87, 0.0)',
        'rgba(5, 150, 105, 0.78)',
        'rgba(16, 185, 129, 0.96)',
        'rgba(167, 243, 208, 1.0)',
        'rgba(240, 253, 244, 0.95)',
      ]),
      hammer: this.createSlashGradientTexture([
        'rgba(180, 83, 9, 0.0)',
        'rgba(217, 119, 6, 0.80)',
        'rgba(245, 158, 11, 0.96)',
        'rgba(254, 240, 138, 1.0)',
        'rgba(255, 251, 235, 0.96)',
      ]),
    };
    this.disposableTexs.push(
      this.slashTextures.sword,
      this.slashTextures.daggers,
      this.slashTextures.hammer,
    );

    this.initSlashPool();
    this.initShockwavePool();
    this.initHitRingPool();
    this.initHitFlashPool(20);
    this.initLightningPool();
    this.particleMesh = this.initParticlePool(180);
    this.initAfterimagePool(14);
    this.initTelegraphPool(10);
    this.initProjectilePool(24);
    this.initPlayerWavePool(8);
    this.aimOuterRing = this.initAimIndicator();
  }

  private createSlashGradientTexture(
    stops: [string, string, string, string, string],
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);

    const radGrad = ctx.createLinearGradient(0, 0, 0, 128);
    radGrad.addColorStop(0.0, stops[0]);
    radGrad.addColorStop(0.28, stops[1]);
    radGrad.addColorStop(0.68, stops[2]);
    radGrad.addColorStop(0.90, stops[3]);
    radGrad.addColorStop(1.0, stops[4]);
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, 256, 128);

    ctx.globalCompositeOperation = 'destination-in';
    const uGrad = ctx.createLinearGradient(0, 0, 256, 0);
    uGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
    uGrad.addColorStop(0.18, 'rgba(0,0,0,0.88)');
    uGrad.addColorStop(0.55, 'rgba(0,0,0,1)');
    uGrad.addColorStop(0.88, 'rgba(0,0,0,0.92)');
    uGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = uGrad;
    ctx.fillRect(0, 0, 256, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createShockwaveTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0.0, 'rgba(254, 240, 138, 0.55)');
    grad.addColorStop(0.45, 'rgba(245, 158, 11, 0.42)');
    grad.addColorStop(0.78, 'rgba(217, 119, 6, 0.85)');
    grad.addColorStop(0.92, 'rgba(254, 243, 199, 0.95)');
    grad.addColorStop(1.0, 'rgba(180, 83, 9, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(128, 128);
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(68, 9);
      ctx.lineTo(106, -4);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private initSlashPool(): void {
    const outerGeo = createCrescentSlashGeometry(0.42, 1.02, Math.PI * 0.76, 26);
    const innerGeo = createCrescentSlashGeometry(0.82, 1.04, Math.PI * 0.68, 26);
    this.disposableGeos.push(outerGeo, innerGeo);

    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      g.visible = false;

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: this.slashTextures.sword,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      this.disposableMats.push(outerMat, innerMat);

      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      const innerMesh = new THREE.Mesh(innerGeo, innerMat);
      innerMesh.position.y = 0.025;

      g.add(outerMesh, innerMesh);
      this.group.add(g);

      this.slashes.push({
        active: false,
        age: 0,
        duration: 0.24,
        group: g,
        outerMesh,
        innerMesh,
        outerMat,
        innerMat,
        baseAngle: 0,
        sweepDir: 1,
        targetScale: 2.8,
        scaleRatioX: 1,
        scaleRatioZ: 1,
        sweepSpan: 0.44,
      });
    }
  }

  private initShockwavePool(): void {
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    const fillGeo = new THREE.CircleGeometry(1.0, 32);
    const tex = this.createShockwaveTexture();
    this.disposableGeos.push(ringGeo, fillGeo);
    this.disposableTexs.push(tex);

    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      g.visible = false;

      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: tex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposableMats.push(fillMat, ringMat);

      const fillMesh = new THREE.Mesh(fillGeo, fillMat);
      fillMesh.rotation.x = -Math.PI / 2;
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.015;

      g.add(fillMesh, ringMesh);
      this.group.add(g);

      this.shockwaves.push({
        active: false,
        age: 0,
        duration: 0.36,
        group: g,
        ringMesh,
        fillMesh,
        ringMat,
        fillMat,
        maxScale: 2.8,
      });
    }
  }

  private initHitRingPool(): void {
    const geo = new THREE.RingGeometry(0.45, 0.78, 24);
    this.disposableGeos.push(geo);

    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      this.disposableMats.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);

      this.hitRings.push({
        active: false,
        age: 0,
        duration: 0.2,
        mesh,
        mat,
        maxScale: 1.5,
      });
    }
  }

  private createHitFlashTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    // Outer radiant glow
    const glow = ctx.createRadialGradient(128, 128, 6, 128, 128, 118);
    glow.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    glow.addColorStop(0.22, 'rgba(255, 255, 255, 0.92)');
    glow.addColorStop(0.46, 'rgba(255, 255, 255, 0.32)');
    glow.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 256);

    // Razor-crisp 4-point impact starburst rays
    ctx.save();
    ctx.translate(128, 128);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -124);
      ctx.lineTo(15, -18);
      ctx.lineTo(0, 0);
      ctx.lineTo(-15, -18);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }

    // Secondary diagonal accent spikes
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(9, -12);
      ctx.lineTo(0, 0);
      ctx.lineTo(-9, -12);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private initHitFlashPool(capacity: number): void {
    const tex = this.createHitFlashTexture();
    this.disposableTexs.push(tex);

    for (let i = 0; i < capacity; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      this.disposableMats.push(mat);

      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 25;
      this.group.add(sprite);

      this.hitFlashes.push({
        active: false,
        age: 0,
        duration: 0.13,
        sprite,
        mat,
        baseScale: 1.8,
        baseRotation: 0,
      });
    }
  }

  private initLightningPool(): void {
    const geo = new THREE.CylinderGeometry(0.08, 0.24, 9.5, 6);
    this.disposableGeos.push(geo);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.disposableMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.lightningBolts.push({
        active: false,
        age: 0,
        duration: 0.24,
        mesh,
        mat,
      });
    }
  }

  private initTelegraphPool(capacity: number): void {
    const circleOuterGeo = new THREE.RingGeometry(0.90, 1.0, 32);
    const circleFillGeo = new THREE.CircleGeometry(1.0, 32);
    const sectorGeo = createWedgeGeometry(Math.PI * 0.58, 18);
    const lineGeo = new THREE.PlaneGeometry(1.0, 1.0);
    lineGeo.translate(0, 0.5, 0);
    lineGeo.rotateX(Math.PI / 2);

    this.disposableGeos.push(circleOuterGeo, circleFillGeo, sectorGeo, lineGeo);

    for (let i = 0; i < capacity; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const borderMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      this.disposableMats.push(borderMat, fillMat);

      const circleOuter = new THREE.Mesh(circleOuterGeo, borderMat);
      circleOuter.rotation.x = -Math.PI / 2;
      circleOuter.position.y = 0.045;

      const circleFill = new THREE.Mesh(circleFillGeo, fillMat);
      circleFill.rotation.x = -Math.PI / 2;
      circleFill.position.y = 0.04;

      const sectorOuter = new THREE.Mesh(sectorGeo, borderMat);
      sectorOuter.position.y = 0.042;
      const sectorFill = new THREE.Mesh(sectorGeo, fillMat);
      sectorFill.position.y = 0.048;

      const lineOuter = new THREE.Mesh(lineGeo, borderMat);
      lineOuter.position.y = 0.042;
      const lineFill = new THREE.Mesh(lineGeo, fillMat);
      lineFill.position.y = 0.048;

      group.add(circleOuter, circleFill, sectorOuter, sectorFill, lineOuter, lineFill);
      this.group.add(group);

      this.telegraphs.push({
        group,
        circleOuter,
        circleFill,
        sectorOuter,
        sectorFill,
        lineOuter,
        lineFill,
        fillMat,
        borderMat,
      });
    }
  }

  private initProjectilePool(capacity: number): void {
    const coreGeo = new THREE.SphereGeometry(0.28, 12, 10);
    const haloGeo = new THREE.RingGeometry(0.32, 0.44, 18);
    this.disposableGeos.push(coreGeo, haloGeo);

    for (let i = 0; i < capacity; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposableMats.push(coreMat, haloMat);

      const core = new THREE.Mesh(coreGeo, coreMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.78;
      group.add(core, halo);
      this.group.add(group);

      this.projectileSlots.push({ group, core, halo, coreMat, haloMat });
    }
  }

  private initPlayerWavePool(capacity: number): void {
    const outerGeo = createCrescentSlashGeometry(0.54, 2.15, Math.PI * 0.94, 28);
    const coreGeo = createCrescentSlashGeometry(1.36, 2.22, Math.PI * 0.86, 28);
    const wingGeo = createCrescentSlashGeometry(0.64, 1.82, Math.PI * 0.74, 20);
    this.disposableGeos.push(outerGeo, coreGeo, wingGeo);

    for (let i = 0; i < capacity; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const bladeMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: this.slashTextures.sword,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposableMats.push(bladeMat, coreMat);

      const bladeMesh = new THREE.Mesh(outerGeo, bladeMat);
      bladeMesh.position.y = 1.05;
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.y = 1.11;

      const wingLeft = new THREE.Mesh(wingGeo, bladeMat);
      wingLeft.position.set(0, 1.12, -0.08);
      wingLeft.rotation.z = 0.46;

      const wingRight = new THREE.Mesh(wingGeo, bladeMat);
      wingRight.position.set(0, 1.12, -0.08);
      wingRight.rotation.z = -0.46;

      group.add(bladeMesh, coreMesh, wingLeft, wingRight);
      this.group.add(group);
      this.playerWaveSlots.push({
        group,
        bladeMesh,
        coreMesh,
        wingLeft,
        wingRight,
        bladeMat,
        coreMat,
      });
    }
  }

  private initParticlePool(capacity: number): THREE.InstancedMesh {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    this.disposableGeos.push(geo);
    this.disposableMats.push(mat);

    const instanced = new THREE.InstancedMesh(geo, mat, capacity);
    instanced.frustumCulled = false;
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) {
      instanced.setMatrixAt(i, zeroMat);
      instanced.setColorAt(i, new THREE.Color(0x38bdf8));
      this.particles.push({
        active: false,
        age: 0,
        life: 0.3,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 1,
        rotY: 0,
        rotX: 0,
        color: new THREE.Color(0x38bdf8),
      });
    }
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    this.group.add(instanced);
    return instanced;
  }

  private initAfterimagePool(capacity: number): void {
    const torsoGeo = new THREE.CapsuleGeometry(0.28, 0.56, 4, 8);
    const headGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const capeGeo = new THREE.ConeGeometry(0.32, 0.78, 6);
    this.disposableGeos.push(torsoGeo, headGeo, capeGeo);

    for (let i = 0; i < capacity; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.disposableMats.push(mat);

      const g = new THREE.Group();
      g.visible = false;

      const torso = new THREE.Mesh(torsoGeo, mat);
      torso.position.y = 0.86;
      torso.rotation.x = 0.38;
      g.add(torso);

      const head = new THREE.Mesh(headGeo, mat);
      head.position.set(0, 1.46, 0.16);
      g.add(head);

      const trail = new THREE.Mesh(capeGeo, mat);
      trail.position.set(0, 0.92, -0.36);
      trail.rotation.x = -Math.PI * 0.42;
      g.add(trail);

      this.group.add(g);

      this.afterimages.push({
        active: false,
        age: 0,
        duration: 0.28,
        group: g,
        mat,
      });
    }
  }

  private initAimIndicator(): THREE.Mesh {
    const ringGeo = new THREE.RingGeometry(0.24, 0.33, 24);
    this.aimOuterMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dotGeo = new THREE.CircleGeometry(0.075, 16);
    this.aimDotMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.disposableGeos.push(ringGeo, dotGeo);
    this.disposableMats.push(this.aimOuterMat, this.aimDotMat);

    const outer = new THREE.Mesh(ringGeo, this.aimOuterMat);
    outer.rotation.x = -Math.PI / 2;
    const dot = new THREE.Mesh(dotGeo, this.aimDotMat);
    dot.rotation.x = -Math.PI / 2;
    dot.position.y = 0.005;

    this.aimGroup.add(outer, dot);
    this.aimGroup.position.set(0, 0.032, -2);
    this.group.add(this.aimGroup);
    return outer;
  }

  private allocateSlashSlot(): SlashInstance {
    return this.slashes.find((s) => !s.active) ?? this.slashes[0];
  }

  public syncEnemyTelegraphs(enemies: EnemySimState[]): void {
    let slotIdx = 0;
    for (let i = 0; i < enemies.length && slotIdx < this.telegraphs.length; i++) {
      const e = enemies[i];
      if (e.aiState === 'dead' || e.telegraphShape === 'none') continue;
      const slot = this.telegraphs[slotIdx++];
      slot.group.visible = true;

      const prog = Math.max(0.08, Math.min(1, e.telegraphProgress));
      const isUrgent = prog > 0.72;
      slot.borderMat.color.setHex(isUrgent ? 0xfef08a : 0xdc2626);
      slot.borderMat.opacity = 0.82;
      slot.fillMat.color.setHex(isUrgent ? 0xef4444 : 0xf97316);
      slot.fillMat.opacity = 0.25 + prog * 0.34;

      slot.circleOuter.visible = e.telegraphShape === 'circle';
      slot.circleFill.visible = e.telegraphShape === 'circle';
      slot.sectorOuter.visible = e.telegraphShape === 'sector';
      slot.sectorFill.visible = e.telegraphShape === 'sector';
      slot.lineOuter.visible = e.telegraphShape === 'line';
      slot.lineFill.visible = e.telegraphShape === 'line';

      if (e.telegraphShape === 'circle') {
        slot.group.position.set(e.telegraphX, 0, e.telegraphZ);
        slot.group.rotation.y = 0;
        slot.circleOuter.scale.setScalar(e.telegraphRadius);
        slot.circleFill.scale.setScalar(e.telegraphRadius * prog);
      } else if (e.telegraphShape === 'sector') {
        slot.group.position.set(e.x, 0, e.z);
        slot.group.rotation.y = e.telegraphAngle;
        const r = Math.max(1.2, e.telegraphRange);
        slot.sectorOuter.scale.set(r, 1, r);
        slot.sectorFill.scale.set(r * prog, 1, r * prog);
        slot.borderMat.opacity = 0.38;
        slot.fillMat.opacity = 0.45 + prog * 0.3;
      } else if (e.telegraphShape === 'line') {
        slot.group.position.set(e.x, 0, e.z);
        slot.group.rotation.y = e.telegraphAngle;
        const len = Math.max(2, e.telegraphRange);
        const w = Math.max(1.1, e.radius * 2.1);
        slot.lineOuter.scale.set(w, 1, len);
        slot.lineFill.scale.set(w * 0.85, 1, len * prog);
        slot.borderMat.opacity = 0.32;
        slot.fillMat.opacity = 0.46 + prog * 0.3;
      }
    }

    for (let i = slotIdx; i < this.telegraphs.length; i++) {
      this.telegraphs[i].group.visible = false;
    }
  }

  public syncProjectiles(projectiles: ProjectileSimState[], elapsed: number): void {
    let idx = 0;
    for (let i = 0; i < projectiles.length && idx < this.projectileSlots.length; i++) {
      const pr = projectiles[i];
      if (!pr.active) continue;
      const slot = this.projectileSlots[idx++];
      slot.group.visible = true;
      slot.group.position.set(pr.x, 0.85, pr.z);
      const pulse = 1 + Math.sin(elapsed * (pr.deflected ? 34 : 22) + i) * 0.14;
      const baseScale = (pr.radius / 0.28) * (pr.deflected ? 1.38 : 1);
      slot.core.scale.setScalar(pulse * baseScale);
      if (pr.deflected) {
        slot.coreMat.color.setHex(0x7dd3fc);
        slot.haloMat.color.setHex(0xfef08a);
        slot.haloMat.opacity = 0.96;
        slot.halo.scale.setScalar(1.42);
        slot.halo.rotation.z = elapsed * 11;
      } else {
        slot.coreMat.color.setHex(pr.colorHex);
        slot.haloMat.color.setHex(0xfde047);
        slot.haloMat.opacity = 0.85;
        slot.halo.scale.setScalar(1.0);
        slot.halo.rotation.z = elapsed * 4;
      }
    }
    for (let i = idx; i < this.projectileSlots.length; i++) {
      this.projectileSlots[i].group.visible = false;
    }
  }

  public syncPlayerProjectiles(waves: PlayerProjectileState[], elapsed: number): void {
    let idx = 0;
    for (let i = 0; i < waves.length && idx < this.playerWaveSlots.length; i++) {
      const w = waves[i];
      if (!w.active) continue;
      const slot = this.playerWaveSlots[idx++];
      slot.group.visible = true;
      slot.group.position.set(w.x, 0, w.z);
      slot.group.rotation.y = w.angle;
      const lifeRatio = Math.max(0, Math.min(1, w.life / Math.max(0.01, w.maxLife)));
      const pulse = 1 + Math.sin(elapsed * 30 + i) * 0.08;
      const scale = (1.02 + (1 - lifeRatio) * 0.34) * pulse;
      slot.bladeMesh.scale.set(scale, 1, scale);
      slot.coreMesh.scale.set(scale, 1, scale);
      slot.wingLeft.scale.set(scale * 0.94, 1, scale * 0.94);
      slot.wingRight.scale.set(scale * 0.94, 1, scale * 0.94);
      const alpha = Math.min(1, lifeRatio * 2.2);
      slot.bladeMat.opacity = alpha * 0.98;
      slot.coreMat.opacity = alpha * 0.96;
    }
    for (let i = idx; i < this.playerWaveSlots.length; i++) {
      this.playerWaveSlots[i].group.visible = false;
    }
  }

  public spawnDaggerXBurst(x: number, z: number, angle: number): void {
    // Crisp emerald crossed double X-slash flash on delayed pierce burst!
    for (const dir of [1, -1] as const) {
      const s = this.allocateSlashSlot();
      s.active = true;
      s.age = 0;
      s.duration = 0.24;
      s.baseAngle = angle + dir * 0.35;
      s.sweepDir = dir;
      s.sweepSpan = 0.42;
      s.targetScale = 2.65;
      s.scaleRatioX = 1;
      s.scaleRatioZ = 1;
      s.group.visible = true;
      s.group.position.set(x, 1.04, z);
      s.group.rotation.set(0.18 * dir, s.baseAngle, dir * 0.58);
      s.outerMat.map = this.slashTextures.daggers;
      s.outerMat.color.setHex(0xffffff);
      s.innerMat.color.setHex(0xd1fae5);
      s.outerMat.opacity = 1.0;
      s.innerMat.opacity = 0.96;
      s.group.scale.set(1.9, 1, 1.9);
    }
    this.spawnHitRing(x, 0.95, z, 2.35, 0x10b981);
    this.spawnRadialSparks(x, z, 18, 0x10b981, 0xa7f3d0);
  }

  public spawnCrystalExplosion(x: number, z: number, radius: number): void {
    this.spawnShockwave(x, z, radius * 1.08, 0xf97316);
    this.spawnHitRing(x, 0.14, z, radius * 1.2, 0xfef08a);
    this.spawnRadialSparks(x, z, 30, 0xf97316, 0xfb7185);
  }

  public spawnRockShatter(x: number, z: number, rewardHint?: 'gold' | 'heal'): void {
    const accent = rewardHint === 'heal' ? 0x34d399 : 0xfbbf24;
    this.spawnShockwave(x, z, 2.4, accent);
    this.spawnHitRing(x, 0.12, z, 2.6, 0xd6d3d1);
    this.spawnRadialSparks(x, z, 22, 0xa8a29e, accent);
  }

  public spawnRuneSwitchPulse(x: number, z: number): void {
    this.spawnShockwave(x, z, 5.2, 0x38bdf8);
    this.spawnHitRing(x, 0.15, z, 6.2, 0x7dd3fc);
    this.spawnRadialSparks(x, z, 22, 0x38bdf8, 0xffffff);
  }

  public spawnHazardTrigger(x: number, z: number, radius: number): void {
    this.spawnHitRing(x, 0.1, z, radius * 1.12, 0xef4444);
    this.spawnRadialSparks(x, z, 10, 0xef4444, 0xfbbf24);
  }

  public spawnParryFlash(x: number, z: number): void {
    this.spawnShockwave(x, z, 2.8, 0x7dd3fc);
    this.spawnHitRing(x, 0.95, z, 3.2, 0xfef08a);
    this.spawnRadialSparks(x, z, 22, 0x7dd3fc, 0xfef08a);
  }

  public spawnStructureCrash(x: number, z: number, radius: number): void {
    this.spawnShockwave(x, z, radius * 1.15, 0x38bdf8);
    this.spawnHitRing(x, 0.14, z, radius * 1.32, 0xfde047);
    this.spawnRadialSparks(x, z, 32, 0x94a3b8, 0x38bdf8);
  }

  public spawnTimedPlateBurst(x: number, z: number, radius: number): void {
    this.spawnShockwave(x, z, radius * 1.08, 0x10b981);
    this.spawnHitRing(x, 0.15, z, radius * 1.24, 0xa7f3d0);
    this.spawnHitRing(x, 0.65, z, radius * 0.82, 0x34d399);
    this.spawnRadialSparks(x, z, 28, 0x10b981, 0xecfdf5);
  }

  public spawnCrackedFloorShatter(x: number, z: number, radius: number): void {
    this.spawnShockwave(x, z, radius * 1.18, 0xf59e0b);
    this.spawnHitRing(x, 0.12, z, radius * 1.35, 0xfde047);
    this.spawnRadialSparks(x, z, 28, 0x78716c, 0xf59e0b);
  }

  public spawnPillarTopple(x: number, z: number, angle: number): void {
    const dirX = Math.sin(angle);
    const dirZ = Math.cos(angle);
    this.spawnShockwave(x + dirX * 1.65, z + dirZ * 1.65, 2.5, 0xf59e0b);
    this.spawnShockwave(x + dirX * 3.25, z + dirZ * 3.25, 2.8, 0xd97706);
    this.spawnHitRing(x + dirX * 2.4, 0.14, z + dirZ * 2.4, 3.4, 0xfef08a);
    this.spawnRadialSparks(x + dirX * 2.2, z + dirZ * 2.2, 30, 0xa8a29e, 0xf59e0b);
  }

  public spawnArmorShred(x: number, z: number): void {
    this.spawnHitRing(x, 0.72, z, 1.9, 0xf97316);
    this.spawnRadialSparks(x, z, 12, 0xf97316, 0xfde047);
  }

  public spawnLightningBolt(x: number, z: number): void {
    const slot = this.lightningBolts.find((b) => !b.active) ?? this.lightningBolts[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.24;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, 4.75, z);
    slot.mesh.scale.set(1.2, 1, 1.2);
    slot.mat.opacity = 0.96;
    this.spawnHitRing(x, 0.08, z, 2.2, 0x38bdf8);
    this.spawnRadialSparks(x, z, 12, 0x7dd3fc, 0xffffff);
  }

  public spawnDashNova(x: number, z: number, radius: number): void {
    this.spawnShockwave(x, z, radius, 0x818cf8);
    this.spawnHitRing(x, 0.12, z, radius * 1.15, 0x38bdf8);
    this.spawnRadialSparks(x, z, 16, 0x818cf8, 0xc7d2fe);
  }

  public spawnBossPhase2Burst(x: number, z: number): void {
    this.spawnShockwave(x, z, 5.2, 0xf97316);
    this.spawnHitRing(x, 0.15, z, 5.8, 0xfacc15);
    this.spawnRadialSparks(x, z, 28, 0xf97316, 0xfef08a);
  }

  public spawnDeathDefianceBurst(x: number, z: number): void {
    this.spawnShockwave(x, z, 4.6, 0xf59e0b);
    this.spawnHitRing(x, 0.15, z, 5.0, 0xfef08a);
    this.spawnRadialSparks(x, z, 24, 0xfbbf24, 0xffffff);
  }

  public spawnEnemyAoEBurst(x: number, z: number, radius: number, colorHex = 0xef4444): void {
    this.spawnShockwave(x, z, radius, colorHex);
    this.spawnHitRing(x, 0.1, z, radius * 1.05, colorHex);
    this.spawnRadialSparks(x, z, 14, colorHex, 0xfde047);
  }

  public spawnRewardBurst(x: number, z: number, colorHex: number): void {
    this.spawnHitRing(x, 0.15, z, 2.8, colorHex);
    this.spawnRadialSparks(x, z, 18, colorHex, 0xffffff);
  }

  private spawnRadialSparks(
    x: number,
    z: number,
    count: number,
    colA: number,
    colB: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 3.2 + Math.random() * 4.8;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.28 + Math.random() * 0.16;
      slot.x = x;
      slot.y = 0.55 + Math.random() * 0.4;
      slot.z = z;
      slot.vx = Math.cos(a) * spd;
      slot.vy = 2.6 + Math.random() * 3.8;
      slot.vz = Math.sin(a) * spd;
      slot.scale = 0.9 + Math.random() * 0.55;
      slot.rotY = Math.random() * Math.PI;
      slot.rotX = Math.random() * Math.PI;
      slot.color.setHex(i % 2 === 0 ? colA : colB);
    }
  }

  public spawnWeaponShiftBurst(
    toWeapon: WeaponId,
    x: number,
    z: number,
    isShiftStrike: boolean,
  ): void {
    const cfg = WEAPON_REGISTRY[toWeapon];
    this.spawnHitRing(x, 0.08, z, isShiftStrike ? 2.5 : 1.55, cfg.themeHex);
    if (isShiftStrike) {
      this.spawnHitRing(x, 0.55, z, 1.9, cfg.accentHex);
    }
    this.spawnRadialSparks(x, z, isShiftStrike ? 14 : 7, cfg.themeHex, cfg.accentHex);
  }

  public spawnSlash(
    weaponId: WeaponId,
    step: 1 | 2 | 3,
    style: SlashStyle,
    isShiftStrike: boolean,
    x: number,
    z: number,
    angle: number,
    range: number,
    aoeForwardOffset?: number,
    aoeRadius?: number,
  ): void {
    const cfg = WEAPON_REGISTRY[weaponId];

    if (style === 'hammer_slam') {
      const offset = aoeForwardOffset ?? 1.5;
      const rad = aoeRadius ?? 2.6;
      const sx = x + Math.sin(angle) * offset;
      const sz = z + Math.cos(angle) * offset;
      this.spawnShockwave(sx, sz, rad * 1.08, 0xf59e0b);
      this.spawnHitRing(sx, 0.09, sz, rad * 1.25, 0xd97706);
      this.spawnRadialSparks(sx, sz, 20, 0xf59e0b, 0xfef08a);
      return;
    }

    if (style === 'dash_sword_thrust') {
      // Piercing forward sapphire lance streak + forward speed ring!
      const fwdX = Math.sin(angle);
      const fwdZ = Math.cos(angle);
      for (const tilt of [-0.28, 0.28] as const) {
        const s = this.allocateSlashSlot();
        s.active = true;
        s.age = 0;
        s.duration = 0.24;
        s.baseAngle = angle;
        s.sweepDir = tilt > 0 ? 1 : -1;
        s.sweepSpan = 0.14;
        s.targetScale = range * 1.05;
        s.scaleRatioX = 0.44;
        s.scaleRatioZ = 1.32;
        s.group.visible = true;
        s.group.position.set(x + fwdX * 0.45, 0.98, z + fwdZ * 0.45);
        s.group.rotation.set(0, angle, tilt);
        s.outerMat.map = this.slashTextures.sword;
        s.outerMat.color.setHex(0xffffff);
        s.innerMat.color.setHex(0xf0f9ff);
        s.outerMat.opacity = 1.0;
        s.innerMat.opacity = 0.98;
        s.group.scale.set(s.targetScale * s.scaleRatioX * 0.76, 1, s.targetScale * s.scaleRatioZ * 0.76);
      }
      this.spawnHitRing(x + fwdX * 1.8, 0.95, z + fwdZ * 1.8, 1.95, 0x38bdf8);
      this.spawnRadialSparks(x + fwdX * 2.2, z + fwdZ * 2.2, 16, 0x38bdf8, 0xf0f9ff);
      return;
    }

    if (style === 'dash_dagger_whirl') {
      // Twin opposing 360-degree emerald cyclone slash arcs!
      for (const dir of [1, -1] as const) {
        const s = this.allocateSlashSlot();
        s.active = true;
        s.age = 0;
        s.duration = 0.25;
        s.baseAngle = angle + (dir === 1 ? 0 : Math.PI);
        s.sweepDir = 1;
        s.sweepSpan = 2.45;
        s.targetScale = (aoeRadius ?? range) * 1.08;
        s.scaleRatioX = 1;
        s.scaleRatioZ = 1;
        s.group.visible = true;
        s.group.position.set(x, 1.0 + dir * 0.16, z);
        s.group.rotation.set(0.14 * dir, s.baseAngle, dir * 0.22);
        s.outerMat.map = this.slashTextures.daggers;
        s.outerMat.color.setHex(0xffffff);
        s.innerMat.color.setHex(0xd1fae5);
        s.outerMat.opacity = 1.0;
        s.innerMat.opacity = 0.96;
        s.group.scale.set(s.targetScale * 0.78, 1, s.targetScale * 0.78);
      }
      this.spawnHitRing(x, 0.22, z, (aoeRadius ?? range) * 1.12, 0x10b981);
      this.spawnRadialSparks(x, z, 18, 0x10b981, 0xa7f3d0);
      return;
    }

    if (style === 'dash_hammer_upper') {
      // Steep vertically-tilted golden-amber rising uppercut arc + shockwave!
      const fwdX = Math.sin(angle);
      const fwdZ = Math.cos(angle);
      const s = this.allocateSlashSlot();
      s.active = true;
      s.age = 0;
      s.duration = 0.30;
      s.baseAngle = angle;
      s.sweepDir = -1;
      s.sweepSpan = 0.58;
      s.targetScale = range * 1.18;
      s.scaleRatioX = 0.92;
      s.scaleRatioZ = 1.12;
      s.group.visible = true;
      s.group.position.set(x + fwdX * 0.45, 1.24, z + fwdZ * 0.45);
      s.group.rotation.set(-0.28, angle, Math.PI * 0.40);
      s.outerMat.map = this.slashTextures.hammer;
      s.outerMat.color.setHex(0xffffff);
      s.innerMat.color.setHex(0xfef08a);
      s.outerMat.opacity = 1.0;
      s.innerMat.opacity = 0.98;
      s.group.scale.set(s.targetScale * s.scaleRatioX * 0.76, 1, s.targetScale * s.scaleRatioZ * 0.76);

      this.spawnShockwave(x + fwdX * 1.45, z + fwdZ * 1.45, 2.35, 0xf59e0b);
      this.spawnRadialSparks(x + fwdX * 1.6, z + fwdZ * 1.6, 20, 0xf59e0b, 0xfef08a);
      return;
    }

    if (style === 'dagger_pierce_x') {
      for (const dir of [1, -1] as const) {
        const s = this.allocateSlashSlot();
        s.active = true;
        s.age = 0;
        s.duration = 0.24;
        s.baseAngle = angle;
        s.sweepDir = dir;
        s.sweepSpan = 0.65;
        s.targetScale = range * 1.15;
        s.scaleRatioX = 1;
        s.scaleRatioZ = 1;
        s.group.visible = true;
        s.group.position.set(x + Math.sin(angle) * 0.55, 1.0 + dir * 0.08, z + Math.cos(angle) * 0.55);
        s.group.rotation.set(0.12 * dir, angle, dir * 0.52);
        s.outerMat.map = this.slashTextures.daggers;
        s.outerMat.color.setHex(0xffffff);
        s.innerMat.color.setHex(0xd1fae5);
        s.outerMat.opacity = 1.0;
        s.innerMat.opacity = 0.96;
        s.group.scale.set(s.targetScale * 0.78, 1, s.targetScale * 0.78);
      }
      this.spawnHitRing(x + Math.sin(angle) * 1.2, 0.14, z + Math.cos(angle) * 1.2, 2.1, 0x10b981);
      return;
    }

    if (style === 'dagger_twin' || (weaponId === 'daggers' && isShiftStrike)) {
      for (const dir of [1, -1] as const) {
        const s = this.allocateSlashSlot();
        s.active = true;
        s.age = 0;
        s.duration = isShiftStrike ? 0.22 : 0.16;
        s.baseAngle = angle;
        s.sweepDir = dir;
        s.sweepSpan = 0.52;
        s.targetScale = range * (isShiftStrike ? 1.08 : 0.96);
        s.scaleRatioX = 1;
        s.scaleRatioZ = 1;
        s.group.visible = true;
        s.group.position.set(x, 0.96 + dir * 0.08, z);
        s.group.rotation.set(0, angle, dir * 0.28);
        s.outerMat.map = this.slashTextures.daggers;
        s.outerMat.color.setHex(0xffffff);
        s.innerMat.color.setHex(0xecfdf5);
        s.outerMat.opacity = 0.96;
        s.innerMat.opacity = 0.92;
        s.group.scale.set(s.targetScale * 0.72, 1, s.targetScale * 0.72);
      }
      return;
    }

    const slot = this.allocateSlashSlot();
    slot.active = true;
    slot.age = 0;
    slot.baseAngle = angle;
    slot.scaleRatioX = 1;
    slot.scaleRatioZ = 1;
    slot.group.visible = true;
    slot.outerMat.map = this.slashTextures[weaponId];
    slot.outerMat.color.setHex(0xffffff);
    slot.innerMat.color.setHex(cfg.accentHex);

    if (style === 'dagger_spin') {
      slot.duration = 0.22;
      slot.sweepDir = 1;
      slot.sweepSpan = 1.45;
      slot.targetScale = range * 1.04;
      slot.group.position.set(x, 0.98, z);
      slot.group.rotation.set(0, angle, 0.08);
    } else if (style === 'dagger_thrust') {
      slot.duration = 0.16;
      slot.sweepDir = -1;
      slot.sweepSpan = 0.25;
      slot.targetScale = range * 1.02;
      slot.group.position.set(x, 1.0, z);
      slot.group.rotation.set(0, angle, -0.18);
    } else if (style === 'hammer_sweep' || style === 'hammer_upper') {
      slot.duration = 0.28;
      slot.sweepDir = style === 'hammer_upper' ? -1 : 1;
      slot.sweepSpan = 0.55;
      slot.targetScale = range * 1.06;
      slot.group.position.set(x, 1.05, z);
      slot.group.rotation.set(0, angle, style === 'hammer_upper' ? 0.24 : -0.14);
    } else if (style === 'backhand') {
      slot.duration = 0.25;
      slot.sweepDir = -1;
      slot.sweepSpan = 0.50;
      slot.targetScale = range * (weaponId === 'sword' ? 1.28 : 1.03);
      slot.group.position.set(x, 1.04, z);
      slot.group.rotation.set(0, angle, 0.22);
    } else if (style === 'finisher') {
      slot.duration = weaponId === 'sword' ? 0.34 : 0.30;
      slot.sweepDir = 1;
      slot.sweepSpan = weaponId === 'sword' ? 0.62 : 0.52;
      slot.targetScale = range * (weaponId === 'sword' ? 1.38 : 1.12);
      slot.group.position.set(x, 1.12, z);
      slot.group.rotation.set(0, angle, -0.05);
      this.spawnHitRing(
        x + Math.sin(angle) * 1.45,
        0.08,
        z + Math.cos(angle) * 1.45,
        weaponId === 'sword' ? 3.1 : 2.4,
        cfg.themeHex,
      );
    } else {
      slot.duration = weaponId === 'sword' ? 0.24 : 0.22;
      slot.sweepDir = 1;
      slot.sweepSpan = weaponId === 'sword' ? 0.48 : 0.44;
      slot.targetScale = range * (weaponId === 'sword' ? 1.22 : 0.98);
      slot.group.position.set(x, 1.02, z);
      slot.group.rotation.set(0, angle, -0.10);
    }

    slot.outerMat.opacity = 0.98;
    slot.innerMat.opacity = 0.95;
    slot.group.scale.set(slot.targetScale * 0.76, 1, slot.targetScale * 0.76);

    // Grand Celestial Longsword secondary soaring echo arc & sapphire sparks
    if (weaponId === 'sword' && (step >= 2 || isShiftStrike || style === 'finisher')) {
      const echo = this.allocateSlashSlot();
      echo.active = true;
      echo.age = 0;
      echo.duration = style === 'finisher' || isShiftStrike ? 0.32 : 0.24;
      echo.baseAngle = angle;
      echo.sweepDir = slot.sweepDir;
      echo.sweepSpan = slot.sweepSpan * 1.08;
      echo.targetScale = slot.targetScale * 1.14;
      echo.scaleRatioX = 1;
      echo.scaleRatioZ = 1;
      echo.group.visible = true;
      echo.group.position.set(x, 1.24, z);
      echo.group.rotation.set(0.08, angle, style === 'backhand' ? -0.26 : 0.26);
      echo.outerMat.map = this.slashTextures.sword;
      echo.outerMat.color.setHex(0xe0f2fe);
      echo.innerMat.color.setHex(0xffffff);
      echo.outerMat.opacity = 0.88;
      echo.innerMat.opacity = 0.94;
      echo.group.scale.set(echo.targetScale * 0.78, 1, echo.targetScale * 0.78);

      if (style === 'finisher' || isShiftStrike) {
        this.spawnRadialSparks(
          x + Math.sin(angle) * 1.4,
          z + Math.cos(angle) * 1.4,
          16,
          0x38bdf8,
          0xf0f9ff,
        );
      }
    }
  }

  private spawnShockwave(x: number, z: number, maxScale: number, ringHex = 0xf59e0b): void {
    const slot = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.38;
    slot.maxScale = maxScale;
    slot.group.visible = true;
    slot.group.position.set(x, 0.045, z);
    slot.group.scale.setScalar(0.35);
    slot.ringMat.color.setHex(ringHex);
    slot.fillMat.opacity = 0.88;
    slot.ringMat.opacity = 0.96;
  }

  public spawnHitBurst(
    weaponId: WeaponId,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    isHeavy: boolean,
  ): void {
    const cfg = WEAPON_REGISTRY[weaponId];
    const count = isHeavy ? 20 : 10;
    const speedBase = isHeavy ? 8.5 : 5.6;

    // Blazing 3D Hit Flash Starburst right at impact point!
    this.spawnHitFlash(x, 1.12, z, 0xffffff, isHeavy ? 2.85 : 1.85, isHeavy ? 0.16 : 0.12);
    if (isHeavy) {
      this.spawnHitFlash(x, 1.12, z, cfg.accentHex, 3.4, 0.18, Math.PI / 4);
    } else {
      this.spawnHitFlash(x, 1.12, z, cfg.themeHex, 2.15, 0.13, Math.PI / 4);
    }

    this.spawnHitRing(x, 1.05, z, isHeavy ? 1.85 : 1.15, cfg.themeHex);

    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;

      const spread = (Math.random() - 0.5) * 2.1;
      const baseAngle = Math.atan2(dirX, dirZ) + spread;
      const spd = speedBase * (0.45 + Math.random() * 0.85);

      slot.active = true;
      slot.age = 0;
      slot.life = (isHeavy ? 0.34 : 0.24) + Math.random() * 0.14;
      slot.x = x + (Math.random() - 0.5) * 0.25;
      slot.y = 0.85 + Math.random() * 0.45;
      slot.z = z + (Math.random() - 0.5) * 0.25;
      slot.vx = Math.sin(baseAngle) * spd;
      slot.vy = 2.4 + Math.random() * (isHeavy ? 4.8 : 3.0);
      slot.vz = Math.cos(baseAngle) * spd;
      slot.scale = (isHeavy ? 1.25 : 0.85) * (0.65 + Math.random() * 0.65);
      slot.rotY = Math.random() * Math.PI * 2;
      slot.rotX = Math.random() * Math.PI * 2;

      const roll = Math.random();
      if (roll < 0.52) {
        slot.color.setHex(cfg.themeHex);
      } else if (roll < 0.84) {
        slot.color.setHex(cfg.accentHex);
      } else {
        slot.color.setHex(0xffffff);
      }
    }
  }

  public spawnKoBurst(x: number, z: number, isBoss = false): void {
    this.spawnHitFlash(x, 1.18, z, 0xffffff, isBoss ? 5.2 : 3.1, isBoss ? 0.24 : 0.17);
    this.spawnHitFlash(x, 1.18, z, 0xfef08a, isBoss ? 6.0 : 3.6, isBoss ? 0.26 : 0.19, Math.PI / 4);
    this.spawnHitRing(x, 0.2, z, isBoss ? 4.5 : 2.2, isBoss ? 0xfacc15 : 0xf59e0b);
    this.spawnRadialSparks(x, z, isBoss ? 32 : 16, 0xf59e0b, 0xfef08a);
  }

  private spawnHitFlash(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    scale: number,
    duration: number,
    rotOffset = 0,
  ): void {
    const slot = this.hitFlashes.find((f) => !f.active) ?? this.hitFlashes[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.baseScale = scale;
    slot.baseRotation = (Math.random() - 0.5) * 0.55 + rotOffset;
    slot.sprite.visible = true;
    slot.sprite.position.set(x, y, z);
    slot.sprite.scale.set(scale * 1.15, scale * 1.15, 1);
    slot.mat.color.setHex(colorHex);
    slot.mat.rotation = slot.baseRotation;
    slot.mat.opacity = 1.0;
  }

  public spawnDashAfterimage(weaponId: WeaponId, x: number, z: number, facingAngle: number): void {
    const slot = this.afterimages.find((a) => !a.active) ?? this.afterimages[0];
    const cfg = WEAPON_REGISTRY[weaponId];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.28;
    slot.group.visible = true;
    slot.group.position.set(x, 0, z);
    slot.group.rotation.y = facingAngle;
    slot.group.scale.set(0.98, 0.98, 1.15);
    slot.mat.color.setHex(cfg.themeHex);
    slot.mat.opacity = 0.74;
  }

  private spawnHitRing(x: number, y: number, z: number, maxScale: number, colorHex: number): void {
    const slot = this.hitRings.find((r) => !r.active) ?? this.hitRings[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.2;
    slot.maxScale = maxScale;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(0.3);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.88;
  }

  public updateAimIndicator(
    worldX: number,
    worldZ: number,
    weaponId: WeaponId,
    visible: boolean,
    elapsed: number,
  ): void {
    this.aimGroup.visible = visible;
    if (!visible) return;
    const cfg = WEAPON_REGISTRY[weaponId];
    this.aimOuterMat.color.setHex(cfg.themeHex);
    this.aimDotMat.color.setHex(cfg.accentHex);
    this.aimGroup.position.set(worldX, 0.035, worldZ);
    const pulse = 1 + Math.sin(elapsed * 6) * 0.06;
    this.aimOuterRing.scale.setScalar(pulse);
  }

  public update(dt: number): void {
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.duration;
      if (t >= 1) {
        s.active = false;
        s.group.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      const scale = s.targetScale * (0.76 + 0.34 * easeOut);
      s.group.scale.set(scale * s.scaleRatioX, 1, scale * s.scaleRatioZ);
      const sweepOffset = THREE.MathUtils.lerp(-s.sweepSpan, s.sweepSpan, easeOut) * s.sweepDir;
      s.group.rotation.y = s.baseAngle + sweepOffset;

      const fade = 1 - Math.pow(t, 1.65);
      s.outerMat.opacity = 0.94 * fade;
      s.innerMat.opacity = 0.92 * Math.pow(fade, 1.3);
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        sw.active = false;
        sw.group.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      const curScale = THREE.MathUtils.lerp(0.35, sw.maxScale, easeOut);
      sw.group.scale.setScalar(curScale);
      const fade = 1 - Math.pow(t, 1.45);
      sw.fillMat.opacity = 0.86 * fade;
      sw.ringMat.opacity = 0.95 * (1 - t);
    }

    for (let i = 0; i < this.hitRings.length; i++) {
      const r = this.hitRings[i];
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.28 + easeOut * r.maxScale);
      r.mat.opacity = 0.85 * (1 - t);
    }

    for (let i = 0; i < this.hitFlashes.length; i++) {
      const f = this.hitFlashes[i];
      if (!f.active) continue;
      f.age += dt;
      const t = f.age / f.duration;
      if (t >= 1) {
        f.active = false;
        f.sprite.visible = false;
        continue;
      }
      // Instant blinding pop on frame 0, rapid crisp snap-shrink fade
      const s = f.baseScale * (t < 0.25 ? 1.0 + (t / 0.25) * 0.22 : 1.22 * (1 - (t - 0.25) * 0.85));
      f.sprite.scale.set(s, s, 1);
      f.mat.rotation = f.baseRotation + t * 0.35;
      f.mat.opacity = t < 0.32 ? 1.0 : Math.pow(1 - (t - 0.32) / 0.68, 1.5);
    }

    for (let i = 0; i < this.lightningBolts.length; i++) {
      const b = this.lightningBolts[i];
      if (!b.active) continue;
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      b.mat.opacity = 0.95 * (1 - t);
      const s = 1.25 * (1 - t * 0.55);
      b.mesh.scale.set(s, 1, s);
    }

    let anyParticleUpdated = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleUpdated = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this._dummyObj.scale.set(0, 0, 0);
        this._dummyObj.updateMatrix();
        this.particleMesh.setMatrixAt(i, this._dummyObj.matrix);
        continue;
      }
      const t = p.age / p.life;
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.06, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vx *= Math.exp(-3.5 * dt);
      p.vz *= Math.exp(-3.5 * dt);

      const s = p.scale * (1 - t * 0.85);
      this._dummyObj.position.set(p.x, p.y, p.z);
      this._dummyObj.rotation.set(p.rotX + p.age * 7, p.rotY + p.age * 9, 0);
      this._dummyObj.scale.set(s * 0.7, s * 1.45, s * 0.7);
      this._dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummyObj.matrix);
      this._color.copy(p.color);
      this.particleMesh.setColorAt(i, this._color);
    }
    if (anyParticleUpdated) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    for (let i = 0; i < this.afterimages.length; i++) {
      const a = this.afterimages[i];
      if (!a.active) continue;
      a.age += dt;
      const t = a.age / a.duration;
      if (t >= 1) {
        a.active = false;
        a.group.visible = false;
        continue;
      }
      const fade = 1 - t;
      a.mat.opacity = 0.72 * fade * fade;
      const shrink = 1 - t * 0.14;
      a.group.scale.set(0.95 * shrink, 0.96 * shrink, 1.12 * shrink);
    }
  }

  public clearAll(): void {
    for (const s of this.slashes) {
      s.active = false;
      s.group.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.group.visible = false;
    }
    for (const r of this.hitRings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const f of this.hitFlashes) {
      f.active = false;
      f.sprite.visible = false;
    }
    for (const b of this.lightningBolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const a of this.afterimages) {
      a.active = false;
      a.group.visible = false;
    }
    for (const tg of this.telegraphs) {
      tg.group.visible = false;
    }
    for (const pr of this.projectileSlots) {
      pr.group.visible = false;
    }
    for (const pw of this.playerWaveSlots) {
      pw.group.visible = false;
    }
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.particleMesh.setMatrixAt(i, zeroMat);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTexs) t.dispose();
  }
}
