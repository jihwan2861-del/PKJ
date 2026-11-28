import {
  CRACKED_FLOOR_RADIUS,
  DOOR_POSITIONS,
  ENEMY_ARCHETYPES,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Z,
  REWARD_ORB_POS,
  SHOP_PEDESTAL_POSITIONS,
  STAGE_LAYOUT_POOL,
  TIMED_PLATE_HITS_REQUIRED,
  TIMED_PLATE_WINDOW,
  type StageGimmickBlueprint,
} from './constants';
import type {
  BiomeId,
  CircleObstacle,
  DoorOption,
  EnemyArchetype,
  EnemySimState,
  FloorHazardState,
  RewardKind,
  RoomType,
  ShopItem,
  StagePropKind,
  StagePropState,
} from './types';

export interface FloorBlueprint {
  floorIndex: number;
  biomeId: BiomeId;
  bossArchetype: EnemyArchetype;
  roomTypes: RoomType[];
  layoutPool: string[];
}

export interface RoomPlan {
  floorIndex: number;
  roomIndex: number;
  totalRooms: number;
  roomNodeTypes: RoomType[];
  biomeId: BiomeId;
  roomType: RoomType;
  totalWaves: number;
  layoutId: string;
  coverObstacles: CircleObstacle[];
  stageProps: StagePropState[];
  floorHazards: FloorHazardState[];
}

export const REWARD_META: Record<RewardKind, { label: string; color: string }> = {
  boon: { label: '축복 제단', color: '#38bdf8' },
  gold: { label: '황금 보물 (+80G)', color: '#fbbf24' },
  max_hp: { label: '생명의 성배 (HP +25)', color: '#f43f5e' },
  shards: { label: '영혼석 광맥 (+20)', color: '#a78bfa' },
  shop_gold: { label: '방랑 상점 (+30G)', color: '#f59e0b' },
  shop_heal: { label: '방랑 상점 (HP +35)', color: '#34d399' },
  boss: { label: '층 보스 결전', color: '#f97316' },
  floor_portal: { label: '다음 층 포털 (HP +30%)', color: '#38bdf8' },
};

let enemySeq = 1;
let propSeq = 1;
let hazardSeq = 1;

export function getFloorBlueprint(floorIndex: number): FloorBlueprint {
  const f = Math.max(1, Math.floor(floorIndex));
  if (f === 1) {
    return {
      floorIndex: 1,
      biomeId: 'courtyard',
      bossArchetype: 'boss_warden',
      roomTypes: ['combat', 'combat', 'elite', 'shop', 'boss'],
      layoutPool: ['courtyard_breach', 'courtyard_bastion'],
    };
  }
  if (f === 2) {
    return {
      floorIndex: 2,
      biomeId: 'ruins',
      bossArchetype: 'boss_verdant',
      roomTypes: ['combat', 'combat', 'elite', 'shop', 'boss'],
      layoutPool: ['ruins_crystal_ring', 'ruins_gauntlet', 'courtyard_bastion'],
    };
  }
  if (f === 3) {
    return {
      floorIndex: 3,
      biomeId: 'caldera',
      bossArchetype: 'boss_solaris',
      roomTypes: ['combat', 'combat', 'combat', 'elite', 'shop', 'boss'],
      layoutPool: ['caldera_forge', 'caldera_crossfire', 'ruins_crystal_ring'],
    };
  }

  // Floor 4+ Endless Deep Mode: cycles biomes & escalates boss rotation
  const cycle = (f - 4) % 3;
  const biomes: BiomeId[] = ['courtyard', 'ruins', 'caldera'];
  const bosses: EnemyArchetype[] = ['boss_warden', 'boss_verdant', 'boss_solaris'];
  const pools: string[][] = [
    ['courtyard_breach', 'courtyard_bastion', 'ruins_gauntlet'],
    ['ruins_crystal_ring', 'ruins_gauntlet', 'caldera_crossfire'],
    ['caldera_forge', 'caldera_crossfire', 'ruins_crystal_ring'],
  ];

  return {
    floorIndex: f,
    biomeId: biomes[cycle],
    bossArchetype: bosses[cycle],
    roomTypes: ['combat', 'combat', 'elite', 'shop', 'boss'],
    layoutPool: pools[cycle],
  };
}

