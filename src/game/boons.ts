import type {
  ActiveBoon,
  BoonDefinition,
  BoonId,
  BoonOffer,
  BoonRarity,
  ComputedPlayerStats,
  MetaSaveData,
} from './types';

export const RARITY_SCALE: Record<BoonRarity, number> = {
  common: 1.0,
  rare: 1.35,
  epic: 1.75,
};

export const RARITY_LABELS: Record<BoonRarity, string> = {
  common: '일반',
  rare: '희귀',
  epic: '영웅',
};

export const RARITY_COLORS: Record<BoonRarity, string> = {
  common: '#cbd5e1',
  rare: '#38bdf8',
  epic: '#f59e0b',
};

function scaleInt(base: number, rarity: BoonRarity): number {
  return Math.round(base * RARITY_SCALE[rarity]);
}

export const BOON_CATALOG: Record<BoonId, BoonDefinition> = {
  // --- 1. SHIFT SYNERGY BOONS ---
  shift_surge: {
    id: 'shift_surge',
    name: '시프트 파열',
    category: 'shift',
    categoryLabel: '시프트 연계',
    accentColor: '#38bdf8',
    shortTag: '시프트 피해↑',
    description: (r) => `시프트 어택(Q/E 연계) 피해량이 +${scaleInt(32, r)}% 증가합니다.`,
  },
  shift_lightning: {
    id: 'shift_lightning',
    name: '폭풍 전환 낙뢰',
    category: 'shift',
    categoryLabel: '시프트 연계',
    accentColor: '#60a5fa',
    shortTag: '시프트 낙뢰',
    description: (r) =>
      `공격 중 무기 전환(시프트 강타) 시 가장 가까운 적에게 ${scaleInt(28, r)} 마법 낙뢰를 내리칩니다. (재사용 2.2초)`,
  },
  shift_momentum: {
    id: 'shift_momentum',
    name: '연쇄 공명',
    category: 'shift',
    categoryLabel: '시프트 연계',
    accentColor: '#22d3ee',
    shortTag: '체인 증폭',
    description: (r) => `SHIFT CHAIN 1회마다 모든 공격 피해가 +${scaleInt(6, r)}% 누적됩니다. (최대 6중첩)`,
  },
  shift_haste: {
    id: 'shift_haste',
    name: '신속의 조율',
    category: 'shift',
    categoryLabel: '시프트 연계',
    accentColor: '#34d399',
    shortTag: '전환 쿨감',
    description: (r) => `무기 전환(Q/E) 쿨타임이 ${scaleInt(20, r)}% 단축됩니다.`,
  },

  // --- 2. WEAPON POWER BOONS ---
  weapon_might: {
    id: 'weapon_might',
    name: '태양의 맹격',
    category: 'weapon',
    categoryLabel: '무기 강화',
    accentColor: '#f59e0b',
    shortTag: '공격력↑',
    description: (r) => `모든 무기 공격의 기본 피해량이 +${scaleInt(15, r)}% 증가합니다.`,
  },
  weapon_crit: {
    id: 'weapon_crit',
    name: '사냥꾼의 일섬',
    category: 'weapon',
    categoryLabel: '무기 강화',
    accentColor: '#fbbf24',
    shortTag: '치명타',
    description: (r) => `치명타 확률 +${scaleInt(15, r)}%를 얻어 적중 시 1.7배 피해를 입힙니다.`,
  },
  weapon_reach: {
    id: 'weapon_reach',
    name: '거인의 여진',
    category: 'weapon',
    categoryLabel: '무기 강화',
    accentColor: '#fb923c',
    shortTag: '범위↑',
    description: (r) => `모든 공격 사거리 및 충격파 반경이 +${scaleInt(12, r)}% 확대됩니다.`,
  },
  weapon_vampiric: {
    id: 'weapon_vampiric',
    name: '선혈의 칼날',
    category: 'weapon',
    categoryLabel: '무기 강화',
    accentColor: '#f43f5e',
    shortTag: '흡혈',
    description: (r) => `공격 적중 시 체력을 ${r === 'epic' ? 3 : r === 'rare' ? 2 : 1} 회복합니다.`,
  },

  // --- 3. MOBILITY & SURVIVAL BOONS ---
  mobility_extra_dash: {
    id: 'mobility_extra_dash',
    name: '질풍의 발걸음',
    category: 'mobility',
    categoryLabel: '기동 · 생존',
    accentColor: '#10b981',
    shortTag: '대시 +1',
    description: (r) =>
      `최대 대시 충전 +1회 및 대시 회복 속도가 +${scaleInt(15, r)}% 빨라집니다.`,
  },
  mobility_ambush: {
    id: 'mobility_ambush',
    name: '그림자 반격',
    category: 'mobility',
    categoryLabel: '기동 · 생존',
    accentColor: '#a78bfa',
    shortTag: '대시 후 강타',
    description: (r) => `대시 직후 1.2초 내 첫 공격의 피해량이 +${scaleInt(35, r)}% 증가합니다.`,
  },
  mobility_nova: {
    id: 'mobility_nova',
    name: '폭발 도약',
    category: 'mobility',
    categoryLabel: '기동 · 생존',
    accentColor: '#f97316',
    shortTag: '대시 충격파',
    description: (r) => `회피 대시 시작 위치에 반경 2.6m, ${scaleInt(24, r)} 피해의 충격파를 방출합니다.`,
  },
  mobility_vitality: {
    id: 'mobility_vitality',
    name: '성소의 축복',
    category: 'mobility',
    categoryLabel: '기동 · 생존',
    accentColor: '#ec4899',
    shortTag: '최대 HP↑',
    description: (r) => `최대 체력이 +${scaleInt(30, r)} 증가하고 즉시 동일량 회복됩니다.`,
  },
};

