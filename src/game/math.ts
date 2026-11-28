import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  ARENA_PILLARS,
  ARENA_WALL_INSET,
  CAMERA_AZIMUTH_DEG,
  HP_TRAIL_DRAIN_RATIO_PER_SEC,
  WEAPON_ORDER,
} from './constants';
import type { CircleObstacle, SlashStyle, Vec2, WeaponId } from './types';

const DEG_TO_RAD = Math.PI / 180;

export function cycleWeaponId(current: WeaponId, dir: -1 | 1): WeaponId {
  const idx = WEAPON_ORDER.indexOf(current);
  const len = WEAPON_ORDER.length;
  const nextIdx = (idx + dir + len) % len;
  return WEAPON_ORDER[nextIdx];
}

export function screenInputToWorldDir(
  screenX: number,
  screenY: number,
  azimuthDeg: number = CAMERA_AZIMUTH_DEG,
): Vec2 {
  if (screenX === 0 && screenY === 0) {
    return { x: 0, z: 0 };
  }

  const az = azimuthDeg * DEG_TO_RAD;
  const sinA = Math.sin(az);
  const cosA = Math.cos(az);

  const fwdX = -sinA;
  const fwdZ = -cosA;
  const rightX = cosA;
  const rightZ = -sinA;

  let wx = rightX * screenX + fwdX * screenY;
  let wz = rightZ * screenX + fwdZ * screenY;

  const len = Math.hypot(wx, wz);
  if (len > 1e-6) {
    wx /= len;
    wz /= len;
  }
  return { x: wx, z: wz };
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDelta(from: number, to: number): number {
  return normalizeAngle(to - from);
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = angleDelta(current, target);
  const factor = 1 - Math.exp(-lambda * dt);
  return normalizeAngle(current + diff * factor);
}

export function dampScalar(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * factor;
}

export function isTargetInAttackSector(
  originX: number,
  originZ: number,
  attackAngle: number,
  range: number,
  arcAngleDeg: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
): boolean {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const distSq = dx * dx + dz * dz;
  const maxReach = range + targetRadius;

  if (distSq > maxReach * maxReach) {
    return false;
  }

  const dist = Math.sqrt(distSq);
  if (dist <= targetRadius + 0.15) {
    return true;
  }

  const fwdX = Math.sin(attackAngle);
  const fwdZ = Math.cos(attackAngle);
  const dot = (dx * fwdX + dz * fwdZ) / dist;

  const halfArcRad = arcAngleDeg * 0.5 * DEG_TO_RAD;
  const angularSlop = Math.asin(Math.min(1, targetRadius / dist)) * 0.65;
  const effectiveHalfArc = Math.min(Math.PI, halfArcRad + angularSlop);

  return dot >= Math.cos(effectiveHalfArc);
}

export function isTargetInCircleAoE(
  centerX: number,
  centerZ: number,
  aoeRadius: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
): boolean {
  const dx = targetX - centerX;
  const dz = targetZ - centerZ;
  const maxDist = aoeRadius + targetRadius;
  return dx * dx + dz * dz <= maxDist * maxDist;
}

export function resolveArenaCollision(
  x: number,
  z: number,
  radius: number,
  extraObstacles?: readonly CircleObstacle[],
): Vec2 {
  const limitX = ARENA_HALF_W - ARENA_WALL_INSET - radius;
  const limitZ = ARENA_HALF_D - ARENA_WALL_INSET - radius;

  let rx = Math.max(-limitX, Math.min(limitX, x));
  let rz = Math.max(-limitZ, Math.min(limitZ, z));

  const pushAgainst = (ox: number, oz: number, oRadius: number) => {
    const dx = rx - ox;
    const dz = rz - oz;
    const minDist = radius + oRadius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) {
        const push = (minDist - dist) / dist;
        rx += dx * push;
        rz += dz * push;
      } else {
        const toCenterLen = Math.hypot(-ox, -oz) || 1;
        rx = ox + (-ox / toCenterLen) * minDist;
        rz = oz + (-oz / toCenterLen) * minDist;
      }
    }
  };

  for (let i = 0; i < ARENA_PILLARS.length; i++) {
    const p = ARENA_PILLARS[i];
    pushAgainst(p.x, p.z, p.radius);
  }

  if (extraObstacles) {
    for (let i = 0; i < extraObstacles.length; i++) {
      const o = extraObstacles[i];
      pushAgainst(o.x, o.z, o.radius);
    }
  }

  rx = Math.max(-limitX, Math.min(limitX, rx));
  rz = Math.max(-limitZ, Math.min(limitZ, rz));

  return { x: rx, z: rz };
}