export function createStageProp(
  kind: StagePropKind,
  x: number,
  z: number,
  floorIndex: number,
  rewardHint?: 'gold' | 'heal',
): StagePropState {
  const hpScale = 1 + (floorIndex - 1) * 0.18;
  let radius = 0.72;
  let maxHp = 1;

  if (kind === 'cracked_rock') {
    radius = 0.92;
    maxHp = Math.round(95 * hpScale);
  } else if (kind === 'explosive_crystal') {
    radius = 0.72;
    maxHp = Math.round(42 * hpScale);
  } else if (kind === 'rune_switch') {
    radius = 0.68;
    maxHp = 1;
  } else if (kind === 'hanging_structure') {
    radius = 0.95;
    maxHp = 3; // Longsword severs in 1 strike (3 dmg), other weapons take 3 strikes
  } else if (kind === 'timed_plate') {
    radius = 1.28;
    maxHp = 1;
  } else if (kind === 'cracked_floor') {
    radius = CRACKED_FLOOR_RADIUS;
    maxHp = Math.round(95 * hpScale);
  } else if (kind === 'destructible_pillar') {
    radius = 0.88;
    maxHp = Math.round(105 * hpScale);
  }

  return {
    id: `prop-${propSeq++}`,
    kind,
    x,
    z,
    radius,
    hp: maxHp,
    maxHp,
    active: true,
    triggered: false,
    hitFlashTimer: 0,
    cooldownTimer: 0,
    rewardHint,
    fallProgress: 0,
    fallAngle: 0,
    fallImpactDone: false,
    chargeCount: 0,
    chargeTarget: kind === 'timed_plate' ? TIMED_PLATE_HITS_REQUIRED : 0,
    windowTimer: 0,
    maxWindowTimer: kind === 'timed_plate' ? TIMED_PLATE_WINDOW : 0,
    pitOpen: false,
    pitEnemyCooldowns: kind === 'cracked_floor' ? {} : undefined,
  };
}

function buildPropsFromBlueprint(bp: StageGimmickBlueprint, floorIndex: number): StagePropState[] {
  return bp.props.map((p) => createStageProp(p.kind, p.x, p.z, floorIndex, p.rewardHint));
}

function buildHazardsFromBlueprint(bp: StageGimmickBlueprint, floorIndex: number): FloorHazardState[] {
  const tempoScale = Math.max(0.75, 1 - (floorIndex - 1) * 0.06);
  return bp.hazards.map((h) => ({
    id: `haz-${hazardSeq++}`,
    x: h.x,
    z: h.z,
    radius: h.radius,
    phase: 'idle',
    timer: h.offsetSec ?? 0,
    idleDuration: 2.3 * tempoScale,
    warningDuration: 0.95 * tempoScale,
    activeDuration: 1.15,
    disabledTimer: 0,
    playerHitCooldown: 0,
    enemyHitCooldowns: {},
  }));
}

interface PlacedSpot {
  x: number;
  z: number;
  r: number;
}

function isSpotClear(
  x: number,
  z: number,
  r: number,
  placed: readonly PlacedSpot[],
  minMargin = 1.15,
): boolean {
  // Keep arena perimeter clear
  if (Math.abs(x) > 9.4 || z < -6.3 || z > 5.6) return false;
  // Keep player spawn clear
  if (Math.hypot(x - PLAYER_SPAWN_X, z - PLAYER_SPAWN_Z) < 2.65 + r) return false;
  // Keep North exit doors clear
  for (let i = 0; i < DOOR_POSITIONS.length; i++) {
    if (Math.hypot(x - DOOR_POSITIONS[i].x, z - DOOR_POSITIONS[i].z) < 2.6 + r) return false;
  }
  // Keep center reward orb landing clear of tall solid cover/pillars
  if (Math.hypot(x - REWARD_ORB_POS.x, z - REWARD_ORB_POS.z) < 1.55 + r * 0.5) return false;

  for (let i = 0; i < placed.length; i++) {
    const o = placed[i];
    if (Math.hypot(x - o.x, z - o.z) < r + o.r + minMargin) {
      return false;
    }
  }
  return true;
}

function tryPickClearPosition(
  candidates: ReadonlyArray<[number, number]>,
  radius: number,
  placed: PlacedSpot[],
  rng: () => number,
  jitter = 0.65,
  minMargin = 1.1,
): { x: number; z: number } | null {
  // Shuffle candidate indices
  const order = candidates.map((_, idx) => idx);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }

  for (let k = 0; k < order.length; k++) {
    const [bx, bz] = candidates[order[k]];
    const x = Math.round((bx + (rng() * 2 - 1) * jitter) * 10) / 10;
    const z = Math.round((bz + (rng() * 2 - 1) * jitter) * 10) / 10;
    if (isSpotClear(x, z, radius, placed, minMargin)) {
      placed.push({ x, z, r: radius });
      return { x, z };
    }
  }

  // Fallback random sweep inside arena
  for (let attempt = 0; attempt < 18; attempt++) {
    const x = Math.round(((rng() * 2 - 1) * 7.8) * 10) / 10;
    const z = Math.round((-5.2 + rng() * 8.2) * 10) / 10;
    if (isSpotClear(x, z, radius, placed, minMargin)) {
      placed.push({ x, z, r: radius });
      return { x, z };
    }
  }
  return null;
}

