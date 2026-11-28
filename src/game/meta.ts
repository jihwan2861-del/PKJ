import type { MetaSaveData, MetaUpgradeConfig, MetaUpgradeId, RunSummary } from './types';

export const META_STORAGE_KEY = 'weapon_shift_meta_v1';

export const META_UPGRADE_CONFIGS: readonly MetaUpgradeConfig[] = [
  {
    id: 'vitality',
    name: '불멸의 활력',
    maxLevel: 5,
    baseCost: 15,
    costStep: 12,
    summary: (lvl) => `최대 체력 +${lvl * 15}`,
    nextBonusLabel: '최대 체력 +15',
  },
  {
    id: 'might',
    name: '전사의 단련',
    maxLevel: 5,
    baseCost: 18,
    costStep: 15,
    summary: (lvl) => `모든 무기 피해 +${lvl * 8}%`,
    nextBonusLabel: '무기 피해 +8%',
  },
  {
    id: 'celerity',
    name: '신속의 문장',
    maxLevel: 4,
    baseCost: 20,
    costStep: 16,
    summary: (lvl) => `대시 충전 속도 +${lvl * 12}%`,
    nextBonusLabel: '대시 회복 +12%',
  },
  {
    id: 'fortune',
    name: '황금의 축복',
    maxLevel: 4,
    baseCost: 16,
    costStep: 14,
    summary: (lvl) => `런 시작 골드 +${lvl * 30}`,
    nextBonusLabel: '시작 골드 +30',
  },
  {
    id: 'defiance',
    name: '죽음 저항',
    maxLevel: 2,
    baseCost: 35,
    costStep: 45,
    summary: (lvl) => (lvl > 0 ? `치명상 시 체력 50%로 부활 (${lvl}회)` : '미개방'),
    nextBonusLabel: '부활 +1회 (HP 50%)',
  },
];

export function createDefaultMetaSave(): MetaSaveData {
  return {
    version: 2,
    shards: 0,
    upgrades: {
      vitality: 0,
      might: 0,
      celerity: 0,
      fortune: 0,
      defiance: 0,
    },
    runsAttempted: 0,
    runsCompleted: 0,
    bestRoomReached: 0,
    bestFloorReached: 0,
    bestClearSeconds: null,
    tutorialCompleted: false,
  };
}

export function getMetaUpgradeCost(id: MetaUpgradeId, currentLevel: number): number {
  const cfg = META_UPGRADE_CONFIGS.find((u) => u.id === id);
  if (!cfg) return 9999;
  return cfg.baseCost + currentLevel * cfg.costStep;
}

export function loadMetaSave(storage?: Pick<Storage, 'getItem'>): MetaSaveData {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return createDefaultMetaSave();

  try {
    const raw = store.getItem(META_STORAGE_KEY);
    if (!raw) return createDefaultMetaSave();
    const parsed = JSON.parse(raw) as Partial<MetaSaveData>;
    const def = createDefaultMetaSave();

    const upgrades: Record<MetaUpgradeId, number> = {
      vitality: Math.max(0, Math.min(5, Math.floor(Number(parsed.upgrades?.vitality ?? 0)))),
      might: Math.max(0, Math.min(5, Math.floor(Number(parsed.upgrades?.might ?? 0)))),
      celerity: Math.max(0, Math.min(4, Math.floor(Number(parsed.upgrades?.celerity ?? 0)))),
      fortune: Math.max(0, Math.min(4, Math.floor(Number(parsed.upgrades?.fortune ?? 0)))),
      defiance: Math.max(0, Math.min(2, Math.floor(Number(parsed.upgrades?.defiance ?? 0)))),
    };

    return {
      version: 2,
      shards: Math.max(0, Math.floor(Number(parsed.shards ?? def.shards))),
      upgrades,
      runsAttempted: Math.max(0, Math.floor(Number(parsed.runsAttempted ?? 0))),
      runsCompleted: Math.max(0, Math.floor(Number(parsed.runsCompleted ?? 0))),
      bestRoomReached: Math.max(0, Math.floor(Number(parsed.bestRoomReached ?? 0))),
      bestFloorReached: Math.max(0, Math.floor(Number(parsed.bestFloorReached ?? 0))),
      bestClearSeconds:
        typeof parsed.bestClearSeconds === 'number' && Number.isFinite(parsed.bestClearSeconds)
          ? parsed.bestClearSeconds
          : null,
      tutorialCompleted: Boolean(parsed.tutorialCompleted ?? false),
    };
  } catch {
    return createDefaultMetaSave();
  }
}

export function saveMetaSave(data: MetaSaveData, storage?: Pick<Storage, 'setItem'>): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(META_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota / private browsing errors silently
  }
}

export function purchaseMetaUpgrade(
  current: MetaSaveData,
  id: MetaUpgradeId,
): { next: MetaSaveData; purchased: boolean } {
  const cfg = META_UPGRADE_CONFIGS.find((u) => u.id === id);
  if (!cfg) return { next: current, purchased: false };

  const curLevel = current.upgrades[id] ?? 0;
  if (curLevel >= cfg.maxLevel) {
    return { next: current, purchased: false };
  }

  const cost = getMetaUpgradeCost(id, curLevel);
  if (current.shards < cost) {
    return { next: current, purchased: false };
  }

  const next: MetaSaveData = {
    ...current,
    shards: current.shards - cost,
    upgrades: {
      ...current.upgrades,
      [id]: curLevel + 1,
    },
  };
  return { next, purchased: true };
}

export function markTutorialCompleted(current: MetaSaveData): {
  next: MetaSaveData;
  bonusShards: number;
} {
  if (current.tutorialCompleted) {
    return { next: current, bonusShards: 0 };
  }
  const bonusShards = 15;
  return {
    next: {
      ...current,
      tutorialCompleted: true,
      shards: current.shards + bonusShards,
    },
    bonusShards,
  };
}

export function recordRunCompletion(current: MetaSaveData, summary: RunSummary): MetaSaveData {
  const bestRoom = Math.max(current.bestRoomReached, summary.totalRoomsCleared || summary.roomReached);
  const bestFloor = Math.max(current.bestFloorReached, summary.floorReached);
  let bestClear = current.bestClearSeconds;
  if (summary.victory) {
    bestClear =
      bestClear === null
        ? Math.round(summary.elapsedSeconds)
        : Math.min(bestClear, Math.round(summary.elapsedSeconds));
  }

  return {
    ...current,
    shards: current.shards + summary.shardsEarned,
    runsAttempted: current.runsAttempted + 1,
    runsCompleted: current.runsCompleted + (summary.victory ? 1 : 0),
    bestRoomReached: bestRoom,
    bestFloorReached: bestFloor,
    bestClearSeconds: bestClear,
  };
}