export function resolveCircleStaticPush(
  ax: number,
  az: number,
  aRadius: number,
  bx: number,
  bz: number,
  bRadius: number,
): Vec2 {
  const dx = ax - bx;
  const dz = az - bz;
  const minDist = aRadius + bRadius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { x: ax, z: az };
  }
  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    const overlap = minDist - dist;
    return {
      x: ax + (dx / dist) * overlap,
      z: az + (dz / dist) * overlap,
    };
  }
  return { x: ax, z: az + minDist };
}

export interface HpTrailStepResult {
  trailHp: number;
  trailHoldTimer: number;
}

/**
 * Pure HP bar ghost-trail update:
 * - Snaps upward immediately when healed (never lags behind recovery).
 * - Holds cleanly during the post-hit freeze beat so damage chunks pop visually.
 * - Drains smoothly toward currentHp after the hold window expires.
 */
export function stepHpTrail(
  currentHp: number,
  trailHp: number,
  trailHoldTimer: number,
  maxHp: number,
  dt: number,
): HpTrailStepResult {
  if (currentHp >= trailHp) {
    return { trailHp: currentHp, trailHoldTimer: 0 };
  }
  if (trailHoldTimer > 0) {
    return {
      trailHp,
      trailHoldTimer: Math.max(0, trailHoldTimer - dt),
    };
  }
  const drainRate = Math.max(maxHp * HP_TRAIL_DRAIN_RATIO_PER_SEC, 22);
  const nextTrail = Math.max(currentHp, trailHp - drainRate * dt);
  return {
    trailHp: nextTrail,
    trailHoldTimer: 0,
  };
}

export type CameraShakeStyle = 'heavy' | 'sharp';

export interface WeaponShakeImpulse {
  trauma: number;
  directionalKick: number;
  verticalKick: number;
  zoomPunch: number;
  style: CameraShakeStyle;
}

/**
 * Weapon-tuned swing camera shake profiles:
 * - Greathammer: seismic ground-pound vertical thud & weighty low-frequency rumble.
 * - Longsword: crisp directional slash recoil & crescent-wave launch snap.
 * - Twin Daggers: nimble minimal swing shake so heavy weapons feel unmistakably distinct.
 */
export function computeWeaponSwingShake(
  weaponId: WeaponId,
  step: 1 | 2 | 3,
  slashStyle: SlashStyle,
  isShiftStrike: boolean,
  isDashAttack: boolean,
): WeaponShakeImpulse {
  if (weaponId === 'hammer') {
    if (slashStyle === 'hammer_slam' || step === 3 || isShiftStrike) {
      return {
        trauma: isShiftStrike ? 0.40 : 0.46,
        directionalKick: 0.24,
        verticalKick: -0.30,
        zoomPunch: 0.016,
        style: 'heavy',
      };
    }
    if (isDashAttack || slashStyle === 'dash_hammer_upper') {
      return {
        trauma: 0.32,
        directionalKick: 0.22,
        verticalKick: -0.18,
        zoomPunch: 0.010,
        style: 'heavy',
      };
    }
    return {
      trauma: step === 2 ? 0.24 : 0.20,
      directionalKick: step === 2 ? 0.16 : 0.13,
      verticalKick: step === 2 ? -0.12 : -0.09,
      zoomPunch: 0.005,
      style: 'heavy',
    };
  }

  if (weaponId === 'sword') {
    if (step === 3) {
      return {
        trauma: 0.34,
        directionalKick: 0.24,
        verticalKick: -0.08,
        zoomPunch: 0.012,
        style: 'sharp',
      };
    }
    if (isShiftStrike) {
      return {
        trauma: 0.30,
        directionalKick: 0.20,
        verticalKick: -0.07,
        zoomPunch: 0.010,
        style: 'sharp',
      };
    }
    if (isDashAttack || slashStyle === 'dash_sword_thrust') {
      return {
        trauma: 0.25,
        directionalKick: 0.20,
        verticalKick: -0.04,
        zoomPunch: 0.008,
        style: 'sharp',
      };
    }
    return {
      trauma: step === 2 ? 0.17 : 0.13,
      directionalKick: step === 2 ? 0.13 : 0.10,
      verticalKick: -0.03,
      zoomPunch: 0.003,
      style: 'sharp',
    };
  }

  // Twin Daggers: stays crisp & light (finisher / dash whirl only)
  if (step === 3 || isShiftStrike) {
    return {
      trauma: 0.11,
      directionalKick: 0.08,
      verticalKick: 0,
      zoomPunch: 0.002,
      style: 'sharp',
    };
  }
  return {
    trauma: 0,
    directionalKick: 0,
    verticalKick: 0,
    zoomPunch: 0,
    style: 'sharp',
  };
}