function generateProceduralRoomLayout(
  floorIndex: number,
  roomIndex: number,
  roomType: RoomType,
  rng: () => number,
): {
  layoutId: string;
  coverObstacles: CircleObstacle[];
  stageProps: StagePropState[];
  floorHazards: FloorHazardState[];
} {
  const placed: PlacedSpot[] = [];
  const coverObstacles: CircleObstacle[] = [];
  const stageProps: StagePropState[] = [];
  const floorHazards: FloorHazardState[] = [];

  // 1. Roll spacious 2-pillar cover formation (keeps arena sightlines clear & uncluttered)
  const coverPatterns: ReadonlyArray<ReadonlyArray<CircleObstacle>> = [
    [
      { x: -6.8, z: 0.9, radius: 0.85, height: 2.1 },
      { x: 6.8, z: 0.9, radius: 0.85, height: 2.1 },
    ],
    [
      { x: -6.4, z: -3.2, radius: 0.88, height: 2.3 },
      { x: 6.4, z: -3.2, radius: 0.88, height: 2.3 },
    ],
    [
      { x: -7.0, z: -2.4, radius: 0.86, height: 2.2 },
      { x: 7.0, z: 1.8, radius: 0.86, height: 2.0 },
    ],
  ];

  const patternIdx =
    roomType === 'boss'
      ? 1
      : Math.floor(rng() * coverPatterns.length);
  const chosenCover = coverPatterns[patternIdx];
  for (const c of chosenCover) {
    coverObstacles.push({ ...c });
    placed.push({ x: c.x, z: c.z, r: c.radius });
  }

  // Helper to spawn 1 randomized gimmick for a given weapon category with generous spacing
  const spawnCategoryGimmick = (category: 'sword' | 'daggers' | 'hammer'): void => {
    if (category === 'sword') {
      const useHanging = (floorIndex === 1 && roomIndex === 1) ? true : rng() < 0.72;
      const pos = tryPickClearPosition(
        useHanging
          ? [
              [-3.0, -2.2],
              [3.0, -2.2],
              [0.0, -3.2],
              [-3.6, -0.4],
              [3.6, -0.4],
            ]
          : [
              [0.0, -5.4],
              [-7.0, -4.2],
              [7.0, -4.2],
            ],
        useHanging ? 1.15 : 0.72,
        placed,
        rng,
        0.5,
        1.65,
      );
      if (pos) {
        stageProps.push(
          createStageProp(
            useHanging ? 'hanging_structure' : 'rune_switch',
            pos.x,
            pos.z,
            floorIndex,
          ),
        );
      }
      return;
    }

    if (category === 'daggers') {
      const pos = tryPickClearPosition(
        [
          [3.8, 1.4],
          [-3.8, 1.4],
          [4.2, -1.2],
          [-4.2, -1.2],
          [0.0, 1.6],
        ],
        1.3,
        placed,
        rng,
        0.5,
        1.65,
      );
      if (pos) {
        stageProps.push(createStageProp('timed_plate', pos.x, pos.z, floorIndex));
      }
      return;
    }

    // Hammer category: Cracked Floor, Destructible Pillar, or Cracked Rock
    const hammerRoll = rng();
    const hammerKind: StagePropKind =
      floorIndex === 1 && roomIndex === 1
        ? 'destructible_pillar'
        : hammerRoll < 0.42
          ? 'destructible_pillar'
          : hammerRoll < 0.82
            ? 'cracked_floor'
            : 'cracked_rock';

    const pos = tryPickClearPosition(
      hammerKind === 'cracked_floor'
        ? [
            [-2.8, -1.8],
            [2.8, -1.8],
            [0.0, -2.6],
            [-2.4, 1.2],
            [2.4, 1.2],
          ]
        : [
            [-3.6, -0.8],
            [3.6, -0.8],
            [-3.0, -3.2],
            [3.0, -3.2],
          ],
      hammerKind === 'cracked_floor' ? CRACKED_FLOOR_RADIUS : 0.92,
      placed,
      rng,
      0.5,
      1.65,
    );
    if (pos) {
      const rewardHint =
        hammerKind === 'cracked_rock' ? (rng() < 0.45 ? 'heal' : 'gold') : undefined;
      stageProps.push(createStageProp(hammerKind, pos.x, pos.z, floorIndex, rewardHint));
    }
  };

  // Pick 2 distinct weapon categories per room (keeps map focused, clean, and varied across rooms)
  const categories: Array<'sword' | 'daggers' | 'hammer'> = ['sword', 'daggers', 'hammer'];
  for (let i = categories.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = categories[i];
    categories[i] = categories[j];
    categories[j] = tmp;
  }

  // Boss room: clean open arena with just 2 randomized tactical weapon gimmicks
  if (roomType === 'boss') {
    spawnCategoryGimmick(categories[0]);
    spawnCategoryGimmick(categories[1]);
    return {
      layoutId: `proc_boss_f${floorIndex}_p${patternIdx}`,
      coverObstacles,
      stageProps,
      floorHazards,
    };
  }

  // Normal & Elite rooms: spawn 2 distinct weapon gimmicks
  if (floorIndex === 1 && roomIndex === 1) {
    // Clean iconic opening pair: Hanging Structure (Sword) + Destructible Pillar (Hammer)
    spawnCategoryGimmick('sword');
    spawnCategoryGimmick('hammer');
  } else {
    spawnCategoryGimmick(categories[0]);
    spawnCategoryGimmick(categories[1]);
  }

  // Elite rooms add 1 tactical Explosive Crystal (max 3 total gimmicks)
  if (roomType === 'elite') {
    const wildPos = tryPickClearPosition(
      [
        [0.0, -2.4],
        [-3.8, -2.8],
        [3.8, -2.8],
      ],
      0.76,
      placed,
      rng,
      0.5,
      1.65,
    );
    if (wildPos) {
      stageProps.push(createStageProp('explosive_crystal', wildPos.x, wildPos.z, floorIndex));
    }
  }

  // Floor Hazard: max 1 per room (guaranteed if Rune Switch spawned so it has a clear target, else sparse)
  const hasRuneSwitch = stageProps.some((s) => s.kind === 'rune_switch');
  const shouldSpawnHazard =
    hasRuneSwitch ||
    (roomType === 'elite' && rng() < 0.65) ||
    (floorIndex >= 2 && rng() < 0.35);

  if (shouldSpawnHazard) {
    const tempoScale = Math.max(0.78, 1 - (floorIndex - 1) * 0.06);
    const hazPos = tryPickClearPosition(
      [
        [0.0, -2.6],
        [-3.6, 0.4],
        [3.6, 0.4],
        [0.0, 1.4],
      ],
      1.6,
      placed,
      rng,
      0.45,
      1.5,
    );
    if (hazPos) {
      floorHazards.push({
        id: `haz-${hazardSeq++}`,
        x: hazPos.x,
        z: hazPos.z,
        radius: 1.55 + rng() * 0.2,
        phase: 'idle',
        timer: 0,
        idleDuration: 2.3 * tempoScale,
        warningDuration: 0.95 * tempoScale,
        activeDuration: 1.15,
        disabledTimer: 0,
        playerHitCooldown: 0,
        enemyHitCooldowns: {},
      });
    }
  }

  const kindsTag = stageProps.map((p) => p.kind[0]).join('');
  return {
    layoutId: `proc_f${floorIndex}r${roomIndex}_${patternIdx}_${kindsTag}`,
    coverObstacles,
    stageProps,
    floorHazards,
  };
}

