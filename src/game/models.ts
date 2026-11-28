import * as THREE from 'three';
import {
  ARENA_DEPTH,
  ARENA_HALF_D,
  ARENA_HALF_W,
  ARENA_PILLARS,
  ARENA_WIDTH,
  BIOME_CONFIGS,
  DOOR_POSITIONS,
  ENEMY_HIT_FLASH_DURATION,
  ENEMY_KO_ANIM_DURATION,
  REWARD_ORB_POS,
  SHOP_FOUNTAIN_POS,
  SHOP_PEDESTAL_POSITIONS,
  WEAPON_REGISTRY,
} from './constants';
import type { ArenaTextures } from './textures';
import {
  type BiomeId,
  type CircleObstacle,
  type EnemySimState,
  type PlayerSimState,
  PlayerState,
  type RunSimState,
} from './types';

export interface PlayerRig {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  capePivot: THREE.Group;
  swordPivot: THREE.Group;
  swordEdgeMat: THREE.MeshStandardMaterial;
  invulnRing: THREE.Mesh;
  updatePose: (player: PlayerSimState, elapsed: number) => void;
}

export interface EnemyRig {
  id: string;
  root: THREE.Group;
  updateVisual: (enemy: EnemySimState, elapsed: number) => void;
  dispose: () => void;
}

interface DoorVisualSlot {
  group: THREE.Group;
  barsGroup: THREE.Group;
  portalMesh: THREE.Mesh;
  portalMat: THREE.MeshBasicMaterial;
  emblemMesh: THREE.Mesh;
  emblemMat: THREE.MeshStandardMaterial;
}