const ALL_BOON_IDS: readonly BoonId[] = Object.keys(BOON_CATALOG) as BoonId[];

export function rollBoonRarity(roomIndex: number, rng: () => number = Math.random): BoonRarity {
  const epicChance = Math.min(0.32, 0.08 + roomIndex * 0.035);
  const rareChance = Math.min(0.45, 0.25 + roomIndex * 0.03);
  const roll = rng();
  if (roll < epicChance) return 'epic';
  if (roll < epicChance + rareChance) return 'rare';
  return 'common';
}

export function rollBoonOffers(
  activeBoons: readonly ActiveBoon[],
  roomIndex: number,
  rng: () => number = Math.random,
): BoonOffer[] {
  const ownedIds = new Set(activeBoons.map((b) => b.id));
  // Prefer unowned boons first, then allow upgrades/duplicates if pool runs low
  const unowned = ALL_BOON_IDS.filter((id) => !ownedIds.has(id));
  const pool = unowned.length >= 3 ? [...unowned] : [...ALL_BOON_IDS];

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Ensure at least 1 shift-synergy boon appears when possible for WEAPON SHIFT identity
  const picked = pool.slice(0, 3);
  const hasShift = picked.some((id) => BOON_CATALOG[id].category === 'shift');
  if (!hasShift) {
    const shiftCandidate = pool.find((id, idx) => idx >= 3 && BOON_CATALOG[id].category === 'shift');
    if (shiftCandidate) {
      picked[0] = shiftCandidate;
    }
  }

  return picked.map((id) => {
    const def = BOON_CATALOG[id];
    const rarity = rollBoonRarity(roomIndex, rng);
    return {
      id: def.id,
      name: def.name,
      category: def.category,
      categoryLabel: def.categoryLabel,
      rarity,
      rarityLabel: RARITY_LABELS[rarity],
      accentColor: def.accentColor,
      description: def.description(rarity),
    };
  });
}

export function computePlayerStats(
  activeBoons: readonly ActiveBoon[],
  meta: MetaSaveData,
  shiftChainCount: number,
): ComputedPlayerStats {
  let damageMultiplier = 1 + (meta.upgrades.might ?? 0) * 0.07;
  let shiftBonusMultiplier = 1.25; // Base Shift Strike +25%
  let critChance = 0.05;
  const critMultiplier = 1.7;
  let aoeScale = 1.0;
  let shiftCooldownMultiplier = 1.0;
  let dashRechargeMultiplier = 1 + (meta.upgrades.celerity ?? 0) * 0.12;
  let extraDashCharges = 0;
  let lifeStealOnHit = 0;
  let hasShiftLightning = false;
  let shiftLightningDamage = 0;
  let hasDashNova = false;
  let dashNovaDamage = 0;
  let postDashBonusDamage = 0;
  let shiftChainDamagePerStack = 0;
  let bonusMaxHp = (meta.upgrades.vitality ?? 0) * 15;

  for (let i = 0; i < activeBoons.length; i++) {
    const b = activeBoons[i];
    const s = RARITY_SCALE[b.rarity];
    switch (b.id) {
      case 'shift_surge':
        shiftBonusMultiplier += 0.30 * s;
        break;
      case 'shift_lightning':
        hasShiftLightning = true;
        shiftLightningDamage += Math.round(28 * s);
        break;
      case 'shift_momentum':
        shiftChainDamagePerStack += 0.06 * s;
        break;
      case 'shift_haste':
        shiftCooldownMultiplier *= Math.max(0.55, 1 - 0.20 * s);
        break;
      case 'weapon_might':
        damageMultiplier += 0.15 * s;
        break;
      case 'weapon_crit':
        critChance = Math.min(0.8, critChance + 0.15 * s);
        break;
      case 'weapon_reach':
        aoeScale += 0.12 * s;
        break;
      case 'weapon_vampiric':
        lifeStealOnHit += b.rarity === 'epic' ? 3 : b.rarity === 'rare' ? 2 : 1;
        break;
      case 'mobility_extra_dash':
        extraDashCharges += 1;
        dashRechargeMultiplier += 0.15 * s;
        break;
      case 'mobility_ambush':
        postDashBonusDamage += 0.32 * s;
        break;
      case 'mobility_nova':
        hasDashNova = true;
        dashNovaDamage += Math.round(24 * s);
        break;
      case 'mobility_vitality':
        bonusMaxHp += Math.round(30 * s);
        break;
    }
  }

  // Apply Shift Chain Momentum stacks (capped at 6 stacks for fair late-game scaling)
  if (shiftChainDamagePerStack > 0 && shiftChainCount > 0) {
    damageMultiplier += Math.min(6, shiftChainCount) * shiftChainDamagePerStack;
  }

  return {
    damageMultiplier,
    shiftBonusMultiplier,
    critChance,
    critMultiplier,
    aoeScale,
    shiftCooldownMultiplier: Math.max(0.55, shiftCooldownMultiplier),
    dashRechargeMultiplier,
    extraDashCharges,
    lifeStealOnHit,
    hasShiftLightning,
    shiftLightningDamage,
    hasDashNova,
    dashNovaDamage,
    postDashBonusDamage,
    shiftChainDamagePerStack,
    bonusMaxHp,
  };
}