export function getRoomPlan(
  floorIndex: number,
  roomIndex: number,
  rng: () => number = Math.random,
  _lastLayoutId: string | null = null,
): RoomPlan {
  const floorBp = getFloorBlueprint(floorIndex);
  const clampedRoom = Math.max(1, Math.min(floorBp.roomTypes.length, roomIndex));
  const roomType = floorBp.roomTypes[clampedRoom - 1];
  const biomeId: BiomeId = roomType === 'shop' ? 'sanctuary_shop' : floorBp.biomeId;

  let totalWaves = 1;
  if (roomType === 'shop') {
    totalWaves = 0;
  } else if (roomType === 'combat') {
    if (floorIndex === 1 && clampedRoom === 1) {
      totalWaves = 1;
    } else if (floorIndex >= 4) {
      totalWaves = 2;
    } else {
      totalWaves = clampedRoom >= 2 ? 2 : 1;
    }
  } else if (roomType === 'elite') {
    totalWaves = floorIndex >= 3 ? 2 : 1;
  } else if (roomType === 'boss') {
    totalWaves = 1;
  }

  if (roomType === 'shop') {
    const bp = STAGE_LAYOUT_POOL.shop_alcove;
    return {
      floorIndex: floorBp.floorIndex,
      roomIndex: clampedRoom,
      totalRooms: floorBp.roomTypes.length,
      roomNodeTypes: [...floorBp.roomTypes],
      biomeId,
      roomType,
      totalWaves,
      layoutId: 'shop_alcove',
      coverObstacles: [...bp.cover],
      stageProps: buildPropsFromBlueprint(bp, floorBp.floorIndex),
      floorHazards: buildHazardsFromBlueprint(bp, floorBp.floorIndex),
    };
  }

  const proc = generateProceduralRoomLayout(floorBp.floorIndex, clampedRoom, roomType, rng);
  return {
    floorIndex: floorBp.floorIndex,
    roomIndex: clampedRoom,
    totalRooms: floorBp.roomTypes.length,
    roomNodeTypes: [...floorBp.roomTypes],
    biomeId,
    roomType,
    totalWaves,
    layoutId: proc.layoutId,
    coverObstacles: proc.coverObstacles,
    stageProps: proc.stageProps,
    floorHazards: proc.floorHazards,
  };
}

/**
 * Generates 2 distinct Hades-style Exit Doors on the North wall for the next room
 * (or a glowing Next-Floor Portal after clearing Floor 1 / 2 / 4+ Boss).
 */