interface ShopPedestalSlot {
  group: THREE.Group;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

interface StagePropVisualSlot {
  group: THREE.Group;
  baseShadow: THREE.Mesh;
  rockGroup: THREE.Group;
  rockMat: THREE.MeshStandardMaterial;
  rockFissureMat: THREE.MeshStandardMaterial;
  crystalGroup: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
  crystalRingMat: THREE.MeshBasicMaterial;
  switchGroup: THREE.Group;
  switchCrystal: THREE.Mesh;
  switchCrystalMat: THREE.MeshStandardMaterial;
  switchRingMat: THREE.MeshBasicMaterial;
  // New weapon gimmicks
  hangingGroup: THREE.Group;
  hangingRope: THREE.Mesh;
  hangingRopeGem: THREE.Mesh;
  hangingBlock: THREE.Group;
  hangingTargetRingMat: THREE.MeshBasicMaterial;
  timedPlateGroup: THREE.Group;
  timedPlateProgressRing: THREE.Mesh;
  timedPlateRingMat: THREE.MeshBasicMaterial;
  timedPlateOrbMats: THREE.MeshStandardMaterial[];
  timedPlateCrystal: THREE.Mesh;
  timedPlateCrystalMat: THREE.MeshStandardMaterial;
  crackedFloorGroup: THREE.Group;
  crackedIntactGroup: THREE.Group;
  crackedPitGroup: THREE.Group;
  crackedFissureMat: THREE.MeshStandardMaterial;
  pillarGroup: THREE.Group;
  pillarPivot: THREE.Group;
  pillarTiltGroup: THREE.Group;
  pillarShaftMat: THREE.MeshStandardMaterial;
  pillarBandMat: THREE.MeshStandardMaterial;
}

interface FloorHazardVisualSlot {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fillMesh: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  spikesGroup: THREE.Group;
  spikeMat: THREE.MeshStandardMaterial;
}

export interface BiomeArenaHandle {
  group: THREE.Group;
  crystals: THREE.Mesh[];
  applyBiome: (biomeId: BiomeId, coverObstacles: CircleObstacle[], isShop: boolean) => void;
  updateDynamicProps: (run: RunSimState, elapsed: number) => void;
}

/**
 * Builds the vibrant stylized cartoon fantasy protagonist with distinct
 * Head, Torso, Arms, Legs, Cape, and pre-mounted 3-weapon arsenal.
 * Pivoted strictly at bottom-center (y = 0).
 */
export function createPlayerRig(contactShadowTex: THREE.CanvasTexture): PlayerRig {
  const root = new THREE.Group();

  const shadowGeo = new THREE.CircleGeometry(0.72, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  const invulnGeo = new THREE.RingGeometry(0.56, 0.74, 28);
  const invulnMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const invulnRing = new THREE.Mesh(invulnGeo, invulnMat);
  invulnRing.rotation.x = -Math.PI / 2;
  invulnRing.position.y = 0.032;
  root.add(invulnRing);

  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0x1e56a0,
    roughness: 0.62,
    metalness: 0.08,
  });
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0xd94841,
    roughness: 0.74,
    metalness: 0.02,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.28,
    metalness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0b43b,
    roughness: 0.25,
    metalness: 0.85,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf7cfa9,
    roughness: 0.68,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.1,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x473326,
    roughness: 0.78,
    metalness: 0.05,
  });
  const bladeCoreMat = new THREE.MeshStandardMaterial({
    color: 0xe2eefc,
    roughness: 0.18,
    metalness: 0.88,
  });
  const swordEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.4,
  });

  const hurtFlashMats = [tunicMat, cloakMat, armorMat, skinMat];

  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, 0.58, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 6, 10), leatherMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.30), armorMat);
    boot.position.set(0, -0.44, 0.04);
    boot.castShadow = true;
    hip.add(boot);

    const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.06, 0.24), goldMat);
    bootTrim.position.set(0, -0.34, 0.01);
    hip.add(bootTrim);

    return hip;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  bodyRoot.add(leftLegPivot, rightLegPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.60, 0);
  bodyRoot.add(torsoPivot);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.16, 12), leatherMat);
  belt.position.y = 0.06;
  belt.castShadow = true;
  torsoPivot.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), goldMat);
  beltBuckle.position.set(0, 0.06, 0.25);
  torsoPivot.add(beltBuckle);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.56, 12), tunicMat);
  chest.position.y = 0.40;
  chest.castShadow = true;
  torsoPivot.add(chest);

  const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.34), armorMat);
  breastplate.position.set(0, 0.44, 0.06);
  breastplate.castShadow = true;
  torsoPivot.add(breastplate);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.075, 8, 16), cloakMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.70;
  collar.castShadow = true;
  torsoPivot.add(collar);

  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.66, -0.18);
  torsoPivot.add(capePivot);

  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.26, 0);
  capeShape.lineTo(0.26, 0);
  capeShape.lineTo(0.38, -0.78);
  capeShape.lineTo(0, -0.88);
  capeShape.lineTo(-0.38, -0.78);
  capeShape.closePath();

  const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  const capeMesh = new THREE.Mesh(capeGeo, cloakMat);
  capeMesh.position.z = -0.04;
  capeMesh.rotation.x = 0.18;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.74, 0);
  torsoPivot.add(headPivot);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), skinMat);
  headSphere.position.y = 0.24;
  headSphere.castShadow = true;
  headPivot.add(headSphere);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.position.set(0, 0.26, -0.02);
  hairCap.castShadow = true;
  headPivot.add(hairCap);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), hairMat);
  crest.position.set(0, 0.44, -0.18);
  crest.rotation.x = -0.85;
  headPivot.add(crest);

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 8, 20), goldMat);
  headband.rotation.x = Math.PI / 2 + 0.14;
  headband.position.set(0, 0.30, 0.01);
  headPivot.add(headband);

  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.095, 0.24, 0.235);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.095, 0.24, 0.235);
  headPivot.add(leftEye, rightEye);

  const buildArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.38, 0.60, 0);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), armorMat);
    pauldron.scale.set(1.1, 0.85, 1.0);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 14), goldMat);
    pauldronTrim.rotation.y = Math.PI / 2;
    shoulder.add(pauldronTrim);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 8), tunicMat);
    upperArm.position.y = -0.20;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.22, 10), armorMat);
    gauntlet.position.y = -0.42;
    gauntlet.castShadow = true;
    shoulder.add(gauntlet);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), leatherMat);
    hand.position.y = -0.55;
    shoulder.add(hand);

    return shoulder;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  torsoPivot.add(leftArmPivot, rightArmPivot);

  const rightWeaponPivot = new THREE.Group();
  rightWeaponPivot.position.set(0, -0.54, 0.06);
  rightWeaponPivot.rotation.x = Math.PI / 2;
  rightArmPivot.add(rightWeaponPivot);

  const leftWeaponPivot = new THREE.Group();
  leftWeaponPivot.position.set(0, -0.54, 0.06);
  leftWeaponPivot.rotation.x = Math.PI / 2;
  leftArmPivot.add(leftWeaponPivot);

  // 1) ASTRAL LONGSWORD
  const swordGroup = new THREE.Group();
  rightWeaponPivot.add(swordGroup);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.30, 8), leatherMat);
  grip.position.y = -0.05;
  swordGroup.add(grip);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
  pommel.position.y = -0.22;
  swordGroup.add(pommel);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.10), goldMat);
  guard.position.y = 0.12;
  guard.castShadow = true;
  swordGroup.add(guard);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.075, 0);
  bladeShape.lineTo(0.075, 0);
  bladeShape.lineTo(0.095, 1.05);
  bladeShape.lineTo(0, 1.32);
  bladeShape.lineTo(-0.095, 1.05);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.015);

  const blade = new THREE.Mesh(bladeGeo, bladeCoreMat);
  blade.position.y = 0.15;
  blade.castShadow = true;
  swordGroup.add(blade);

  const runeCore = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.92, 0.058), swordEdgeMat);
  runeCore.position.y = 0.68;
  swordGroup.add(runeCore);

  // 2) GALE TWIN DAGGERS
  const daggerEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x059669,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.45,
  });
  const daggerBladeShape = new THREE.Shape();
  daggerBladeShape.moveTo(-0.045, 0);
  daggerBladeShape.lineTo(0.055, 0);
  daggerBladeShape.quadraticCurveTo(0.11, 0.34, 0.01, 0.76);
  daggerBladeShape.quadraticCurveTo(-0.06, 0.36, -0.045, 0);
  daggerBladeShape.closePath();
  const daggerBladeGeo = new THREE.ExtrudeGeometry(daggerBladeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  daggerBladeGeo.translate(0, 0, -0.011);

  const buildDaggerMesh = (): THREE.Group => {
    const g = new THREE.Group();
    const dGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.22, 8), leatherMat);
    dGrip.position.y = -0.03;
    g.add(dGrip);

    const dGuard = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.075), armorMat);
    dGuard.position.y = 0.09;
    g.add(dGuard);

    const dBlade = new THREE.Mesh(daggerBladeGeo, bladeCoreMat);
    dBlade.position.y = 0.11;
    dBlade.castShadow = true;
    g.add(dBlade);

    const dGlow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.50, 0.042), daggerEdgeMat);
    dGlow.position.set(0.015, 0.40, 0);
    g.add(dGlow);
    return g;
  };

  const rightDaggerGroup = buildDaggerMesh();
  const leftDaggerGroup = buildDaggerMesh();
  leftDaggerGroup.scale.x = -1;
  rightDaggerGroup.visible = false;
  leftDaggerGroup.visible = false;
  rightWeaponPivot.add(rightDaggerGroup);
  leftWeaponPivot.add(leftDaggerGroup);

  // 3) SOLAR GREATHAMMER
  const hammerGroup = new THREE.Group();
  hammerGroup.visible = false;
  rightWeaponPivot.add(hammerGroup);

  const hammerRuneMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.55,
  });
  const hammerHeadMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.82,
  });

  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 1.52, 10), leatherMat);
  haft.position.y = 0.52;
  haft.castShadow = true;
  hammerGroup.add(haft);

  const haftCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.18, 10), goldMat);
  haftCollar.position.y = 1.02;
  hammerGroup.add(haftCollar);

  const haftPommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat);
  haftPommel.position.y = -0.25;
  hammerGroup.add(haftPommel);

  const headMain = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.46), hammerHeadMat);
  headMain.position.y = 1.24;
  headMain.castShadow = true;
  hammerGroup.add(headMain);

  for (const side of [-1, 1] as const) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.49, 0.50), goldMat);
    face.position.set(side * 0.38, 1.24, 0);
    face.castShadow = true;
    hammerGroup.add(face);
  }
  const solarCore = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.24), hammerRuneMat);
  solarCore.position.y = 1.24;
  hammerGroup.add(solarCore);

  const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), goldMat);
  crownSpike.position.y = 1.56;
  hammerGroup.add(crownSpike);

  const updatePose = (player: PlayerSimState, elapsed: number): void => {
    root.position.set(player.x, 0, player.z);
    root.rotation.y = player.facingAngle;

    const wId = player.weaponId;
    swordGroup.visible = wId === 'sword';
    rightDaggerGroup.visible = wId === 'daggers';
    leftDaggerGroup.visible = wId === 'daggers';
    hammerGroup.visible = wId === 'hammer';

    // Crisp white-to-crimson player hurt hit flash feedback
    const hurtRatio = player.hurtFlashTimer > 0 ? Math.min(1, player.hurtFlashTimer / 0.22) : 0;
    for (let i = 0; i < hurtFlashMats.length; i++) {
      if (hurtRatio > 0.52) {
        hurtFlashMats[i].emissive.setHex(0xffffff);
        hurtFlashMats[i].emissiveIntensity = 2.6;
      } else if (hurtRatio > 0) {
        hurtFlashMats[i].emissive.setHex(0xef4444);
        hurtFlashMats[i].emissiveIntensity = (hurtRatio / 0.52) * 1.9;
      } else {
        hurtFlashMats[i].emissive.setHex(0x000000);
        hurtFlashMats[i].emissiveIntensity = 0;
      }
    }

    bodyRoot.position.set(0, 0, 0);
    bodyRoot.rotation.set(0, 0, 0);
    bodyRoot.scale.set(1, 1, 1);
    torsoPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    leftArmPivot.rotation.set(0, 0, 0);
    rightArmPivot.rotation.set(0, 0, 0);
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);
    rightWeaponPivot.rotation.set(Math.PI / 2, 0, 0);
    leftWeaponPivot.rotation.set(Math.PI / 2, 0, 0);

    const weaponCfg = WEAPON_REGISTRY[wId];
    const invulnMatRef = invulnRing.material as THREE.MeshBasicMaterial;
    invulnMatRef.color.setHex(weaponCfg.themeHex);
    invulnMatRef.opacity = player.invulnerableTimer > 0 ? 0.78 : 0;
    invulnRing.scale.setScalar(1 + Math.sin(elapsed * 26) * 0.06);

    swordEdgeMat.emissiveIntensity = 0.55;
    daggerEdgeMat.emissiveIntensity = 0.75;
    hammerRuneMat.emissiveIntensity = 0.85;

    const speedRatio = player.moveSpeedRatio;
    const stride = Math.sin(player.walkCycle) * 0.72 * speedRatio;
    const bob = Math.abs(Math.cos(player.walkCycle)) * 0.075 * speedRatio;

    if (player.state === PlayerState.Idle || player.state === PlayerState.Move) {
      const idleBreath = Math.sin(elapsed * 3.1) * 0.025;
      bodyRoot.position.y = bob + idleBreath * (1 - speedRatio);
      leftLegPivot.rotation.x = stride;
      rightLegPivot.rotation.x = -stride;

      if (speedRatio > 0.05) {
        const moveAngle = Math.atan2(player.vx, player.vz);
        const relAngle = moveAngle - player.facingAngle;
        torsoPivot.rotation.x = Math.cos(relAngle) * 0.16 * speedRatio;
        torsoPivot.rotation.z = -Math.sin(relAngle) * 0.14 * speedRatio;
      }

      if (wId === 'daggers') {
        torsoPivot.rotation.x += 0.16;
        rightArmPivot.rotation.set(-0.65 - stride * 0.4, -0.35, -0.45);
        leftArmPivot.rotation.set(-0.65 + stride * 0.4, 0.35, 0.45);
        rightWeaponPivot.rotation.set(Math.PI * 0.56, 0, -0.35);
        leftWeaponPivot.rotation.set(Math.PI * 0.56, 0, 0.35);
      } else if (wId === 'hammer') {
        rightArmPivot.rotation.set(-0.95 - stride * 0.2, -0.35, -0.45);
        leftArmPivot.rotation.set(-0.55 + stride * 0.2, 0.55, 0.35);
        rightWeaponPivot.rotation.set(Math.PI * 0.18, 0, -0.42);
      } else {
        rightArmPivot.rotation.set(-0.45 - stride * 0.35, -0.25, -0.25);
        leftArmPivot.rotation.set(0.25 + stride * 0.45, 0.2, 0.25);
        rightWeaponPivot.rotation.set(Math.PI * 0.38, 0.1, -0.18);
      }

      capePivot.rotation.x = 0.18 + speedRatio * 0.55 + Math.sin(elapsed * 5) * 0.06;
      return;
    }

    if (player.state === PlayerState.Dodge) {
      bodyRoot.position.y = 0.14;
      bodyRoot.scale.set(0.92, 0.94, 1.18);
      torsoPivot.rotation.x = 0.52;
      headPivot.rotation.x = -0.35;
      leftLegPivot.rotation.x = 0.75;
      rightLegPivot.rotation.x = -0.85;
      leftArmPivot.rotation.set(0.95, 0, 0.45);
      rightArmPivot.rotation.set(1.05, 0, -0.45);
      rightWeaponPivot.rotation.set(Math.PI * 0.8, 0, 0);
      leftWeaponPivot.rotation.set(Math.PI * 0.8, 0, 0);
      capePivot.rotation.x = 1.25;
      swordEdgeMat.emissiveIntensity = 1.6;
      daggerEdgeMat.emissiveIntensity = 1.8;
      hammerRuneMat.emissiveIntensity = 1.8;
      return;
    }

    if (player.state === PlayerState.Attack) {
      const cfg = player.isShiftAttack
        ? weaponCfg.shiftStrike
        : player.isDashAttack
          ? weaponCfg.dashStrike
          : weaponCfg.steps[player.activeAttackStep - 1];
      const total = cfg.windupDuration + cfg.activeDuration + cfg.recoveryDuration;
      const t = Math.min(1, player.attackTimer / total);
      const windupT = Math.min(1, player.attackTimer / Math.max(0.001, cfg.windupDuration));
      const activeT = Math.max(
        0,
        Math.min(1, (player.attackTimer - cfg.windupDuration) / Math.max(0.001, cfg.activeDuration)),
      );
      const recT = Math.max(
        0,
        Math.min(
          1,
          (player.attackTimer - cfg.windupDuration - cfg.activeDuration) /
            Math.max(0.001, cfg.recoveryDuration),
        ),
      );

      const swingEase = 1 - Math.pow(1 - activeT, 3);
      const recoverEase = 1 - Math.pow(1 - recT, 2);

      leftLegPivot.rotation.x = -0.25 + stride * 0.35;
      rightLegPivot.rotation.x = 0.35 - stride * 0.35;
      capePivot.rotation.x = 0.55 + (1 - t) * 0.4;

      if (wId === 'daggers') {
        daggerEdgeMat.emissiveIntensity = player.isShiftAttack ? 2.8 : 2.0;
        if (cfg.slashStyle === 'dagger_twin') {
          const crossYaw =
            player.attackPhase === 'windup'
              ? THREE.MathUtils.lerp(0, -0.9, windupT)
              : player.attackPhase === 'active'
                ? THREE.MathUtils.lerp(-0.9, 1.15, swingEase)
                : THREE.MathUtils.lerp(1.15, 0.1, recoverEase);
          torsoPivot.rotation.set(0.24, crossYaw * 0.45, 0);
          rightArmPivot.rotation.set(-1.25, crossYaw, -0.9);
          leftArmPivot.rotation.set(-1.25, -crossYaw, 0.9);
          rightWeaponPivot.rotation.set(Math.PI * 0.55, 0, -0.45);
          leftWeaponPivot.rotation.set(Math.PI * 0.55, 0, 0.45);
        } else if (cfg.slashStyle === 'dagger_thrust') {
          const thrust =
            player.attackPhase === 'windup'
              ? -0.4 * windupT
              : player.attackPhase === 'active'
                ? THREE.MathUtils.lerp(-0.4, 1.0, swingEase)
                : THREE.MathUtils.lerp(1.0, 0, recoverEase);
          bodyRoot.scale.set(0.94, 0.96, 1 + thrust * 0.16);
          torsoPivot.rotation.set(0.35 * Math.max(0, thrust), 0, 0);
          rightArmPivot.rotation.set(-1.45 * Math.max(0.2, thrust), -0.15, -0.2);
          leftArmPivot.rotation.set(-1.45 * Math.max(0.2, thrust), 0.15, 0.2);
        } else if (cfg.slashStyle === 'dagger_pierce_x') {
          // Piercing assassin dash X-slash: low forward crouch -> razor-wide crossed twin daggers
          daggerEdgeMat.emissiveIntensity = 3.1;
          if (player.attackPhase === 'windup') {
            bodyRoot.position.y = -0.06 * windupT;
            bodyRoot.scale.set(0.95, 0.90, 1.08);
            torsoPivot.rotation.set(0.45 * windupT, 0, 0);
            rightArmPivot.rotation.set(-1.1, 0.85 * windupT, -0.5);
            leftArmPivot.rotation.set(-1.1, -0.85 * windupT, 0.5);
            rightWeaponPivot.rotation.set(Math.PI * 0.65, 0, 0.55);
            leftWeaponPivot.rotation.set(Math.PI * 0.65, 0, -0.55);
          } else if (player.attackPhase === 'active') {
            bodyRoot.position.y = 0.08;
            bodyRoot.scale.set(0.88, 0.92, 1.24);
            torsoPivot.rotation.set(0.58, 0, 0);
            const spread = THREE.MathUtils.lerp(0.85, -1.35, swingEase);
            rightArmPivot.rotation.set(-1.35, spread, -1.28);
            leftArmPivot.rotation.set(-1.35, -spread, 1.28);
            rightWeaponPivot.rotation.set(Math.PI * 0.55, 0, -0.65);
            leftWeaponPivot.rotation.set(Math.PI * 0.55, 0, 0.65);
            capePivot.rotation.x = 1.35;
          } else {
            bodyRoot.scale.set(
              THREE.MathUtils.lerp(0.92, 1, recoverEase),
              THREE.MathUtils.lerp(0.94, 1, recoverEase),
              THREE.MathUtils.lerp(1.16, 1, recoverEase),
            );
            torsoPivot.rotation.set(THREE.MathUtils.lerp(0.55, 0.12, recoverEase), 0, 0);
            rightArmPivot.rotation.set(-1.15, THREE.MathUtils.lerp(-1.25, -0.2, recoverEase), -1.1);
            leftArmPivot.rotation.set(-1.15, THREE.MathUtils.lerp(1.25, 0.2, recoverEase), 1.1);
          }
        } else if (cfg.slashStyle === 'dash_dagger_whirl') {
          // Airborne 720-degree Twin Dagger Whirlwind Cyclone!
          daggerEdgeMat.emissiveIntensity = 3.0;
          const spin =
            player.attackPhase === 'windup'
              ? -0.65 * windupT
              : player.attackPhase === 'active'
                ? THREE.MathUtils.lerp(-0.65, Math.PI * 4, swingEase)
                : Math.PI * 4 + recoverEase * 0.45;
          const lift =
            player.attackPhase === 'windup'
              ? 0.12 * windupT
              : player.attackPhase === 'active'
                ? 0.28 * Math.sin(activeT * Math.PI * 0.85 + 0.15)
                : THREE.MathUtils.lerp(0.14, 0, recoverEase);
          bodyRoot.position.y = lift;
          bodyRoot.scale.set(1.06, 0.94, 1.06);
          torsoPivot.rotation.set(0.22, spin, 0.14);
          rightArmPivot.rotation.set(-1.45, 0.25, -1.42);
          leftArmPivot.rotation.set(-1.45, -0.25, 1.42);
          rightWeaponPivot.rotation.set(Math.PI * 0.52, 0, -0.58);
          leftWeaponPivot.rotation.set(Math.PI * 0.52, 0, 0.58);
          leftLegPivot.rotation.x = 0.55;
          rightLegPivot.rotation.x = -0.45;
          capePivot.rotation.x = 1.32;
        } else {
          const spin =
            player.attackPhase === 'active'
              ? swingEase * Math.PI * 2
              : player.attackPhase === 'recovery'
                ? Math.PI * 2
                : -0.5 * windupT;
          torsoPivot.rotation.set(0.2, spin, 0);
          rightArmPivot.rotation.set(-1.35, 0.2, -1.25);
          leftArmPivot.rotation.set(-1.35, -0.2, 1.25);
          bodyRoot.position.y = player.attackPhase === 'active' ? 0.12 : 0;
        }
        headPivot.rotation.y = -torsoPivot.rotation.y * 0.4;
        return;
      }

      if (wId === 'hammer') {
        hammerRuneMat.emissiveIntensity = player.isShiftAttack || cfg.step === 3 ? 2.9 : 2.1;
        if (cfg.slashStyle === 'hammer_slam') {
          if (player.attackPhase === 'windup') {
            bodyRoot.position.y = 0.34 * windupT;
            bodyRoot.scale.set(0.94, 1.12, 0.94);
            torsoPivot.rotation.set(-0.42 * windupT, 0, 0);
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.9, -2.95, windupT), -0.15, -0.2);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.7, -2.75, windupT), 0.2, 0.2);
            rightWeaponPivot.rotation.set(Math.PI * 0.2, 0, 0);
          } else if (player.attackPhase === 'active') {
            bodyRoot.position.y = THREE.MathUtils.lerp(0.34, -0.06, swingEase);
            bodyRoot.scale.set(1.18, 0.84, 1.14);
            torsoPivot.rotation.set(THREE.MathUtils.lerp(-0.42, 0.58, swingEase), 0, 0);
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(-2.95, -0.45, swingEase), -0.1, -0.15);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(-2.75, -0.4, swingEase), 0.15, 0.15);
            rightWeaponPivot.rotation.set(Math.PI * 0.62, 0, 0);
          } else {
            bodyRoot.scale.set(
              THREE.MathUtils.lerp(1.14, 1, recoverEase),
              THREE.MathUtils.lerp(0.86, 1, recoverEase),
              1,
            );
            torsoPivot.rotation.set(THREE.MathUtils.lerp(0.58, 0, recoverEase), 0, 0);
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.45, -0.95, recoverEase), -0.25, -0.35);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.4, -0.55, recoverEase), 0.4, 0.25);
            rightWeaponPivot.rotation.set(
              THREE.MathUtils.lerp(Math.PI * 0.62, Math.PI * 0.22, recoverEase),
              0,
              -0.3,
            );
          }
        } else if (cfg.slashStyle === 'dash_hammer_upper') {
          // Explosive low-to-sky dashing Greathammer Rising Uppercut!
          hammerRuneMat.emissiveIntensity = 3.0;
          if (player.attackPhase === 'windup') {
            bodyRoot.position.y = -0.08 * windupT;
            bodyRoot.scale.set(1.06, 0.88, 1.08);
            torsoPivot.rotation.set(0.45 * windupT, -0.55 * windupT, 0.18 * windupT);
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.6, 0.55, windupT), -0.35, -0.45);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.4, 0.45, windupT), 0.35, 0.35);
            rightWeaponPivot.rotation.set(Math.PI * 0.68, 0, -0.25);
          } else if (player.attackPhase === 'active') {
            bodyRoot.position.y = THREE.MathUtils.lerp(-0.04, 0.30, swingEase);
            bodyRoot.scale.set(0.94, 1.15, 1.06);
            torsoPivot.rotation.set(
              THREE.MathUtils.lerp(0.42, -0.38, swingEase),
              THREE.MathUtils.lerp(-0.55, 0.45, swingEase),
              THREE.MathUtils.lerp(0.18, -0.14, swingEase),
            );
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(0.55, -2.75, swingEase), -0.12, -0.18);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(0.45, -2.55, swingEase), 0.18, 0.18);
            rightWeaponPivot.rotation.set(THREE.MathUtils.lerp(Math.PI * 0.72, Math.PI * 0.18, swingEase), 0, 0);
            capePivot.rotation.x = 1.25;
          } else {
            bodyRoot.position.y = THREE.MathUtils.lerp(0.24, 0, recoverEase);
            bodyRoot.scale.set(1, THREE.MathUtils.lerp(1.1, 1, recoverEase), 1);
            torsoPivot.rotation.set(
              THREE.MathUtils.lerp(-0.36, 0, recoverEase),
              THREE.MathUtils.lerp(0.45, 0, recoverEase),
              0,
            );
            rightArmPivot.rotation.set(THREE.MathUtils.lerp(-2.75, -0.95, recoverEase), -0.25, -0.35);
            leftArmPivot.rotation.set(THREE.MathUtils.lerp(-2.55, -0.55, recoverEase), 0.4, 0.25);
            rightWeaponPivot.rotation.set(Math.PI * 0.2, 0, -0.32);
          }
        } else {
          const dir = cfg.slashStyle === 'hammer_upper' ? -1 : 1;
          let yaw = 0;
          if (player.attackPhase === 'windup') {
            yaw = -1.25 * dir * windupT;
            bodyRoot.scale.set(1.04, 0.96, 1.04);
          } else if (player.attackPhase === 'active') {
            yaw = THREE.MathUtils.lerp(-1.25 * dir, 1.35 * dir, swingEase);
            bodyRoot.scale.set(1.1, 0.92, 1.08);
          } else {
            yaw = THREE.MathUtils.lerp(1.35 * dir, 0, recoverEase);
          }
          torsoPivot.rotation.set(0.24, yaw, 0.12 * dir);
          rightArmPivot.rotation.set(-1.25, yaw * 0.85, -1.2);
          leftArmPivot.rotation.set(-1.1, yaw * 0.6 + 0.45, 0.65);
          rightWeaponPivot.rotation.set(Math.PI * 0.52, 0, -0.25 * dir);
        }
        headPivot.rotation.y = -torsoPivot.rotation.y * 0.45;
        return;
      }

      if (cfg.slashStyle === 'dash_sword_thrust') {
        // Aerodynamic low forward Longsword Piercing Lunge Thrust!
        swordEdgeMat.emissiveIntensity = 2.85;
        if (player.attackPhase === 'windup') {
          bodyRoot.position.y = -0.05 * windupT;
          bodyRoot.scale.set(0.94, 0.92, 1.12);
          torsoPivot.rotation.set(0.36 * windupT, -0.55 * windupT, 0);
          rightArmPivot.rotation.set(-0.85, -0.65 * windupT, -0.35);
          leftArmPivot.rotation.set(0.75 * windupT, 0.3, 0.55);
          rightWeaponPivot.rotation.set(Math.PI * 0.52, 0, 0);
        } else if (player.attackPhase === 'active') {
          bodyRoot.position.y = 0.04;
          bodyRoot.scale.set(0.88, 0.88, 1.30);
          torsoPivot.rotation.set(0.56, THREE.MathUtils.lerp(-0.45, 0.22, swingEase), -0.08);
          headPivot.rotation.set(-0.35, -0.15, 0);
          rightArmPivot.rotation.set(-1.58, THREE.MathUtils.lerp(-0.35, 0.05, swingEase), -0.08);
          leftArmPivot.rotation.set(1.15, 0.25, 0.68);
          rightWeaponPivot.rotation.set(Math.PI * 0.50, 0, 0);
          leftLegPivot.rotation.x = 0.88;
          rightLegPivot.rotation.x = -0.82;
          capePivot.rotation.x = 1.48;
        } else {
          bodyRoot.scale.set(
            THREE.MathUtils.lerp(0.90, 1, recoverEase),
            THREE.MathUtils.lerp(0.90, 1, recoverEase),
            THREE.MathUtils.lerp(1.24, 1, recoverEase),
          );
          torsoPivot.rotation.set(THREE.MathUtils.lerp(0.52, 0.1, recoverEase), THREE.MathUtils.lerp(0.2, 0, recoverEase), 0);
          rightArmPivot.rotation.set(THREE.MathUtils.lerp(-1.55, -0.55, recoverEase), 0, -0.18);
          leftArmPivot.rotation.set(THREE.MathUtils.lerp(1.05, 0.25, recoverEase), 0.2, 0.35);
          rightWeaponPivot.rotation.set(Math.PI * 0.45, 0, -0.1);
        }
        return;
      }

      if (cfg.step === 1 && !player.isShiftAttack) {
        swordEdgeMat.emissiveIntensity = 1.35;
        let torsoYaw = 0;
        let armPitch = -1.2;
        let armYaw = 0;
        let armRoll = -1.1;

        if (player.attackPhase === 'windup') {
          torsoYaw = -0.85 * windupT;
          armYaw = -0.65 * windupT;
          armRoll = -1.35;
        } else if (player.attackPhase === 'active') {
          torsoYaw = THREE.MathUtils.lerp(-0.85, 1.05, swingEase);
          armYaw = THREE.MathUtils.lerp(-0.65, 1.25, swingEase);
          armRoll = -1.25;
        } else {
          torsoYaw = THREE.MathUtils.lerp(1.05, 0.15, recoverEase);
          armYaw = THREE.MathUtils.lerp(1.25, 0.1, recoverEase);
          armRoll = THREE.MathUtils.lerp(-1.25, -0.35, recoverEase);
          armPitch = THREE.MathUtils.lerp(-1.2, -0.55, recoverEase);
        }

        torsoPivot.rotation.set(0.18, torsoYaw, 0);
        headPivot.rotation.y = -torsoYaw * 0.55;
        rightArmPivot.rotation.set(armPitch, armYaw, armRoll);
        leftArmPivot.rotation.set(0.45, -torsoYaw * 0.4, 0.55);
        rightWeaponPivot.rotation.set(Math.PI * 0.52, 0, -0.35);
      } else if (cfg.step === 2 && !player.isShiftAttack) {
        swordEdgeMat.emissiveIntensity = 1.65;
        let torsoYaw = 0;
        let armYaw = 0;
        let armPitch = -1.15;

        if (player.attackPhase === 'windup') {
          torsoYaw = THREE.MathUtils.lerp(0.65, 1.15, windupT);
          armYaw = THREE.MathUtils.lerp(0.75, 1.35, windupT);
        } else if (player.attackPhase === 'active') {
          torsoYaw = THREE.MathUtils.lerp(1.15, -1.15, swingEase);
          armYaw = THREE.MathUtils.lerp(1.35, -1.05, swingEase);
          armPitch = THREE.MathUtils.lerp(-0.85, -1.55, swingEase);
        } else {
          torsoYaw = THREE.MathUtils.lerp(-1.15, -0.15, recoverEase);
          armYaw = THREE.MathUtils.lerp(-1.05, -0.15, recoverEase);
          armPitch = THREE.MathUtils.lerp(-1.55, -0.55, recoverEase);
        }

        torsoPivot.rotation.set(0.14, torsoYaw, -0.12);
        headPivot.rotation.y = -torsoYaw * 0.55;
        rightArmPivot.rotation.set(armPitch, armYaw, -0.95);
        leftArmPivot.rotation.set(-0.35, 0.3, 0.65);
        rightWeaponPivot.rotation.set(Math.PI * 0.48, 0.25, 0.32);
      } else {
        swordEdgeMat.emissiveIntensity = 2.6;
        if (player.attackPhase === 'windup') {
          bodyRoot.position.y = 0.14 * windupT;
          bodyRoot.scale.set(0.95, 1.08, 0.95);
          torsoPivot.rotation.set(-0.28 * windupT, -0.75 * windupT, 0);
          rightArmPivot.rotation.set(THREE.MathUtils.lerp(-0.8, -2.65, windupT), -0.3, -0.35);
          leftArmPivot.rotation.set(THREE.MathUtils.lerp(-0.4, -2.35, windupT), 0.35, 0.35);
          rightWeaponPivot.rotation.set(Math.PI * 0.25, 0, 0);
        } else if (player.attackPhase === 'active') {
          bodyRoot.position.y = THREE.MathUtils.lerp(0.16, -0.04, swingEase);
          bodyRoot.scale.set(1.12, 0.9, 1.12);
          torsoPivot.rotation.set(
            THREE.MathUtils.lerp(-0.25, 0.44, swingEase),
            THREE.MathUtils.lerp(-0.75, 1.25, swingEase),
            0,
          );
          rightArmPivot.rotation.set(
            THREE.MathUtils.lerp(-2.65, -0.95, swingEase),
            THREE.MathUtils.lerp(-0.3, 1.35, swingEase),
            THREE.MathUtils.lerp(-0.35, -1.45, swingEase),
          );
          leftArmPivot.rotation.set(THREE.MathUtils.lerp(-2.35, 0.45, swingEase), 0.2, 0.75);
          rightWeaponPivot.rotation.set(Math.PI * 0.56, 0, -0.42);
        } else {
          bodyRoot.scale.set(
            THREE.MathUtils.lerp(1.08, 1, recoverEase),
            THREE.MathUtils.lerp(0.92, 1, recoverEase),
            1,
          );
          torsoPivot.rotation.set(
            THREE.MathUtils.lerp(0.44, 0, recoverEase),
            THREE.MathUtils.lerp(1.25, 0, recoverEase),
            0,
          );
          rightArmPivot.rotation.set(
            THREE.MathUtils.lerp(-0.95, -0.45, recoverEase),
            THREE.MathUtils.lerp(1.35, -0.25, recoverEase),
            THREE.MathUtils.lerp(-1.45, -0.25, recoverEase),
          );
          leftArmPivot.rotation.set(0.35, 0.2, 0.35);
          rightWeaponPivot.rotation.set(Math.PI * 0.44, 0, -0.2);
        }
        headPivot.rotation.y = -torsoPivot.rotation.y * 0.5;
      }
      return;
    }

    if (player.state === PlayerState.Hit) {
      torsoPivot.rotation.x = -0.35;
      bodyRoot.scale.set(1.08, 0.92, 1.08);
    } else if (player.state === PlayerState.Dead) {
      bodyRoot.rotation.x = -Math.PI / 2;
      bodyRoot.position.y = 0.25;
    }
  };

  return {
    root,
    bodyRoot,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    capePivot,
    swordPivot: rightWeaponPivot,
    swordEdgeMat,
    invulnRing,
    updatePose,
  };
}