export function generateNextDoorOptions(
  floorIndex: number,
  currentRoomIndex: number,
  rng: () => number = Math.random,
): DoorOption[] {
  const floorBp = getFloorBlueprint(floorIndex);
  const nextRoom = currentRoomIndex + 1;

  // Clearing a Floor Boss opens twin Next-Floor Portals to Floor + 1
  if (nextRoom > floorBp.roomTypes.length) {
    const nextFloor = floorIndex + 1;
    const nextFloorBp = getFloorBlueprint(nextFloor);
    const portalMeta = REWARD_META.floor_portal;
    return ([0, 1] as const).map((idx) => ({
      index: idx,
      x: DOOR_POSITIONS[idx].x,
      z: DOOR_POSITIONS[idx].z,
      nextRoomIndex: 1,
      nextFloorIndex: nextFloor,
      nextRoomType: 'combat',
      nextBiomeId: nextFloorBp.biomeId,
      rewardKind: 'floor_portal',
      rewardLabel: idx === 0 ? `${nextFloor}층 진입 · 축복 시작` : `${nextFloor}층 진입 · 영혼석 광맥`,
      accentColor: idx === 0 ? portalMeta.color : '#a78bfa',
      unlocked: false,
      isFloorPortal: true,
    }));
  }

  const nextRoomType = floorBp.roomTypes[nextRoom - 1];
  const nextBiomeId: BiomeId = nextRoomType === 'shop' ? 'sanctuary_shop' : floorBp.biomeId;

  let leftReward: RewardKind;
  let rightReward: RewardKind;

  if (nextRoomType === 'shop') {
    leftReward = 'shop_gold';
    rightReward = 'shop_heal';
  } else if (nextRoomType === 'boss') {
    leftReward = 'boss';
    rightReward = 'boss';
  } else if (nextRoomType === 'elite') {
    leftReward = 'boon';
    rightReward = rng() < 0.5 ? 'shards' : 'max_hp';
  } else {
    const secondaryPool: RewardKind[] = ['gold', 'max_hp', 'shards'];
    const secondary = secondaryPool[Math.floor(rng() * secondaryPool.length)];
    if (rng() < 0.5) {
      leftReward = 'boon';
      rightReward = secondary;
    } else {
      leftReward = secondary;
      rightReward = 'boon';
    }
  }

  const bossName = ENEMY_ARCHETYPES[floorBp.bossArchetype].name;
  const rewards: [RewardKind, RewardKind] = [leftReward, rightReward];
  return ([0, 1] as const).map((idx) => {
    const rk = rewards[idx];
    const meta = REWARD_META[rk];
    return {
      index: idx,
      x: DOOR_POSITIONS[idx].x,
      z: DOOR_POSITIONS[idx].z,
      nextRoomIndex: nextRoom,
      nextFloorIndex: floorIndex,
      nextRoomType,
      nextBiomeId,
      rewardKind: rk,
      rewardLabel: rk === 'boss' ? `${floorIndex}층 보스 · ${bossName}` : meta.label,
      accentColor: meta.color,
      unlocked: false,
    };
  });
}

export function generateShopInventory(
  floorIndex = 1,
  rng: () => number = Math.random,
): ShopItem[] {
  const priceScale = 1 + (floorIndex - 1) * 0.12;
  const thirdIsMaxHp = rng() < 0.55;
  return [
    {
      id: 'shop-heal',
      slotIndex: 0,
      x: SHOP_PEDESTAL_POSITIONS[0].x,
      z: SHOP_PEDESTAL_POSITIONS[0].z,
      name: '태양의 영약',
      description: '즉시 체력 50 회복',
      cost: Math.round(40 * priceScale),
      kind: 'heal',
      amount: 50,
      accentColor: '#34d399',
      purchased: false,
    },
    {
      id: 'shop-boon',
      slotIndex: 1,
      x: SHOP_PEDESTAL_POSITIONS[1].x,
      z: SHOP_PEDESTAL_POSITIONS[1].z,
      name: '상인의 축복 두루마리',
      description: '3지선다 축복 카드 1회 선택',
      cost: Math.round(75 * priceScale),
      kind: 'boon',
      amount: 1,
      accentColor: '#38bdf8',
      purchased: false,
    },
    thirdIsMaxHp
      ? {
          id: 'shop-maxhp',
          slotIndex: 2,
          x: SHOP_PEDESTAL_POSITIONS[2].x,
          z: SHOP_PEDESTAL_POSITIONS[2].z,
          name: '생명의 성배',
          description: '최대 체력 +25 및 즉시 회복',
          cost: Math.round(65 * priceScale),
          kind: 'max_hp',
          amount: 25,
          accentColor: '#f43f5e',
          purchased: false,
        }
      : {
          id: 'shop-shards',
          slotIndex: 2,
          x: SHOP_PEDESTAL_POSITIONS[2].x,
          z: SHOP_PEDESTAL_POSITIONS[2].z,
          name: '영혼석 주머니',
          description: `영구 성장용 영혼석 +${22 + (floorIndex - 1) * 8} 획득`,
          cost: Math.round(60 * priceScale),
          kind: 'shards',
          amount: 22 + (floorIndex - 1) * 8,
          accentColor: '#a78bfa',
          purchased: false,
        },
  ];
}

export function createEnemyInstance(
  archetype: EnemyArchetype,
  x: number,
  z: number,
  floorIndex: number,
  roomIndex: number,
  customHpOverride?: number,
): EnemySimState {
  const spec = ENEMY_ARCHETYPES[archetype];
  const isBoss =
    archetype === 'boss_warden' ||
    archetype === 'boss_verdant' ||
    archetype === 'boss_solaris';

  // Progressive floor scaling: Floor 1 = 1.0x, Floor 2 = 1.32x, Floor 3 = 1.65x, Floor 4+ = steep endless scaling
  const floorHpMult =
    archetype === 'training_dummy'
      ? 1
      : floorIndex <= 3
        ? 1 + (floorIndex - 1) * 0.28 + Math.max(0, roomIndex - 1) * 0.06
        : 1.65 * Math.pow(1.28, floorIndex - 3) + Math.max(0, roomIndex - 1) * 0.08;

  const bossHpMult = floorIndex <= 3 ? 1 : Math.pow(1.32, floorIndex - 3);
  const damageScale =
    archetype === 'training_dummy'
      ? 0
      : floorIndex <= 3
        ? 1 + (floorIndex - 1) * 0.14
        : 1.28 + (floorIndex - 3) * 0.2;

  const maxHp =
    customHpOverride ?? Math.round(spec.baseHp * (isBoss ? bossHpMult : floorHpMult));
  const maxArmor =
    spec.baseArmor > 0 ? Math.round(spec.baseArmor * (isBoss ? bossHpMult : floorHpMult)) : 0;

  // Progressive Physical Defense & Magic Resistance scaling per floor (keeps late-game boons tense)
  const floorDefBonus =
    archetype === 'training_dummy'
      ? 0
      : floorIndex === 1
        ? 0
        : floorIndex === 2
          ? 24
          : floorIndex === 3
            ? 52
            : 52 + (floorIndex - 3) * 28;
  const roomDepthBonus =
    archetype === 'training_dummy' ? 0 : Math.max(0, roomIndex - 1) * 3;
  const rankBonus =
    archetype === 'training_dummy' ? 0 : isBoss || archetype === 'elite_golem' ? 14 : 0;

  const defense =
    archetype === 'training_dummy'
      ? 0
      : Math.round(spec.baseDefense + floorDefBonus + roomDepthBonus + rankBonus);
  const magicResist =
    archetype === 'training_dummy'
      ? 0
      : Math.round(spec.baseMagicResist + floorDefBonus + roomDepthBonus + rankBonus);

  return {
    id: `${archetype}-${enemySeq++}`,
    archetype,
    name: floorIndex >= 4 && isBoss ? `심층 ${floorIndex}층 · ${spec.name}` : spec.name,
    isElite: archetype === 'elite_golem',
    isBoss,
    x,
    z,
    vx: 0,
    vz: 0,
    facingAngle: 0,
    radius: spec.radius,
    hp: maxHp,
    maxHp,
    trailHp: maxHp,
    trailHoldTimer: 0,
    armor: maxArmor,
    maxArmor,
    defense,
    magicResist,
    shredTimer: 0,
    aiState: archetype === 'training_dummy' ? 'move' : 'spawning',
    stateTimer: archetype === 'training_dummy' ? 0 : 0.45,
    attackCooldown: 0.65 + (enemySeq % 3) * 0.25,
    attackPattern: 0,
    phase: 1,
    hasAttackToken: false,
    hitPlayerThisAttack: false,
    telegraphShape: 'none',
    telegraphAngle: 0,
    telegraphRange: spec.attackRange,
    telegraphArcDeg: 85,
    telegraphX: x,
    telegraphZ: z,
    telegraphRadius: 1.8,
    telegraphProgress: 0,
    hitFlashTimer: 0,
    wobbleAngleX: 0,
    wobbleAngleZ: 0,
    wobbleVelX: 0,
    wobbleVelZ: 0,
    koTimer: 0,
    walkCycle: 0,
    damageScale,
  };
}

export interface EnemySquadTemplate {
  id: string;
  name: string;
  minFloor: number;
  spawns: ReadonlyArray<[EnemyArchetype, number, number]>;
}