/**
 * Builds distinct, unmistakable composite 3D enemy/elite/boss models (6-12 parts each)
 * pivoted at bottom-center (y = 0).
 */
export function createEnemyRig(
  enemy: EnemySimState,
  contactShadowTex: THREE.CanvasTexture,
): EnemyRig {
  const root = new THREE.Group();
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    if (m instanceof THREE.MeshStandardMaterial) {
      flashMaterials.push(m);
    }
    return m;
  };

  const shadowRadius = enemy.radius * 1.48;
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const shadowMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(shadowRadius, 24)), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.018;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  let weaponPivot: THREE.Group | null = null;
  let haloMesh: THREE.Mesh | null = null;
  let armorRing: THREE.Mesh | null = null;
  let phase2Ring: THREE.Mesh | null = null;

  const darkMetal = trackMat(new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.36, metalness: 0.72 }));
  const crimsonAccent = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.25 }));
  const eyeGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );

  if (enemy.archetype === 'skirmisher') {
    // Agile dark-iron crimson foot soldier with curved blade
    const legs = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.30, 0.56, 10)), darkMetal);
    legs.position.y = 0.28;
    legs.castShadow = true;
    const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.62, 0.42)), crimsonAccent);
    torso.position.y = 0.86;
    torso.castShadow = true;
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.25, 12, 10)), darkMetal);
    head.position.y = 1.40;
    head.castShadow = true;

    for (const s of [-1, 1] as const) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.07, 0.28, 6)), crimsonAccent);
      horn.position.set(s * 0.18, 1.58, 0.05);
      horn.rotation.z = -s * 0.45;
      bodyPivot.add(horn);

      const pauldron = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 10, 8)), darkMetal);
      pauldron.position.set(s * 0.40, 1.06, 0);
      bodyPivot.add(pauldron);

      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 8, 8)), eyeGlow);
      eye.position.set(s * 0.09, 1.42, 0.22);
      bodyPivot.add(eye);
    }

    weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.42, 0.92, 0.12);
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.12, 1.05)), crimsonAccent);
    blade.position.set(0, 0, 0.48);
    blade.castShadow = true;
    weaponPivot.add(blade);
    bodyPivot.add(legs, torso, head, weaponPivot);
  } else if (enemy.archetype === 'caster') {
    // Floating violet arcane cultist with glowing staff & orbiting crystal
    const robeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5b21b6, roughness: 0.72, metalness: 0.08 }));
    const orbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xc026d3,
        emissiveIntensity: 1.5,
        roughness: 0.18,
      }),
    );

    const robe = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.42, 1.25, 10)), robeMat);
    robe.position.y = 0.76;
    robe.castShadow = true;
    const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.28, 0.07, 8, 14)), darkMetal);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.24;
    const hood = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.56, 8)), robeMat);
    hood.position.set(0, 1.58, -0.02);
    hood.rotation.x = -0.18;
    hood.castShadow = true;

    for (const s of [-1, 1] as const) {
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 8, 8)), orbMat);
      eye.position.set(s * 0.09, 1.42, 0.18);
      bodyPivot.add(eye);
    }

    weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.42, 0.95, 0.15);
    const staff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 8)), darkMetal);
    staff.position.y = 0.18;
    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), orbMat);
    crystal.position.y = 1.0;
    haloMesh = crystal;
    weaponPivot.add(staff, crystal);
    bodyPivot.add(robe, collar, hood, weaponPivot);
  } else if (enemy.archetype === 'charger') {
    // Heavy bronze-plated horned juggernaut with front tower shield
    const bronzeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.34, metalness: 0.78 }));
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.88, 0.72)), darkMetal);
    hull.position.y = 0.82;
    hull.castShadow = true;
    const legs = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.42, 0.44, 8)), darkMetal);
    legs.position.y = 0.22;
    const shield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.92, 0.18)), bronzeMat);
    shield.position.set(0, 0.78, 0.45);
    shield.castShadow = true;
    const shieldBoss = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.34, 6)), crimsonAccent);
    shieldBoss.rotation.x = Math.PI / 2;
    shieldBoss.position.set(0, 0.78, 0.62);
    const helm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.38, 0.44)), bronzeMat);
    helm.position.y = 1.44;
    for (const s of [-1, 1] as const) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.42, 6)), bronzeMat);
      horn.position.set(s * 0.36, 1.56, 0.12);
      horn.rotation.z = -s * 0.82;
      horn.rotation.x = 0.4;
      bodyPivot.add(horn);

      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), eyeGlow);
      eye.position.set(s * 0.11, 1.46, 0.23);
      bodyPivot.add(eye);
    }
    bodyPivot.add(legs, hull, shield, shieldBoss, helm);
  } else if (enemy.archetype === 'elite_golem') {
    // Towering emerald-runed stone sentinel with glowing Armor Shield Ring
    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b6359, roughness: 0.72, metalness: 0.18 }));
    const jadeCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.6,
        roughness: 0.16,
      }),
    );

    const lower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.68, 0.75, 8)), stoneMat);
    lower.position.y = 0.38;
    lower.castShadow = true;
    const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.28, 1.05, 0.84)), stoneMat);
    chest.position.y = 1.28;
    chest.castShadow = true;
    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), jadeCoreMat);
    core.position.set(0, 1.32, 0.42);
    haloMesh = core;

    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.44, 0.52)), darkMetal);
    head.position.y = 2.02;
    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.08)), jadeCoreMat);
    visor.position.set(0, 2.04, 0.27);

    weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 1.35, 0);
    for (const s of [-1, 1] as const) {
      const shoulder = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.38, 0)), stoneMat);
      shoulder.position.set(s * 0.85, 0.35, 0);
      shoulder.castShadow = true;
      const fist = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.68, 0.42)), darkMetal);
      fist.position.set(s * 0.92, -0.35, 0.18);
      fist.castShadow = true;
      weaponPivot.add(shoulder, fist);
    }

    const armorRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    armorRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.06, 1.24, 28)), armorRingMat);
    armorRing.rotation.x = -Math.PI / 2;
    armorRing.position.y = 0.06;
    root.add(armorRing);

    bodyPivot.add(lower, chest, core, head, visor, weaponPivot);
  } else if (enemy.archetype === 'training_dummy') {
    // Tutorial wooden training dummy with straw barrel torso & red-white target shield
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.84, metalness: 0.05 }));
    const strawMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.88, metalness: 0.02 }));
    const targetWhite = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));

    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.56, 0.18, 10)), woodMat);
    base.position.y = 0.09;
    base.castShadow = true;
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.65, 8)), woodMat);
    post.position.y = 0.88;
    post.castShadow = true;
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.32, 0.78, 12)), strawMat);
    barrel.position.y = 1.05;
    barrel.castShadow = true;
    const crossArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.12, 0.12)), woodMat);
    crossArm.position.y = 1.28;
    crossArm.castShadow = true;
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 12, 10)), strawMat);
    head.position.y = 1.68;
    head.castShadow = true;
    const bullseyeOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16)), crimsonAccent);
    bullseyeOuter.rotation.x = Math.PI / 2;
    bullseyeOuter.position.set(0, 1.05, 0.36);
    const bullseyeMid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 16)), targetWhite);
    bullseyeMid.rotation.x = Math.PI / 2;
    bullseyeMid.position.set(0, 1.05, 0.37);
    const bullseyeCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12)), crimsonAccent);
    bullseyeCore.rotation.x = Math.PI / 2;
    bullseyeCore.position.set(0, 1.05, 0.38);

    bodyPivot.add(base, post, barrel, crossArm, head, bullseyeOuter, bullseyeMid, bullseyeCore);
  } else if (enemy.archetype === 'boss_warden') {
    // 1F BOSS: Aurelius, Courtyard Colossus (sandstone/iron titan, sapphire core, colossal mace)
    const sandstonePlate = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b5b47, roughness: 0.56, metalness: 0.32 }));
    const goldTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.85 }));
    const sapphireCore = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 1.85,
        roughness: 0.15,
      }),
    );

    const greaves = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.80, 0.92, 8)), darkMetal);
    greaves.position.y = 0.46;
    greaves.castShadow = true;
    const cuirass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 1.24, 0.96)), sandstonePlate);
    cuirass.position.y = 1.50;
    cuirass.castShadow = true;
    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.36, 0)), sapphireCore);
    core.position.set(0, 1.56, 0.52);
    haloMesh = core;

    const helm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.56, 0.62)), goldTrim);
    helm.position.y = 2.42;
    helm.castShadow = true;
    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.14, 0.10)), sapphireCore);
    visor.position.set(0, 2.44, 0.32);

    for (const s of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.66, 0.78)), goldTrim);
      pauldron.position.set(s * 0.98, 2.02, 0);
      pauldron.rotation.z = -s * 0.18;
      pauldron.castShadow = true;
      bodyPivot.add(pauldron);
    }

    weaponPivot = new THREE.Group();
    weaponPivot.position.set(1.06, 1.55, 0.18);
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 8)), darkMetal);
    shaft.position.y = 0.25;
    shaft.rotation.x = Math.PI * 0.36;
    const maceHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.64, 0.92)), goldTrim);
    maceHead.position.set(0, 1.12, 1.15);
    maceHead.castShadow = true;
    const maceCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), sapphireCore);
    maceCore.position.set(0, 1.12, 1.58);
    weaponPivot.add(shaft, maceHead, maceCore);

    const armorRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    armorRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.24, 1.44, 28)), armorRingMat);
    armorRing.rotation.x = -Math.PI / 2;
    armorRing.position.y = 0.06;
    root.add(armorRing);

    const p2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    phase2Ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.48, 1.72, 32)), p2Mat);
    phase2Ring.rotation.x = -Math.PI / 2;
    phase2Ring.position.y = 0.07;
    phase2Ring.visible = false;
    root.add(phase2Ring);

    bodyPivot.add(greaves, cuirass, core, helm, visor, weaponPivot);
  } else if (enemy.archetype === 'boss_verdant') {
    // 2F BOSS: Verdant Stormlord (emerald archon, spinning jade ring crown, storm gauntlets)
    const obsidianJade = trackMat(new THREE.MeshStandardMaterial({ color: 0x164e3f, roughness: 0.36, metalness: 0.68 }));
    const jadeGlow = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6ee7b7,
        emissive: 0x10b981,
        emissiveIntensity: 1.9,
        roughness: 0.14,
      }),
    );
    const bronzeTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.8 }));

    const skirt = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.86, 1.25, 10)), obsidianJade);
    skirt.position.y = 0.72;
    skirt.castShadow = true;
    const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.76, 0.54, 1.15, 8)), obsidianJade);
    torso.position.y = 1.62;
    torso.castShadow = true;
    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.34, 0)), jadeGlow);
    core.position.set(0, 1.68, 0.56);

    const head = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), bronzeTrim);
    head.position.y = 2.48;
    head.castShadow = true;

    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.72, 0);
    const crownRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.82, 0.08, 8, 24)), jadeGlow);
    crownRing.rotation.x = Math.PI / 2;
    crownGroup.add(crownRing);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.16, 0)), jadeGlow);
      shard.position.set(Math.cos(a) * 0.96, 0.12, Math.sin(a) * 0.96);
      crownGroup.add(shard);
    }
    haloMesh = crownRing;
    bodyPivot.add(crownGroup);

    weaponPivot = new THREE.Group();
    weaponPivot.position.set(0, 1.68, 0.1);
    for (const s of [-1, 1] as const) {
      const gauntlet = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.42, 0)), jadeGlow);
      gauntlet.position.set(s * 1.12, 0, 0.35);
      gauntlet.castShadow = true;
      const blade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.92, 5)), bronzeTrim);
      blade.rotation.x = Math.PI / 2;
      blade.position.set(s * 1.12, 0, 0.88);
      weaponPivot.add(gauntlet, blade);
    }

    const armorRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    armorRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.20, 1.38, 28)), armorRingMat);
    armorRing.rotation.x = -Math.PI / 2;
    armorRing.position.y = 0.06;
    root.add(armorRing);

    const p2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    phase2Ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.44, 1.70, 32)), p2Mat);
    phase2Ring.rotation.x = -Math.PI / 2;
    phase2Ring.position.y = 0.07;
    phase2Ring.visible = false;
    root.add(phase2Ring);

    bodyPivot.add(skirt, torso, core, head, weaponPivot);
  } else {
    // 3F FINAL BOSS SOLARIS: Colossal Solar Judge with gilded armor, spinning Sun Halo Crown, massive halberd, and Phase 2 Ember Ring
    const bossPlate = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1d2a, roughness: 0.32, metalness: 0.78 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.88 }));
    const sunCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 1.9,
        roughness: 0.14,
      }),
    );

    const greaves = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.82, 0.98, 10)), bossPlate);
    greaves.position.y = 0.49;
    greaves.castShadow = true;

    const cuirass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.86, 0.62, 1.28, 10)), bossPlate);
    cuirass.position.y = 1.56;
    cuirass.castShadow = true;

    const chestSun = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.34, 0)), sunCoreMat);
    chestSun.position.set(0, 1.66, 0.68);

    const mantle = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.76, 0.16, 8, 16)), goldMat);
    mantle.rotation.x = Math.PI / 2;
    mantle.position.y = 2.16;

    const helm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.64, 8)), goldMat);
    helm.position.y = 2.58;
    helm.castShadow = true;

    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.14, 0.12)), sunCoreMat);
    visor.position.set(0, 2.58, 0.34);

    // Towering radiant Solar Halo Crown behind Boss head
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 2.75, -0.32);
    const haloRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.08, 8, 24)), sunCoreMat);
    haloGroup.add(haloRing);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.56, 4)), goldMat);
      ray.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
      ray.rotation.z = a - Math.PI / 2;
      haloGroup.add(ray);
    }
    haloMesh = haloRing;
    bodyPivot.add(haloGroup);

    // Massive Solar Halberd in right hand
    weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.98, 1.65, 0.2);
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 3.1, 8)), darkMetal);
    pole.position.y = 0.25;
    pole.rotation.x = Math.PI * 0.32;
    const axeHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.95, 0.65)), sunCoreMat);
    axeHead.position.set(0, 1.32, 1.12);
    axeHead.castShadow = true;
    weaponPivot.add(pole, axeHead);

    const p2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    phase2Ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.38, 1.66, 32)), p2Mat);
    phase2Ring.rotation.x = -Math.PI / 2;
    phase2Ring.position.y = 0.07;
    phase2Ring.visible = false;
    root.add(phase2Ring);

    bodyPivot.add(greaves, cuirass, chestSun, mantle, helm, visor, weaponPivot);
  }

  // Collect all body meshes once for zero-allocation pure-white silhouette Hit Flash
  const hitWhiteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
      toneMapped: false,
    }),
  );
  const bodyMeshRecords: Array<{ mesh: THREE.Mesh; origMat: THREE.Material | THREE.Material[] }> = [];
  bodyPivot.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      bodyMeshRecords.push({ mesh: obj, origMat: obj.material });
    }
  });
  let isWhiteFlashApplied = false;

  const updateVisual = (e: EnemySimState, elapsed: number): void => {
    root.position.set(e.x, 0, e.z);
    root.rotation.y = e.facingAngle;

    // 2-Stage Arcade Hit Flash: Pure blinding white silhouette peak -> blazing white emissive tail
    const flashRatio =
      e.hitFlashTimer > 0 ? Math.min(1, e.hitFlashTimer / ENEMY_HIT_FLASH_DURATION) : 0;
    const isWhitePeak = flashRatio > 0.42;
    const windupPulse = e.aiState === 'windup' ? 0.35 + 0.45 * Math.sin(elapsed * 26) : 0;

    if (isWhitePeak !== isWhiteFlashApplied) {
      isWhiteFlashApplied = isWhitePeak;
      for (let i = 0; i < bodyMeshRecords.length; i++) {
        const rec = bodyMeshRecords[i];
        rec.mesh.material = isWhitePeak ? hitWhiteMat : rec.origMat;
      }
    }

    if (!isWhitePeak) {
      const tailRatio = flashRatio > 0 ? flashRatio / 0.42 : 0;
      for (let i = 0; i < flashMaterials.length; i++) {
        const mat = flashMaterials[i];
        if (mat === eyeGlow) continue;
        if (tailRatio > 0) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = tailRatio * 2.8;
        } else if (windupPulse > 0) {
          mat.emissive.setHex(0xef4444);
          mat.emissiveIntensity = windupPulse * 0.65;
        } else if (e.isBoss && e.phase === 2) {
          mat.emissive.setHex(0xc2410c);
          mat.emissiveIntensity = 0.25;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    if (armorRing) {
      armorRing.visible = e.armor > 0 && e.aiState !== 'dead';
      armorRing.rotation.z = elapsed * 2.2;
    }
    if (phase2Ring) {
      phase2Ring.visible = e.isBoss && e.phase === 2 && e.aiState !== 'dead';
      const pulse = 1 + Math.sin(elapsed * 10) * 0.08;
      phase2Ring.scale.setScalar(pulse);
    }
    if (haloMesh) {
      haloMesh.rotation.y = elapsed * 2.4;
      haloMesh.rotation.z = elapsed * 1.2;
    }

    if (e.aiState === 'dead') {
      const koProgress = Math.min(1, e.koTimer / ENEMY_KO_ANIM_DURATION);
      const easeOut = 1 - Math.pow(1 - koProgress, 3);
      bodyPivot.position.x = 0;
      bodyPivot.rotation.x = -easeOut * 1.45;
      const fadeScale = Math.max(0.01, 1 - Math.max(0, (koProgress - 0.42) / 0.58));
      root.scale.setScalar(fadeScale);
      root.visible = koProgress < 0.98;
      shadowMat.opacity = 0.78 * fadeScale;
      return;
    }

    root.visible = true;
    shadowMat.opacity = 0.78;

    const baseScale = e.isBoss ? 1.16 : e.isElite ? 1.14 : 1.12;

    // Subtle heroic pop-in without shrinking enemies to miniatures on frame 0
    if (e.aiState === 'spawning') {
      const t = Math.max(0, Math.min(1, 1 - e.stateTimer / 0.45));
      const spawnScale = (0.88 + 0.12 * t) * baseScale;
      root.scale.set(spawnScale, spawnScale, spawnScale);
      bodyPivot.position.x = 0;
      return;
    }

    // Crisp impact recoil squash-and-stretch + peak hit vibration
    const squash = (1 + flashRatio * 0.17) * baseScale;
    root.scale.set(squash, (1 - flashRatio * 0.12) * baseScale, squash);

    const bob = e.archetype === 'caster'
      ? 0.22 + Math.sin(elapsed * 4.5) * 0.12
      : Math.abs(Math.sin(e.walkCycle)) * 0.12;
    bodyPivot.position.x = flashRatio > 0 ? Math.sin(elapsed * 115 + e.x * 13) * 0.085 * flashRatio : 0;
    bodyPivot.position.y = bob;
    bodyPivot.rotation.x = THREE.MathUtils.clamp(e.wobbleAngleX, -0.45, 0.45);
    bodyPivot.rotation.z = THREE.MathUtils.clamp(e.wobbleAngleZ, -0.45, 0.45);

    if (weaponPivot) {
      if (e.aiState === 'windup') {
        weaponPivot.rotation.x = -0.75 * e.telegraphProgress;
      } else if (e.aiState === 'attack') {
        weaponPivot.rotation.x = 0.95;
      } else {
        weaponPivot.rotation.x = Math.sin(elapsed * 3) * 0.08;
      }
    }
  };

  const dispose = (): void => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
  };

  return {
    id: enemy.id,
    root,
    updateVisual,
    dispose,
  };
}