const COMBAT_SQUAD_TEMPLATES: readonly EnemySquadTemplate[] = [
  {
    id: 'vanguard_rush',
    name: '선봉 돌격조',
    minFloor: 1,
    spawns: [
      ['skirmisher', -3.4, -1.6],
      ['skirmisher', 3.4, -1.6],
      ['charger', 0.0, -4.2],
    ],
  },
  {
    id: 'arcane_battery',
    name: '비전 포격조',
    minFloor: 1,
    spawns: [
      ['caster', -4.6, -4.4],
      ['caster', 4.6, -4.4],
      ['skirmisher', 0.0, -2.0],
    ],
  },
  {
    id: 'pincer_ambush',
    name: '양면 포위조',
    minFloor: 1,
    spawns: [
      ['skirmisher', -6.8, -1.0],
      ['skirmisher', 6.8, -1.0],
      ['caster', 0.0, -4.6],
      ['skirmisher', 0.0, -2.2],
    ],
  },
  {
    id: 'phalanx_breach',
    name: '기갑 파쇄조',
    minFloor: 2,
    spawns: [
      ['charger', -3.6, -3.6],
      ['charger', 3.6, -3.6],
      ['caster', 0.0, -5.4],
    ],
  },
  {
    id: 'storm_crossfire',
    name: '교차 화력조',
    minFloor: 2,
    spawns: [
      ['caster', -6.4, -4.0],
      ['caster', 6.4, -4.0],
      ['charger', -2.4, -1.8],
      ['skirmisher', 2.4, -1.8],
    ],
  },
  {
    id: 'abyss_legion',
    name: '심층 혼성군단',
    minFloor: 3,
    spawns: [
      ['elite_golem', 0.0, -4.0],
      ['charger', -5.0, -2.4],
      ['caster', 5.0, -4.6],
      ['skirmisher', 4.4, -1.4],
    ],
  },
];

export function spawnRoomWave(
  floorIndex: number,
  roomIndex: number,
  roomType: RoomType,
  waveIndex: number,
  rng: () => number = Math.random,
  lastSquadId: string | null = null,
): { enemies: EnemySimState[]; squadId: string; squadName: string } {
  const floorBp = getFloorBlueprint(floorIndex);

  if (roomType === 'boss') {
    const boss = createEnemyInstance(floorBp.bossArchetype, 0.0, -2.4, floorIndex, roomIndex);
    const list: EnemySimState[] = [boss];
    // Endless floor bosses bring flanking honor guards!
    if (floorIndex >= 4) {
      list.push(
        createEnemyInstance('caster', -5.4, -4.4, floorIndex, roomIndex),
        createEnemyInstance('skirmisher', 5.4, -4.4, floorIndex, roomIndex),
      );
    }
    return {
      enemies: list,
      squadId: `boss_${floorBp.bossArchetype}`,
      squadName: ENEMY_ARCHETYPES[floorBp.bossArchetype].name,
    };
  }

  if (roomType === 'elite') {
    if (waveIndex === 0) {
      const spawns: Array<[EnemyArchetype, number, number]> = [
        ['elite_golem', 0.0, -2.8],
        ['caster', -5.2, -4.4],
        ['skirmisher', 5.2, -4.4],
      ];
      if (floorIndex >= 2) {
        spawns.push(['charger', -4.2, -1.6]);
      }
      if (floorIndex >= 4) {
        spawns.push(['elite_golem', 4.4, -2.8]);
      }
      return {
        enemies: spawns.map(([a, x, z]) => createEnemyInstance(a, x, z, floorIndex, roomIndex)),
        squadId: 'elite_guard',
        squadName: '정예 수호대',
      };
    }
    // Wave 2 reinforcements on Floor 3+ Elite rooms
    const reinforcements: Array<[EnemyArchetype, number, number]> = [
      ['charger', -4.8, -3.4],
      ['charger', 4.8, -3.4],
      ['caster', 0.0, -5.2],
    ];
    return {
      enemies: reinforcements.map(([a, x, z]) => createEnemyInstance(a, x, z, floorIndex, roomIndex)),
      squadId: 'elite_reinforce',
      squadName: '정예 증원대',
    };
  }

  // Opening Room 1-1: approachable introductory squad with 3 distinct targets
  if (floorIndex === 1 && roomIndex === 1 && waveIndex === 0) {
    const opening: Array<[EnemyArchetype, number, number]> = [
      ['skirmisher', -3.1, -1.6],
      ['skirmisher', 3.1, -1.6],
      ['caster', 0.0, -3.5],
    ];
    return {
      enemies: opening.map(([a, x, z]) => createEnemyInstance(a, x, z, floorIndex, roomIndex)),
      squadId: 'opening_vanguard',
      squadName: '회랑 경비조',
    };
  }

  // Dynamic squad selection avoiding immediate repetition
  const eligible = COMBAT_SQUAD_TEMPLATES.filter(
    (t) => t.minFloor <= floorIndex && t.id !== lastSquadId,
  );
  const pool = eligible.length > 0 ? eligible : COMBAT_SQUAD_TEMPLATES.filter((t) => t.minFloor <= floorIndex);
  const picked = pool[Math.floor(rng() * pool.length)];

  const spawned = picked.spawns.map(([a, x, z]) => createEnemyInstance(a, x, z, floorIndex, roomIndex));

  // Extra scaling unit on later waves or high endless floors
  if (waveIndex >= 1 && floorIndex >= 2) {
    spawned.push(createEnemyInstance(rng() < 0.5 ? 'skirmisher' : 'caster', 0.0, -5.6, floorIndex, roomIndex));
  }
  if (floorIndex >= 4) {
    spawned.push(createEnemyInstance('charger', (rng() - 0.5) * 6, -4.8, floorIndex, roomIndex));
  }

  return {
    enemies: spawned,
    squadId: picked.id,
    squadName: picked.name,
  };
}

/**
 * Builds the 3-Stage Interactive Tutorial Room Layouts:
 * Stage 1: Basic movement, dash, 3-hit Longsword Sword Wave combo on training dummy.
 * Stage 2: Weapon-tailored gimmicks (Hammer Cracked Rock, Sword Wave Rune Switch, Twin Daggers X-Pierce).
 * Stage 3: Advanced live combat (Shift Strike mid-attack cancel + Explosive Crystal vs Armored Golem & Skirmisher).
 */
export function buildTutorialStage(stage: 1 | 2 | 3): {
  coverObstacles: CircleObstacle[];
  stageProps: StagePropState[];
  floorHazards: FloorHazardState[];
  enemies: EnemySimState[];
} {
  if (stage === 1) {
    return {
      coverObstacles: [
        { x: -6.5, z: -1.0, radius: 0.85, height: 2.1 },
        { x: 6.5, z: -1.0, radius: 0.85, height: 2.1 },
      ],
      stageProps: [],
      floorHazards: [],
      enemies: [createEnemyInstance('training_dummy', 0.0, -1.4, 1, 1, 9999)],
    };
  }

  if (stage === 2) {
    return {
      coverObstacles: [
        { x: -7.2, z: -3.2, radius: 0.85, height: 2.1 },
        { x: 7.2, z: -3.2, radius: 0.85, height: 2.1 },
      ],
      stageProps: [
        {
          id: `prop-${propSeq++}`,
          kind: 'cracked_rock',
          x: -4.2,
          z: -0.6,
          radius: 0.92,
          hp: 90,
          maxHp: 90,
          active: true,
          triggered: false,
          hitFlashTimer: 0,
          cooldownTimer: 0,
          rewardHint: 'gold',
        },
        {
          id: `prop-${propSeq++}`,
          kind: 'rune_switch',
          x: 0.0,
          z: -5.4,
          radius: 0.68,
          hp: 1,
          maxHp: 1,
          active: true,
          triggered: false,
          hitFlashTimer: 0,
          cooldownTimer: 0,
        },
      ],
      floorHazards: [
        {
          id: `haz-${hazardSeq++}`,
          x: 0.0,
          z: -2.2,
          radius: 1.7,
          phase: 'idle',
          timer: 0,
          idleDuration: 2.2,
          warningDuration: 1.0,
          activeDuration: 1.1,
          disabledTimer: 0,
          playerHitCooldown: 0,
          enemyHitCooldowns: {},
        },
      ],
      enemies: [createEnemyInstance('training_dummy', 4.2, -0.6, 1, 1, 9999)],
    };
  }

  // Stage 3: Advanced Shift Strike & Explosive Crystal live spar
  const tutorGolem = createEnemyInstance('elite_golem', -0.4, -2.6, 1, 1, 150);
  tutorGolem.armor = 55;
  tutorGolem.maxArmor = 55;
  tutorGolem.damageScale = 0.55; // Forgiving tutorial spar damage

  const tutorSkirmisher = createEnemyInstance('skirmisher', 3.4, -1.8, 1, 1, 65);
  tutorSkirmisher.damageScale = 0.55;

  return {
    coverObstacles: [
      { x: -6.4, z: 0.2, radius: 0.88, height: 2.2 },
      { x: 6.4, z: 0.2, radius: 0.88, height: 2.2 },
    ],
    stageProps: [
      {
        id: `prop-${propSeq++}`,
        kind: 'explosive_crystal',
        x: 1.5,
        z: -2.3,
        radius: 0.74,
        hp: 40,
        maxHp: 40,
        active: true,
        triggered: false,
        hitFlashTimer: 0,
        cooldownTimer: 0,
      },
      {
        id: `prop-${propSeq++}`,
        kind: 'cracked_rock',
        x: -3.8,
        z: 1.6,
        radius: 0.92,
        hp: 85,
        maxHp: 85,
        active: true,
        triggered: false,
        hitFlashTimer: 0,
        cooldownTimer: 0,
        rewardHint: 'heal',
      },
    ],
    floorHazards: [],
    enemies: [tutorGolem, tutorSkirmisher],
  };
}