/**
 * Builds the reusable multi-biome 24m x 18m Hades-style chamber with:
 * - Biome material/texture hot-swapping (Courtyard / Ruins / Shop / Caldera Lava)
 * - Pooled tactical interior cover pillars
 * - 2 wall-anchored North Exit Doors (Iron Bars locked -> Glowing Reward Portals unlocked)
 * - Central floating Reward Orb & Pedestal
 * - Room 5 Wayfarer Merchant NPC + 3 Shop Pedestals + Healing Fountain
 */
export function buildBiomeArena(textures: ArenaTextures): BiomeArenaHandle {
  const group = new THREE.Group();
  const crystals: THREE.Mesh[] = [];

  // Shared biome-swappable materials
  const terraceMat = new THREE.MeshStandardMaterial({
    color: BIOME_CONFIGS.courtyard.terraceHex,
    roughness: 0.82,
    metalness: 0.06,
  });
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xc8c0ae,
    roughness: 0.78,
    metalness: 0.08,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.biomes.courtyard.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.045,
    roughness: 0.76,
    metalness: 0.04,
  });
  const borderTrimMat = new THREE.MeshStandardMaterial({
    color: BIOME_CONFIGS.courtyard.trimHex,
    roughness: 0.45,
    metalness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const medallionMat = new THREE.MeshStandardMaterial({
    map: textures.biomes.courtyard.medallion,
    transparent: true,
    roughness: 0.6,
    metalness: 0.2,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.biomes.courtyard.wallColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: BIOME_CONFIGS.courtyard.copingHex,
    roughness: 0.58,
    metalness: 0.14,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.32,
    metalness: 0.75,
  });
  const pillarShaftMat = new THREE.MeshStandardMaterial({
    color: BIOME_CONFIGS.courtyard.pillarShaftHex,
    roughness: 0.64,
    metalness: 0.08,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: BIOME_CONFIGS.courtyard.crystalHex,
    emissive: BIOME_CONFIGS.courtyard.crystalEmissiveHex,
    emissiveIntensity: 0.9,
    roughness: 0.16,
    metalness: 0.25,
  });
  const pillarShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });

  // 1. Extended outer cliff/moat apron (glows like magma in Caldera!)
  const outerApron = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_WIDTH + 9.0, 2.2, ARENA_DEPTH + 9.0),
    terraceMat,
  );
  outerApron.position.y = -1.35;
  outerApron.receiveShadow = true;
  group.add(outerApron);

  const outerPlinths: Array<[number, number, number, number, number]> = [
    [-18.5, -1.8, -12.0, 4.5, 3.2],
    [17.5, -2.4, -11.5, 5.2, 3.8],
    [-19.0, -2.1, 8.5, 4.0, 4.2],
    [18.8, -1.9, 10.5, 4.6, 3.5],
    [0, -2.6, -15.5, 8.5, 3.4],
  ];
  for (const [px, py, pz, pw, pd] of outerPlinths) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, 2.6, pd), plinthMat);
    slab.position.set(px, py, pz);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // 2. Main 24m x 18m Stone Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ARENA_WIDTH, 0.5, ARENA_DEPTH), floorMat);
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  group.add(floor);

  const innerLineW = ARENA_WIDTH - 2.2;
  const innerLineD = ARENA_DEPTH - 2.2;
  const trimThickness = 0.14;
  const trimBars: Array<[number, number, number, number]> = [
    [0, -innerLineD / 2, innerLineW, trimThickness],
    [0, innerLineD / 2, innerLineW, trimThickness],
    [-innerLineW / 2, 0, trimThickness, innerLineD],
    [innerLineW / 2, 0, trimThickness, innerLineD],
  ];
  for (const [tx, tz, tw, td] of trimBars) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(tw, td), borderTrimMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(tx, 0.014, tz);
    bar.receiveShadow = true;
    group.add(bar);
  }

  const medallion = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.8), medallionMat);
  medallion.rotation.x = -Math.PI / 2;
  medallion.position.set(0, 0.016, -0.4);
  medallion.receiveShadow = true;
  group.add(medallion);

  // 3. Perimeter Walls
  const buildWallSegment = (x: number, z: number, w: number, h: number, d: number): void => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, h / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.18, d + 0.14), copingMat);
    cap.position.set(x, h + 0.09, z);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  };

  const wallThick = 0.8;
  buildWallSegment(0, -ARENA_HALF_D - wallThick * 0.25, ARENA_WIDTH + 0.8, 1.85, wallThick);
  buildWallSegment(-ARENA_HALF_W - wallThick * 0.25, 0, wallThick, 1.85, ARENA_DEPTH + 0.8);
  buildWallSegment(0, ARENA_HALF_D + wallThick * 0.25, ARENA_WIDTH + 0.8, 0.72, wallThick);
  buildWallSegment(ARENA_HALF_W + wallThick * 0.25, 0, wallThick, 0.72, ARENA_DEPTH + 0.8);

  // 4. Perimeter Stone Pillars + Floating Crystal Finials
  for (let i = 0; i < ARENA_PILLARS.length; i++) {
    const p = ARENA_PILLARS[i];
    const isCameraSide = p.x > 6 || p.z > 5;
    const isCorner = Math.abs(p.x) > 10 && Math.abs(p.z) > 7;
    const height = isCameraSide ? 1.55 : isCorner ? 3.5 : 2.9;

    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(p.x, 0, p.z);

    const baseShadow = new THREE.Mesh(new THREE.CircleGeometry(p.radius * 1.65, 16), pillarShadowMat);
    baseShadow.rotation.x = -Math.PI / 2;
    baseShadow.position.y = 0.017;
    pillarGroup.add(baseShadow);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(p.radius * 1.85, 0.42, p.radius * 1.85), copingMat);
    plinth.position.y = 0.21;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    pillarGroup.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(p.radius * 0.66, p.radius * 0.76, height, 8), pillarShaftMat);
    shaft.position.y = 0.42 + height / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pillarGroup.add(shaft);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(p.radius * 0.82, p.radius * 0.78, 0.16, 8), goldTrimMat);
    ring.position.y = 0.42 + height - 0.12;
    pillarGroup.add(ring);

    const capital = new THREE.Mesh(new THREE.BoxGeometry(p.radius * 1.75, 0.28, p.radius * 1.75), copingMat);
    capital.position.y = 0.42 + height + 0.14;
    capital.castShadow = true;
    pillarGroup.add(capital);

    if (!isCameraSide || isCorner) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat);
      crystal.position.y = 0.42 + height + 0.72;
      crystal.scale.set(0.75, 1.35, 0.75);
      crystal.userData.baseY = crystal.position.y;
      crystal.userData.phase = i * 0.9;
      pillarGroup.add(crystal);
      crystals.push(crystal);
    }

    group.add(pillarGroup);
  }

  // 5. Wall-Anchored Twin North Exit Doors (at DOOR_POSITIONS)
  const doorSlots: DoorVisualSlot[] = [];
  const barMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 });

  for (let i = 0; i < DOOR_POSITIONS.length; i++) {
    const pos = DOOR_POSITIONS[i];
    const doorGroup = new THREE.Group();
    // Flush against North wall at z = -ARENA_HALF_D - 0.15
    doorGroup.position.set(pos.x, 0, -ARENA_HALF_D - 0.08);

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.68, 3.6, 0.95), copingMat);
    leftPost.position.set(-1.32, 1.8, 0);
    leftPost.castShadow = true;
    const rightPost = leftPost.clone();
    rightPost.position.x = 1.32;

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.62, 1.15), copingMat);
    lintel.position.set(0, 3.85, 0);
    lintel.castShadow = true;

    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.45), portalMat);
    portalMesh.position.set(0, 1.75, 0.12);
    portalMesh.visible = false;

    const barsGroup = new THREE.Group();
    for (let b = -2; b <= 2; b++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.45, 6), barMat);
      bar.position.set(b * 0.38, 1.74, 0.16);
      barsGroup.add(bar);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.12), barMat);
    crossBar.position.set(0, 1.75, 0.16);
    barsGroup.add(crossBar);

    const emblemMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.4,
    });
    const emblemMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), emblemMat);
    emblemMesh.position.set(0, 4.42, 0.35);

    // Threshold stone carpet leading into door
    const stepCarpet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 1.3), copingMat);
    stepCarpet.position.set(0, 0.03, 0.65);

    doorGroup.add(leftPost, rightPost, lintel, portalMesh, barsGroup, emblemMesh, stepCarpet);
    group.add(doorGroup);

    doorSlots.push({
      group: doorGroup,
      barsGroup,
      portalMesh,
      portalMat,
      emblemMesh,
      emblemMat,
    });
  }

  // 6. Pooled Interior Tactical Cover Pillars + Dynamic Fallen Rubble (max 10)
  const coverPool: THREE.Group[] = [];
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group();
    cg.visible = false;

    const baseSh = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16), pillarShadowMat);
    baseSh.rotation.x = -Math.PI / 2;
    baseSh.position.y = 0.017;
    cg.add(baseSh);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.36, 1.65), copingMat);
    plinth.position.y = 0.18;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    cg.add(plinth);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 1.0, 8), pillarShaftMat);
    body.name = 'coverBody';
    body.position.y = 0.86;
    body.castShadow = true;
    body.receiveShadow = true;
    cg.add(body);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 1.52), copingMat);
    cap.name = 'coverCap';
    cap.position.y = 1.48;
    cap.castShadow = true;
    cg.add(cap);

    group.add(cg);
    coverPool.push(cg);
  }

  let lastCoverCount = -1;
  const syncCoverPool = (coverObstacles: CircleObstacle[]): void => {
    for (let i = 0; i < coverPool.length; i++) {
      const cg = coverPool[i];
      if (i < coverObstacles.length) {
        const obs = coverObstacles[i];
        const h = obs.height ?? 2.2;
        cg.visible = true;
        cg.position.set(obs.x, 0, obs.z);
        const radScale = obs.radius / 0.85;
        cg.scale.set(radScale, 1, radScale);
        const body = cg.getObjectByName('coverBody') as THREE.Mesh;
        const cap = cg.getObjectByName('coverCap') as THREE.Mesh;
        if (body) {
          body.scale.y = h;
          body.position.y = 0.36 + h / 2;
        }
        if (cap) {
          cap.position.y = 0.36 + h + 0.12;
        }
      } else {
        cg.visible = false;
      }
    }
    lastCoverCount = coverObstacles.length;
  };

  // 7. Central Floating Reward Orb & Pedestal
  const rewardGroup = new THREE.Group();
  rewardGroup.position.set(REWARD_ORB_POS.x, 0, REWARD_ORB_POS.z);
  rewardGroup.visible = false;

  const rewardBase = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.28, 12), copingMat);
  rewardBase.position.y = 0.14;
  const rewardOrbMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.3,
  });
  const rewardOrbMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), rewardOrbMat);
  rewardOrbMesh.position.y = 1.45;
  const rewardRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rewardRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.32, 28), rewardRingMat);
  rewardRing.rotation.x = -Math.PI / 2;
  rewardRing.position.y = 0.04;
  rewardGroup.add(rewardBase, rewardOrbMesh, rewardRing);
  group.add(rewardGroup);

  // 8. Room 5 Wayfarer Shop Props (Merchant NPC + 3 Shop Pedestals + Healing Fountain)
  const shopGroup = new THREE.Group();
  shopGroup.visible = false;
  group.add(shopGroup);

  // Robed Merchant NPC behind center pedestal
  const merchantGroup = new THREE.Group();
  merchantGroup.position.set(0, 0, -4.4);
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.78 });
  const mRobe = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.75, 10), cloakMat);
  mRobe.position.y = 0.88;
  mRobe.castShadow = true;
  const mHood = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), cloakMat);
  mHood.position.y = 1.82;
  const mTrim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 14), goldTrimMat);
  mTrim.rotation.x = Math.PI / 2;
  mTrim.position.y = 1.48;
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lanternMat);
  lantern.position.set(0.92, 1.95, 0.35);
  merchantGroup.add(mRobe, mHood, mTrim, lantern);
  shopGroup.add(merchantGroup);

  // 3 Shop Item Pedestals
  const shopPedestals: ShopPedestalSlot[] = [];
  for (let i = 0; i < SHOP_PEDESTAL_POSITIONS.length; i++) {
    const sp = SHOP_PEDESTAL_POSITIONS[i];
    const pg = new THREE.Group();
    pg.position.set(sp.x, 0, sp.z);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.72, 10), copingMat);
    stand.position.y = 0.36;
    stand.castShadow = true;
    const standTop = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.62, 0.1, 10), goldTrimMat);
    standTop.position.y = 0.74;

    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    const orbMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), orbMat);
    orbMesh.position.y = 1.38;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.02, 24), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.04;

    pg.add(stand, standTop, orbMesh, ringMesh);
    shopGroup.add(pg);
    shopPedestals.push({ group: pg, orbMesh, orbMat, ringMesh, ringMat });
  }

  // Healing Sanctuary Fountain
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(SHOP_FOUNTAIN_POS.x, 0, SHOP_FOUNTAIN_POS.z);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 0.56, 12), copingMat);
  basin.position.y = 0.28;
  basin.castShadow = true;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.12,
  });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.12, 12), waterMat);
  water.position.y = 0.54;
  fountainGroup.add(basin, water);
  shopGroup.add(fountainGroup);

  // 9. Pooled Interactive Weapon-Gimmick Stage Props (max 10: all 7 gimmick types)
  const stagePropPool: StagePropVisualSlot[] = [];
  const rockGeo = new THREE.DodecahedronGeometry(0.92, 0);
  const rockFissureBandGeo = new THREE.TorusGeometry(0.96, 0.085, 6, 16);
  const rockOreGeo = new THREE.OctahedronGeometry(0.32, 0);
  const crystalBaseGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const crystalMainGeo = new THREE.ConeGeometry(0.42, 1.65, 6);
  const crystalSideGeo = new THREE.ConeGeometry(0.24, 1.05, 5);
  const propRingGeo = new THREE.RingGeometry(0.86, 1.06, 24);
  const switchBaseGeo = new THREE.CylinderGeometry(0.46, 0.58, 1.08, 6);
  const switchCrystalGeo = new THREE.OctahedronGeometry(0.40, 0);

  // Shared geometries for the 4 new weapon gimmicks
  const hangTargetOuterGeo = new THREE.RingGeometry(2.38, 2.66, 32);
  const hangTargetInnerGeo = new THREE.RingGeometry(0.75, 0.92, 24);
  const hangPostGeo = new THREE.CylinderGeometry(0.11, 0.14, 4.4, 8);
  const hangBeamGeo = new THREE.BoxGeometry(1.35, 0.18, 0.22);
  const hangRopeGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.2, 6);
  const hangRopeGemGeo = new THREE.OctahedronGeometry(0.22, 0);
  const hangBlockGeo = new THREE.BoxGeometry(1.32, 0.92, 1.32);
  const hangBandGeo = new THREE.BoxGeometry(1.40, 0.18, 1.40);

  const platePadGeo = new THREE.CylinderGeometry(1.26, 1.34, 0.14, 8);
  const plateInsetGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.15, 8);
  const plateRingGeo = new THREE.RingGeometry(0.84, 1.18, 24);
  const platePylonGeo = new THREE.CylinderGeometry(0.10, 0.14, 0.52, 6);
  const plateOrbGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const plateCrystalGeo = new THREE.OctahedronGeometry(0.26, 0);

  const crackSlabGeo = new THREE.CylinderGeometry(2.04, 2.12, 0.08, 12);
  const crackFissureGeo = new THREE.BoxGeometry(3.65, 0.06, 0.15);
  const crackRingGeo = new THREE.RingGeometry(1.94, 2.16, 28);
  const crackPitHoleGeo = new THREE.CircleGeometry(1.98, 24);
  const crackPitRimGeo = new THREE.RingGeometry(1.88, 2.14, 24);
  const crackChunkGeo = new THREE.DodecahedronGeometry(0.32, 0);

  const destPillarBaseGeo = new THREE.CylinderGeometry(0.92, 1.06, 0.26, 8);
  const destPillarShaftGeo = new THREE.CylinderGeometry(0.54, 0.66, 3.1, 8);
  const destPillarBandGeo = new THREE.TorusGeometry(0.66, 0.075, 6, 14);
  const destPillarCapGeo = new THREE.BoxGeometry(1.38, 0.30, 1.38);

  const obsidianBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
    metalness: 0.22,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.78,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xd6b272,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.32,
    roughness: 0.72,
  });
  const ropeGemMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 1.75,
    roughness: 0.14,
  });
  const hangBlockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.74,
    metalness: 0.28,
  });
  const platePadMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.56,
    metalness: 0.35,
  });
  const plateInsetMat = new THREE.MeshStandardMaterial({
    color: 0x064e3b,
    roughness: 0.48,
    metalness: 0.2,
  });
  const crackSlabMat = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.9,
    metalness: 0.06,
  });
  const crackPitMat = new THREE.MeshBasicMaterial({
    color: 0x05080f,
    depthWrite: true,
  });
  const crackPitRimMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (let i = 0; i < 10; i++) {
    const slotGroup = new THREE.Group();
    slotGroup.visible = false;

    const baseShadow = new THREE.Mesh(new THREE.CircleGeometry(1.22, 16), pillarShadowMat);
    baseShadow.rotation.x = -Math.PI / 2;
    baseShadow.position.y = 0.018;
    slotGroup.add(baseShadow);

    // 9a. Cracked Rock (Hammer breach prop with bold external golden seams + protruding ore)
    const rockGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      roughness: 0.88,
      metalness: 0.08,
    });
    const rockFissureMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.15,
    });
    const rockRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rockMain = new THREE.Mesh(rockGeo, rockMat);
    rockMain.position.y = 0.82;
    rockMain.scale.set(1.02, 0.94, 1.0);
    rockMain.castShadow = true;
    rockMain.receiveShadow = true;
    const rockSub = new THREE.Mesh(rockGeo, rockMat);
    rockSub.position.set(0.52, 0.44, 0.36);
    rockSub.scale.set(0.52, 0.48, 0.52);
    rockSub.castShadow = true;
    const fissure1 = new THREE.Mesh(rockFissureBandGeo, rockFissureMat);
    fissure1.position.set(0, 0.84, 0);
    fissure1.rotation.set(0.55, 0.38, 0.48);
    const fissure2 = new THREE.Mesh(rockFissureBandGeo, rockFissureMat);
    fissure2.position.set(0, 0.82, 0);
    fissure2.rotation.set(-0.62, -0.52, -0.35);
    const rockOre = new THREE.Mesh(rockOreGeo, rockFissureMat);
    rockOre.position.set(0.04, 1.54, -0.02);
    rockOre.rotation.set(0.2, 0.5, 0.15);
    rockOre.scale.set(0.95, 1.25, 0.95);
    const rockRing = new THREE.Mesh(propRingGeo, rockRingMat);
    rockRing.rotation.x = -Math.PI / 2;
    rockRing.position.y = 0.032;
    rockRing.scale.setScalar(1.12);
    rockGroup.add(rockMain, rockSub, fissure1, fissure2, rockOre, rockRing);
    slotGroup.add(rockGroup);

    // 9b. Explosive Crystal (Dark obsidian base + vivid fiery ruby-orange spires)
    const crystalGroup = new THREE.Group();
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xea580c,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.22,
    });
    const crystalRingMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cBase = new THREE.Mesh(crystalBaseGeo, obsidianBaseMat);
    cBase.position.y = 0.22;
    cBase.scale.set(1.18, 0.42, 1.18);
    cBase.castShadow = true;
    const cMain = new THREE.Mesh(crystalMainGeo, crystalMat);
    cMain.position.y = 0.96;
    cMain.castShadow = true;
    const cLeft = new THREE.Mesh(crystalSideGeo, crystalMat);
    cLeft.position.set(-0.36, 0.62, 0.16);
    cLeft.rotation.z = 0.44;
    const cRight = new THREE.Mesh(crystalSideGeo, crystalMat);
    cRight.position.set(0.34, 0.64, -0.18);
    cRight.rotation.z = -0.4;
    cRight.rotation.x = -0.25;
    const cRing = new THREE.Mesh(propRingGeo, crystalRingMat);
    cRing.rotation.x = -Math.PI / 2;
    cRing.position.y = 0.036;
    crystalGroup.add(cBase, cMain, cLeft, cRight, cRing);
    slotGroup.add(crystalGroup);

    // 9c. Rune Switch (Longsword Sword Wave distant target)
    const switchGroup = new THREE.Group();
    const switchBase = new THREE.Mesh(switchBaseGeo, copingMat);
    switchBase.position.y = 0.54;
    switchBase.castShadow = true;
    const switchCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.75,
      roughness: 0.14,
      metalness: 0.3,
    });
    const switchCrystal = new THREE.Mesh(switchCrystalGeo, switchCrystalMat);
    switchCrystal.position.y = 1.62;
    const switchRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const switchRing = new THREE.Mesh(propRingGeo, switchRingMat);
    switchRing.rotation.x = -Math.PI / 2;
    switchRing.position.y = 0.036;
    switchGroup.add(switchBase, switchCrystal, switchRing);
    slotGroup.add(switchGroup);

    // 9d. Hanging Structure (Longsword Sever & Drop Gimmick)
    const hangingGroup = new THREE.Group();
    const hangingTargetRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hTargetOuter = new THREE.Mesh(hangTargetOuterGeo, hangingTargetRingMat);
    hTargetOuter.rotation.x = -Math.PI / 2;
    hTargetOuter.position.y = 0.034;
    const hTargetInner = new THREE.Mesh(hangTargetInnerGeo, hangingTargetRingMat);
    hTargetInner.rotation.x = -Math.PI / 2;
    hTargetInner.position.y = 0.038;

    const hPost = new THREE.Mesh(hangPostGeo, ironMat);
    hPost.position.set(1.05, 2.2, -0.35);
    hPost.castShadow = true;
    const hBeam = new THREE.Mesh(hangBeamGeo, ironMat);
    hBeam.position.set(0.45, 4.35, -0.18);
    hBeam.rotation.y = 0.25;

    const hangingRope = new THREE.Mesh(hangRopeGeo, ropeMat);
    hangingRope.position.set(0, 2.1, 0);
    const hangingRopeGem = new THREE.Mesh(hangRopeGemGeo, ropeGemMat);
    hangingRopeGem.position.set(0, 1.25, 0);

    const hangingBlock = new THREE.Group();
    hangingBlock.position.y = 3.65;
    const hCube = new THREE.Mesh(hangBlockGeo, hangBlockMat);
    hCube.castShadow = true;
    const hBand = new THREE.Mesh(hangBandGeo, goldTrimMat);
    hangingBlock.add(hCube, hBand);

    hangingGroup.add(hTargetOuter, hTargetInner, hPost, hBeam, hangingRope, hangingRopeGem, hangingBlock);
    slotGroup.add(hangingGroup);

    // 9e. Timed Chrono Plate (Twin Daggers Speed & Rapid Multi-Hit Gimmick)
    const timedPlateGroup = new THREE.Group();
    const tpBase = new THREE.Mesh(platePadGeo, platePadMat);
    tpBase.position.y = 0.07;
    tpBase.receiveShadow = true;
    const tpInset = new THREE.Mesh(plateInsetGeo, plateInsetMat);
    tpInset.position.y = 0.08;
    const timedPlateRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const timedPlateProgressRing = new THREE.Mesh(plateRingGeo, timedPlateRingMat);
    timedPlateProgressRing.rotation.x = -Math.PI / 2;
    timedPlateProgressRing.position.y = 0.165;

    const timedPlateOrbMats: THREE.MeshStandardMaterial[] = [];
    const pylonAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    for (let k = 0; k < 4; k++) {
      const ang = pylonAngles[k];
      const px = Math.cos(ang) * 1.12;
      const pz = Math.sin(ang) * 1.12;
      const pyl = new THREE.Mesh(platePylonGeo, ironMat);
      pyl.position.set(px, 0.28, pz);
      pyl.castShadow = true;
      const oMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x064e3b,
        emissiveIntensity: 0.25,
        roughness: 0.22,
      });
      timedPlateOrbMats.push(oMat);
      const orb = new THREE.Mesh(plateOrbGeo, oMat);
      orb.position.set(px, 0.64, pz);
      timedPlateGroup.add(pyl, orb);
    }

    const timedPlateCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.45,
      roughness: 0.14,
    });
    const timedPlateCrystal = new THREE.Mesh(plateCrystalGeo, timedPlateCrystalMat);
    timedPlateCrystal.position.y = 0.86;
    timedPlateGroup.add(tpBase, tpInset, timedPlateProgressRing, timedPlateCrystal);
    slotGroup.add(timedPlateGroup);

    // 9f. Cracked Floor Pitfall (Greathammer Shatter Gimmick)
    const crackedFloorGroup = new THREE.Group();
    const crackedIntactGroup = new THREE.Group();
    const crackedFissureMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    });
    const cfSlab = new THREE.Mesh(crackSlabGeo, crackSlabMat);
    cfSlab.position.y = 0.04;
    cfSlab.receiveShadow = true;
    const cfBar1 = new THREE.Mesh(crackFissureGeo, crackedFissureMat);
    cfBar1.position.y = 0.085;
    cfBar1.rotation.y = 0.35;
    const cfBar2 = new THREE.Mesh(crackFissureGeo, crackedFissureMat);
    cfBar2.position.y = 0.085;
    cfBar2.rotation.y = -0.92;
    const cfBar3 = new THREE.Mesh(crackFissureGeo, crackedFissureMat);
    cfBar3.position.y = 0.085;
    cfBar3.rotation.y = 1.68;
    const cfRing = new THREE.Mesh(crackRingGeo, crackPitRimMat);
    cfRing.rotation.x = -Math.PI / 2;
    cfRing.position.y = 0.055;
    crackedIntactGroup.add(cfSlab, cfBar1, cfBar2, cfBar3, cfRing);

    const crackedPitGroup = new THREE.Group();
    crackedPitGroup.visible = false;
    const pitHole = new THREE.Mesh(crackPitHoleGeo, crackPitMat);
    pitHole.rotation.x = -Math.PI / 2;
    pitHole.position.y = 0.032;
    const pitRim = new THREE.Mesh(crackPitRimGeo, crackPitRimMat);
    pitRim.rotation.x = -Math.PI / 2;
    pitRim.position.y = 0.042;
    crackedPitGroup.add(pitHole, pitRim);
    for (let c = 0; c < 7; c++) {
      const ang = (c / 7) * Math.PI * 2 + 0.3;
      const chunk = new THREE.Mesh(crackChunkGeo, crackSlabMat);
      chunk.position.set(Math.cos(ang) * 2.02, 0.14, Math.sin(ang) * 2.02);
      chunk.scale.set(1.1, 0.55, 0.9);
      chunk.rotation.set(c * 0.6, ang, c * 0.4);
      crackedPitGroup.add(chunk);
    }

    crackedFloorGroup.add(crackedIntactGroup, crackedPitGroup);
    slotGroup.add(crackedFloorGroup);

    // 9g. Destructible Pillar (Greathammer Topple & Dynamic Cover Gimmick)
    const pillarGroup = new THREE.Group();
    const dpBase = new THREE.Mesh(destPillarBaseGeo, copingMat);
    dpBase.position.y = 0.13;
    dpBase.castShadow = true;
    dpBase.receiveShadow = true;

    const pillarPivot = new THREE.Group();
    pillarPivot.position.y = 0.24;
    const pillarTiltGroup = new THREE.Group();

    const dpShaftMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.72,
      metalness: 0.12,
    });
    const dpBandMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.22,
    });
    const dpShaft = new THREE.Mesh(destPillarShaftGeo, dpShaftMat);
    dpShaft.position.y = 1.55;
    dpShaft.castShadow = true;
    dpShaft.receiveShadow = true;
    const dpBand1 = new THREE.Mesh(destPillarBandGeo, dpBandMat);
    dpBand1.position.y = 1.05;
    dpBand1.rotation.set(Math.PI * 0.42, 0.2, 0.3);
    const dpBand2 = new THREE.Mesh(destPillarBandGeo, dpBandMat);
    dpBand2.position.y = 2.05;
    dpBand2.rotation.set(-Math.PI * 0.38, -0.3, -0.25);
    const dpCap = new THREE.Mesh(destPillarCapGeo, goldTrimMat);
    dpCap.position.y = 3.22;
    dpCap.castShadow = true;

    pillarTiltGroup.add(dpShaft, dpBand1, dpBand2, dpCap);
    pillarPivot.add(pillarTiltGroup);
    pillarGroup.add(dpBase, pillarPivot);
    slotGroup.add(pillarGroup);

    group.add(slotGroup);
    stagePropPool.push({
      group: slotGroup,
      baseShadow,
      rockGroup,
      rockMat,
      rockFissureMat,
      crystalGroup,
      crystalMat,
      crystalRingMat,
      switchGroup,
      switchCrystal,
      switchCrystalMat,
      switchRingMat,
      hangingGroup,
      hangingRope,
      hangingRopeGem,
      hangingBlock,
      hangingTargetRingMat,
      timedPlateGroup,
      timedPlateProgressRing,
      timedPlateRingMat,
      timedPlateOrbMats,
      timedPlateCrystal,
      timedPlateCrystalMat,
      crackedFloorGroup,
      crackedIntactGroup,
      crackedPitGroup,
      crackedFissureMat,
      pillarGroup,
      pillarPivot,
      pillarTiltGroup,
      pillarShaftMat: dpShaftMat,
      pillarBandMat: dpBandMat,
    });
  }

  // 10. Pooled Floor Hazards (max 6: recessed dark pit + brushed steel rim + crossed iron grate + retractable spikes)
  const hazardPool: FloorHazardVisualSlot[] = [];
  const hazPitGeo = new THREE.CircleGeometry(0.9, 24);
  const hazRimGeo = new THREE.TorusGeometry(0.94, 0.072, 6, 24);
  const hazBarGeo = new THREE.BoxGeometry(1.72, 0.044, 0.088);
  const hazRingGeo = new THREE.RingGeometry(0.86, 1.04, 28);
  const hazFillGeo = new THREE.CircleGeometry(0.88, 24);
  const hazSpikeGeo = new THREE.ConeGeometry(0.14, 0.88, 5);
  const hazPitMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const hazRimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.36,
    metalness: 0.72,
  });
  const hazBarMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.68,
  });

  for (let i = 0; i < 6; i++) {
    const hg = new THREE.Group();
    hg.visible = false;

    const pit = new THREE.Mesh(hazPitGeo, hazPitMat);
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.016;
    hg.add(pit);

    const rim = new THREE.Mesh(hazRimGeo, hazRimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.036;
    hg.add(rim);

    // Crossed '#' iron grate bars positioned above the pit and glow disc
    const barOffsets = [-0.42, 0, 0.42];
    for (const off of barOffsets) {
      const hBar = new THREE.Mesh(hazBarGeo, hazBarMat);
      hBar.position.set(0, 0.044, off);
      hg.add(hBar);
      const vBar = new THREE.Mesh(hazBarGeo, hazBarMat);
      vBar.rotation.y = Math.PI / 2;
      vBar.position.set(off, 0.044, 0);
      hg.add(vBar);
    }

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(hazRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.066;
    hg.add(ringMesh);

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fillMesh = new THREE.Mesh(hazFillGeo, fillMat);
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.y = 0.024;
    hg.add(fillMesh);

    const spikesGroup = new THREE.Group();
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.65,
    });
    const spikeOffsets: Array<[number, number]> = [
      [0, 0],
      [0.44, 0],
      [-0.44, 0],
      [0, 0.44],
      [0, -0.44],
      [0.32, 0.32],
      [-0.32, -0.32],
    ];
    for (const [sx, sz] of spikeOffsets) {
      const sp = new THREE.Mesh(hazSpikeGeo, spikeMat);
      sp.position.set(sx, 0.42, sz);
      spikesGroup.add(sp);
    }
    spikesGroup.position.y = -0.64;
    spikesGroup.visible = true;
    hg.add(spikesGroup);

    group.add(hg);
    hazardPool.push({
      group: hg,
      ringMesh,
      ringMat,
      fillMesh,
      fillMat,
      spikesGroup,
      spikeMat,
    });
  }

  const applyBiome = (
    biomeId: BiomeId,
    coverObstacles: CircleObstacle[],
    isShop: boolean,
  ): void => {
    const cfg = BIOME_CONFIGS[biomeId];
    const tex = textures.biomes[biomeId];

    floorMat.map = tex.stoneColor;
    floorMat.needsUpdate = true;
    wallMat.map = tex.wallColor;
    wallMat.needsUpdate = true;
    medallionMat.map = tex.medallion;
    medallionMat.needsUpdate = true;

    terraceMat.color.setHex(cfg.terraceHex);
    terraceMat.emissive.setHex(biomeId === 'caldera' ? 0x9a3412 : 0x000000);
    terraceMat.emissiveIntensity = biomeId === 'caldera' ? 0.65 : 0;

    plinthMat.color.setHex(biomeId === 'caldera' ? 0x453c4a : cfg.pillarShaftHex);
    copingMat.color.setHex(cfg.copingHex);
    pillarShaftMat.color.setHex(cfg.pillarShaftHex);
    borderTrimMat.color.setHex(cfg.trimHex);
    crystalMat.color.setHex(cfg.crystalHex);
    crystalMat.emissive.setHex(cfg.crystalEmissiveHex);

    // Position pooled interior cover pillars + fallen rubble
    syncCoverPool(coverObstacles);

    shopGroup.visible = isShop;
  };

  const updateDynamicProps = (run: RunSimState, elapsed: number): void => {
    // Sync cover pool dynamically whenever a toppled pillar spawns fallen rubble
    if (run.coverObstacles.length !== lastCoverCount) {
      syncCoverPool(run.coverObstacles);
    }
    // 1. Floating perimeter crystals
    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      const baseY = (c.userData.baseY as number) || 3;
      const phase = (c.userData.phase as number) || 0;
      c.position.y = baseY + Math.sin(elapsed * 2.1 + phase) * 0.14;
      c.rotation.y = elapsed * 0.8 + phase;
    }

    // 2. Twin North Exit Doors (hidden in tutorial & floor_clear_choice)
    for (let i = 0; i < doorSlots.length; i++) {
      const slot = doorSlots[i];
      const doorData = run.doors[i];
      if (!doorData) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.barsGroup.visible = !doorData.unlocked;
      slot.portalMesh.visible = doorData.unlocked;

      const colorNum = parseInt(doorData.accentColor.replace('#', ''), 16) || 0x38bdf8;
      slot.emblemMat.color.setHex(colorNum);
      slot.emblemMat.emissive.setHex(colorNum);
      slot.emblemMat.emissiveIntensity = doorData.unlocked
        ? doorData.isFloorPortal
          ? 2.2
          : 1.55
        : 0.45;
      slot.emblemMesh.rotation.y = elapsed * (doorData.unlocked ? 2.4 : 0.7);
      slot.emblemMesh.position.y = 4.42 + Math.sin(elapsed * 2.6 + i) * 0.14;

      if (doorData.unlocked) {
        slot.portalMat.color.setHex(colorNum);
        slot.portalMat.opacity = 0.68 + Math.sin(elapsed * 5 + i) * 0.16;
      }
    }

    // 3. Central Reward Orb
    rewardGroup.visible = run.rewardOrb.active && !run.rewardOrb.claimed;
    if (rewardGroup.visible) {
      const orbColor = parseInt(run.rewardOrb.accentColor.replace('#', ''), 16) || 0x38bdf8;
      rewardOrbMat.color.setHex(orbColor);
      rewardOrbMat.emissive.setHex(orbColor);
      rewardRingMat.color.setHex(orbColor);
      rewardOrbMesh.position.y = 1.45 + Math.sin(elapsed * 3.4) * 0.22;
      rewardOrbMesh.rotation.y = elapsed * 2.1;
      rewardOrbMesh.rotation.x = elapsed * 0.9;
      rewardRing.scale.setScalar(1 + Math.sin(elapsed * 5) * 0.08);
    }

    // 4. Shop Pedestals & Fountain
    if (shopGroup.visible) {
      lantern.position.y = 1.95 + Math.sin(elapsed * 2.8) * 0.14;
      waterMat.emissiveIntensity = run.fountainUsed ? 0.12 : 1.35 + Math.sin(elapsed * 4) * 0.2;
      waterMat.color.setHex(run.fountainUsed ? 0x64748b : 0x34d399);

      for (let i = 0; i < shopPedestals.length; i++) {
        const pSlot = shopPedestals[i];
        const item = run.shopItems[i];
        if (!item || item.purchased) {
          pSlot.orbMesh.visible = false;
          pSlot.ringMesh.visible = false;
        } else {
          const itemHex = parseInt(item.accentColor.replace('#', ''), 16) || 0xfbbf24;
          pSlot.orbMesh.visible = true;
          pSlot.ringMesh.visible = true;
          pSlot.orbMat.color.setHex(itemHex);
          pSlot.orbMat.emissive.setHex(itemHex);
          pSlot.ringMat.color.setHex(itemHex);
          pSlot.orbMesh.position.y = 1.38 + Math.sin(elapsed * 3.2 + i) * 0.14;
          pSlot.orbMesh.rotation.y = elapsed * 1.9 + i;
        }
      }
    }

    // 5. Interactive Stage Props (all 7 weapon-gimmick props)
    for (let i = 0; i < stagePropPool.length; i++) {
      const slot = stagePropPool[i];
      const prop = run.stageProps[i];
      if (!prop || !prop.active) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(prop.x, 0, prop.z);

      const flash = prop.hitFlashTimer > 0 ? Math.min(1, prop.hitFlashTimer / 0.14) : 0;
      const shake = flash > 0 ? Math.sin(elapsed * 75) * 0.08 * flash : 0;
      slot.group.position.x = prop.x + shake;

      slot.baseShadow.visible = prop.kind !== 'cracked_floor' && prop.kind !== 'timed_plate';
      slot.rockGroup.visible = prop.kind === 'cracked_rock';
      slot.crystalGroup.visible = prop.kind === 'explosive_crystal';
      slot.switchGroup.visible = prop.kind === 'rune_switch';
      slot.hangingGroup.visible = prop.kind === 'hanging_structure';
      slot.timedPlateGroup.visible = prop.kind === 'timed_plate';
      slot.crackedFloorGroup.visible = prop.kind === 'cracked_floor';
      slot.pillarGroup.visible = prop.kind === 'destructible_pillar';

      if (prop.kind === 'cracked_rock') {
        const hpRatio = prop.hp / Math.max(1, prop.maxHp);
        const s = 0.85 + 0.15 * hpRatio;
        slot.rockGroup.scale.set(s * (1 + flash * 0.12), s * (1 - flash * 0.08), s * (1 + flash * 0.12));
        slot.rockMat.emissive.setHex(flash > 0.45 ? 0xffffff : flash > 0 ? 0xfef08a : 0x000000);
        slot.rockMat.emissiveIntensity = flash > 0.45 ? 3.2 : flash * 1.8;
        const fissureHex = prop.rewardHint === 'heal' ? 0x34d399 : 0xf59e0b;
        slot.rockFissureMat.emissive.setHex(fissureHex);
        slot.rockFissureMat.emissiveIntensity = 1.15 + Math.sin(elapsed * 4.5 + i) * 0.45 + (1 - hpRatio) * 1.2 + flash * 2.0;
      } else if (prop.kind === 'explosive_crystal') {
        const pulse = 1 + Math.sin(elapsed * 6.5 + i) * 0.06;
        slot.crystalGroup.scale.setScalar(pulse + flash * 0.18);
        slot.crystalMat.emissive.setHex(flash > 0.45 ? 0xffffff : 0xea580c);
        slot.crystalMat.emissiveIntensity = flash > 0.45 ? 3.4 : 0.82 + Math.sin(elapsed * 7 + i) * 0.25 + flash * 2.0;
        slot.crystalRingMat.opacity = 0.55 + Math.sin(elapsed * 6 + i) * 0.22;
      } else if (prop.kind === 'rune_switch') {
        slot.switchCrystal.position.y = 1.62 + Math.sin(elapsed * 3.4 + i) * 0.14;
        slot.switchCrystal.rotation.y = elapsed * (prop.triggered ? 0.6 : 2.6);
        if (prop.triggered) {
          slot.switchCrystalMat.color.setHex(0x64748b);
          slot.switchCrystalMat.emissive.setHex(0x1e293b);
          slot.switchCrystalMat.emissiveIntensity = 0.25;
          slot.switchRingMat.color.setHex(0x475569);
          slot.switchRingMat.opacity = 0.25;
        } else {
          slot.switchCrystalMat.color.setHex(0x38bdf8);
          slot.switchCrystalMat.emissive.setHex(flash > 0.45 ? 0xffffff : 0x0284c7);
          slot.switchCrystalMat.emissiveIntensity = flash > 0.45 ? 3.2 : 1.15 + Math.sin(elapsed * 5) * 0.32 + flash * 1.8;
          slot.switchRingMat.color.setHex(0x0284c7);
          slot.switchRingMat.opacity = 0.72 + Math.sin(elapsed * 5) * 0.18;
        }
      } else if (prop.kind === 'hanging_structure') {
        const falling = prop.triggered;
        const fp = prop.fallProgress ?? 0;
        slot.hangingRope.visible = !falling;
        slot.hangingRopeGem.visible = !falling;
        slot.hangingRopeGem.rotation.y = elapsed * 3.2;
        if (!falling) {
          const sway = Math.sin(elapsed * 2.2 + i) * 0.08;
          slot.hangingBlock.position.set(sway, 3.65 + Math.cos(elapsed * 2.2 + i) * 0.05, 0);
          slot.hangingBlock.rotation.z = -sway * 0.35;
          slot.hangingBlock.scale.set(1, 1, 1);
          slot.hangingTargetRingMat.color.setHex(0x38bdf8);
          slot.hangingTargetRingMat.opacity = 0.56 + Math.sin(elapsed * 4.5 + i) * 0.16;
        } else {
          const gravityEase = Math.min(1, fp * fp);
          slot.hangingBlock.position.set(0, THREE.MathUtils.lerp(3.65, 0.48, gravityEase), 0);
          slot.hangingBlock.rotation.z = 0;
          const squash = fp >= 1 ? 1.12 : 1;
          slot.hangingBlock.scale.set(squash, fp >= 1 ? 0.84 : 1, squash);
          slot.hangingTargetRingMat.color.setHex(fp >= 1 ? 0x64748b : 0xf97316);
          slot.hangingTargetRingMat.opacity = fp >= 1 ? 0.18 : 0.88;
        }
      } else if (prop.kind === 'timed_plate') {
        const charges = prop.chargeCount ?? 0;
        const winTimer = prop.windowTimer ?? 0;
        const maxWin = prop.maxWindowTimer ?? 5.2;
        const winRatio = winTimer > 0 ? Math.max(0.05, Math.min(1, winTimer / maxWin)) : 1;

        slot.timedPlateCrystal.position.y = 0.86 + Math.sin(elapsed * 4 + i) * 0.12;
        slot.timedPlateCrystal.rotation.y = elapsed * (winTimer > 0 ? 5.2 : 1.8);

        for (let k = 0; k < slot.timedPlateOrbMats.length; k++) {
          const lit = prop.triggered || k < charges;
          const om = slot.timedPlateOrbMats[k];
          om.color.setHex(lit ? 0x6ee7b7 : 0x334155);
          om.emissive.setHex(lit ? 0x10b981 : 0x064e3b);
          om.emissiveIntensity = lit ? 2.1 : 0.2;
        }

        if (prop.triggered) {
          slot.timedPlateRingMat.color.setHex(0x475569);
          slot.timedPlateRingMat.opacity = 0.24;
          slot.timedPlateProgressRing.scale.setScalar(1);
          slot.timedPlateCrystalMat.emissiveIntensity = 0.25;
        } else if (winTimer > 0) {
          slot.timedPlateRingMat.color.setHex(winRatio < 0.35 ? 0xfbbf24 : 0x34d399);
          slot.timedPlateRingMat.opacity = 0.92;
          slot.timedPlateProgressRing.scale.setScalar(0.35 + winRatio * 0.65);
          slot.timedPlateCrystalMat.emissive.setHex(flash > 0.45 ? 0xffffff : 0x10b981);
          slot.timedPlateCrystalMat.emissiveIntensity = flash > 0.45 ? 3.2 : 2.0 + Math.sin(elapsed * 16) * 0.4;
        } else {
          slot.timedPlateRingMat.color.setHex(0x10b981);
          slot.timedPlateRingMat.opacity = 0.62 + Math.sin(elapsed * 4 + i) * 0.16;
          slot.timedPlateProgressRing.scale.setScalar(1);
          slot.timedPlateCrystalMat.emissive.setHex(flash > 0.45 ? 0xffffff : 0x10b981);
          slot.timedPlateCrystalMat.emissiveIntensity = flash > 0.45 ? 3.2 : 1.25 + flash * 1.6;
        }
      } else if (prop.kind === 'cracked_floor') {
        const isOpen = Boolean(prop.pitOpen);
        slot.crackedIntactGroup.visible = !isOpen;
        slot.crackedPitGroup.visible = isOpen;
        if (!isOpen) {
          slot.crackedFissureMat.emissive.setHex(flash > 0.45 ? 0xffffff : 0xf59e0b);
          slot.crackedFissureMat.emissiveIntensity = flash > 0.45 ? 3.2 : 1.15 + Math.sin(elapsed * 5 + i) * 0.35 + flash * 1.8;
        }
      } else if (prop.kind === 'destructible_pillar') {
        const fp = prop.fallProgress ?? 0;
        const fallEase = Math.min(1, fp * fp);
        slot.pillarPivot.rotation.y = prop.fallAngle ?? 0;
        slot.pillarTiltGroup.rotation.x = prop.triggered ? fallEase * (Math.PI * 0.49) : 0;
        slot.pillarShaftMat.emissive.setHex(flash > 0.45 ? 0xffffff : flash > 0 ? 0xfef08a : 0x000000);
        slot.pillarShaftMat.emissiveIntensity = flash > 0.45 ? 3.0 : flash * 1.6;
        slot.pillarBandMat.emissiveIntensity = prop.triggered
          ? 0.2
          : 1.2 + Math.sin(elapsed * 5 + i) * 0.4 + flash * 2.0;
      }
    }

    // 6. Cyclic Floor Hazards (idle -> warning -> active -> disabled)
    for (let i = 0; i < hazardPool.length; i++) {
      const slot = hazardPool[i];
      const haz = run.floorHazards[i];
      if (!haz) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      slot.group.position.set(haz.x, 0, haz.z);
      slot.group.scale.set(haz.radius, 1, haz.radius);

      if (haz.phase === 'disabled') {
        slot.ringMat.color.setHex(0x38bdf8);
        slot.ringMat.opacity = 0.48;
        slot.fillMat.color.setHex(0x0ea5e9);
        slot.fillMat.opacity = 0.14;
        slot.spikesGroup.visible = false;
      } else if (haz.phase === 'idle') {
        slot.ringMat.color.setHex(0x94a3b8);
        slot.ringMat.opacity = 0.52;
        slot.fillMat.color.setHex(0x475569);
        slot.fillMat.opacity = 0.08;
        slot.spikesGroup.visible = true;
        slot.spikesGroup.position.y = -0.64;
        slot.spikeMat.emissiveIntensity = 0.35;
      } else if (haz.phase === 'warning') {
        const prog = Math.min(1, haz.timer / Math.max(0.01, haz.warningDuration));
        slot.ringMat.color.setHex(0xfbbf24);
        slot.ringMat.opacity = 0.85 + Math.sin(elapsed * 22) * 0.14;
        slot.fillMat.color.setHex(0xf97316);
        slot.fillMat.opacity = 0.24 + prog * 0.36;
        slot.fillMesh.scale.setScalar(0.35 + prog * 0.65);
        slot.spikesGroup.visible = true;
        slot.spikesGroup.position.y = -0.58 + prog * 0.32;
        slot.spikeMat.emissiveIntensity = 0.75 + prog * 0.85;
      } else {
        // active
        slot.ringMat.color.setHex(0xef4444);
        slot.ringMat.opacity = 0.96;
        slot.fillMat.color.setHex(0xdc2626);
        slot.fillMat.opacity = 0.56;
        slot.fillMesh.scale.setScalar(1);
        slot.spikesGroup.visible = true;
        slot.spikesGroup.position.y = 0.04 + Math.sin(elapsed * 30) * 0.04;
        slot.spikeMat.emissiveIntensity = 1.65;
      }
    }
  };

  return {
    group,
    crystals,
    applyBiome,
    updateDynamicProps,
  };
}
