import type {
  BiomeId,
  CircleObstacle,
  EnemyArchetype,
  StagePropKind,
  WeaponConfig,
  WeaponId,
} from './types';

export const MAX_DELTA_TIME = 0.05;

// Arena dimensions: 24m x 18m rectangular combat arena
export const ARENA_WIDTH = 24;
export const ARENA_DEPTH = 18;
export const ARENA_HALF_W = ARENA_WIDTH / 2; // 12m
export const ARENA_HALF_D = ARENA_DEPTH / 2; // 9m
export const ARENA_WALL_INSET = 0.55;

// Camera settings: Orthographic quarter-view (~45 deg azimuth, ~55 deg pitch from ground)
export const CAMERA_AZIMUTH_DEG = 45;
export const CAMERA_PITCH_DEG = 55;
export const CAMERA_DISTANCE = 32;
export const CAMERA_FRUSTUM_HEIGHT = 13.4;
export const CAMERA_FOLLOW_DAMP = 8.5;

// Player locomotion & collision
export const PLAYER_RADIUS = 0.52;
export const PLAYER_MAX_SPEED = 6.0; // m/s
export const PLAYER_ACCEL = 42.0; // m/s^2
export const PLAYER_DECEL = 36.0; // m/s^2
export const PLAYER_MAX_HP = 100;
export const PLAYER_SPAWN_X = 0;
export const PLAYER_SPAWN_Z = 4.2;

// Input buffering & Weapon Shift tuning
export const INPUT_BUFFER_WINDOW = 0.22;
export const WEAPON_SHIFT_COOLDOWN = 1.35; // Deliberate cooldown prevents idle Q/E spam
export const SHIFT_LIGHTNING_ICD = 2.2; // Internal cooldown on Shift Lightning boon
export const SHIFT_CHAIN_WINDOW = 4.6;

export const WEAPON_ORDER: readonly WeaponId[] = ['sword', 'daggers', 'hammer'];

// Weapon Gimmick & 3rd-Hit constants
export const SWORD_WAVE_SPEED = 18.0; // m/s
export const SWORD_WAVE_LIFE = 0.78; // ~14.0m commanding reach
export const SWORD_WAVE_RADIUS = 1.25; // Grander crescent wave width
export const SWORD_WAVE_DAMAGE = 42;
export const SWORD_DEFLECT_SPEED_MULT = 1.75;
export const SWORD_DEFLECT_DAMAGE = 58;

export const DAGGER_X_BURST_DELAY = 0.095;
export const DAGGER_X_INVULN = 0.16;
export const TIMED_PLATE_WINDOW = 5.2;
export const TIMED_PLATE_HITS_REQUIRED = 4;
export const TIMED_PLATE_BUFF_DURATION = 6.0;
export const TIMED_PLATE_BURST_DAMAGE = 54;
export const TIMED_PLATE_BURST_RADIUS = 4.4;

export const HAMMER_PROP_DAMAGE_MULT = 3.2;
export const HAMMER_ARMOR_BREAK_MULT = 1.7;
export const HAMMER_SHRED_DURATION = 4.2;
export const HAMMER_SHRED_RATIO = 0.25; // Shreds 25% of enemy DEF & MRES
export const HANGING_STRUCTURE_RADIUS = 2.65;
export const HANGING_STRUCTURE_DAMAGE = 115;
export const CRACKED_FLOOR_RADIUS = 2.1;
export const CRACKED_FLOOR_PIT_DAMAGE = 125;
export const PILLAR_TOPPLE_LENGTH = 4.4;
export const PILLAR_TOPPLE_WIDTH = 1.85;
export const PILLAR_TOPPLE_DAMAGE = 105;

export const EXPLOSIVE_CRYSTAL_RADIUS = 4.6;
export const EXPLOSIVE_CRYSTAL_DAMAGE = 76;
export const RUNE_SWITCH_DISABLE_DURATION = 8.5;
export const RUNE_SWITCH_SHOCK_DAMAGE = 30;

// Dash / Dodge parameters
export const DASH_DISTANCE = 3.5;
export const DASH_DURATION = 0.22;
export const DASH_SPEED = DASH_DISTANCE / DASH_DURATION;
export const DASH_MAX_CHARGES = 2;
export const DASH_RECHARGE_TIME = 1.8;
export const DASH_INVULN_DURATION = 0.21;
export const DASH_AFTERIMAGE_INTERVAL = 0.036;
export const DASH_ATTACK_WINDOW = 0.18; // Post-dash grace window where Left-Click performs unique Dash-Attack
export const DASH_CANCEL_MIN_ELAPSED = 0.055; // Minimum dash time before Dash-Attack cancel triggers mid-dash

// Multi-Floor Run Structure
export const CORE_STORY_FLOORS = 3;
export const TOTAL_ROOMS = 5; // Default Floor 1 length (5 rooms)
export const MAX_CONCURRENT_ENEMY_ATTACKERS = 3;
export const ENEMY_HIT_FLASH_DURATION = 0.16;
export const ENEMY_KO_ANIM_DURATION = 0.42;
export const ENEMY_KNOCKBACK_DAMP = 10.5;
export const HP_TRAIL_HOLD_DURATION = 0.28;
export const HP_TRAIL_DRAIN_RATIO_PER_SEC = 0.68;
export const INTERACT_RADIUS = 2.55;

// North wall twin exit door locations (anchored flush to north wall at z = -ARENA_HALF_D)
export const DOOR_POSITIONS: readonly [{ x: number; z: number }, { x: number; z: number }] = [
  { x: -4.6, z: -ARENA_HALF_D + 0.55 },
  { x: 4.6, z: -ARENA_HALF_D + 0.55 },
];

// Shop 3 pedestal locations + healing fountain
export const SHOP_PEDESTAL_POSITIONS: readonly [
  { x: number; z: number },
  { x: number; z: number },
  { x: number; z: number },
] = [
  { x: -4.2, z: -1.0 },
  { x: 0.0, z: -2.0 },
  { x: 4.2, z: -1.0 },
];

export const SHOP_FOUNTAIN_POS = { x: -7.5, z: 2.5 };
export const REWARD_ORB_POS = { x: 0, z: -0.6 };

export interface PillarCollider {
  x: number;
  z: number;
  radius: number;
}

// Perimeter pillars (kept clear of North doors at x = ±4.6)
export const ARENA_PILLARS: ReadonlyArray<PillarCollider> = [
  { x: -11.3, z: -8.3, radius: 0.82 },
  { x: 11.3, z: -8.3, radius: 0.82 },
  { x: -11.3, z: 8.3, radius: 0.82 },
  { x: 11.3, z: 8.3, radius: 0.82 },
  { x: -0.0, z: -8.55, radius: 0.65 },
  { x: -4.0, z: 8.5, radius: 0.68 },
  { x: 4.0, z: 8.5, radius: 0.68 },
  { x: -11.5, z: 0.0, radius: 0.68 },
  { x: 11.5, z: 0.0, radius: 0.68 },
];

export interface StageGimmickBlueprint {
  id: string;
  cover: readonly CircleObstacle[];
  props: ReadonlyArray<{ kind: StagePropKind; x: number; z: number; rewardHint?: 'gold' | 'heal' }>;
  hazards: ReadonlyArray<{ x: number; z: number; radius: number; offsetSec?: number }>;
}

// Diverse stage layouts blending cover, Hammer destructibles, Explosive Crystals, Sword Rune Switches, and Floor Hazards
export const STAGE_LAYOUT_POOL: Record<string, StageGimmickBlueprint> = {
  courtyard_breach: {
    id: 'courtyard_breach',
    cover: [
      { x: -6.2, z: 0.8, radius: 0.85, height: 2.1 },
      { x: 6.2, z: 0.8, radius: 0.85, height: 2.1 },
    ],
    props: [
      { kind: 'cracked_rock', x: -2.9, z: 0.5, rewardHint: 'gold' },
      { kind: 'explosive_crystal', x: 2.8, z: -1.8 },
      { kind: 'rune_switch', x: 0.0, z: -5.8 },
    ],
    hazards: [
      { x: 0.0, z: -2.5, radius: 1.75, offsetSec: 0.0 },
    ],
  },
  courtyard_bastion: {
    id: 'courtyard_bastion',
    cover: [
      { x: -5.2, z: -2.8, radius: 0.88, height: 2.3 },
      { x: 5.2, z: -2.8, radius: 0.88, height: 2.3 },
    ],
    props: [
      { kind: 'cracked_rock', x: -3.2, z: 1.4, rewardHint: 'heal' },
      { kind: 'cracked_rock', x: 3.2, z: 1.4, rewardHint: 'gold' },
      { kind: 'explosive_crystal', x: 0.0, z: -2.4 },
      { kind: 'rune_switch', x: -7.8, z: -4.2 },
    ],
    hazards: [
      { x: -2.6, z: -1.4, radius: 1.55, offsetSec: 0.5 },
      { x: 2.6, z: -1.4, radius: 1.55, offsetSec: 2.0 },
    ],
  },
  ruins_crystal_ring: {
    id: 'ruins_crystal_ring',
    cover: [
      { x: -5.8, z: -2.2, radius: 0.92, height: 2.5 },
      { x: 5.8, z: -2.2, radius: 0.92, height: 2.5 },
      { x: 0.0, z: 1.4, radius: 0.88, height: 1.6 },
    ],
    props: [
      { kind: 'explosive_crystal', x: -3.0, z: -2.2 },
      { kind: 'explosive_crystal', x: 3.0, z: -2.2 },
      { kind: 'cracked_rock', x: 0.0, z: -3.6, rewardHint: 'gold' },
      { kind: 'rune_switch', x: 7.6, z: -4.5 },
    ],
    hazards: [
      { x: -3.6, z: 1.4, radius: 1.65, offsetSec: 0.0 },
      { x: 3.6, z: 1.4, radius: 1.65, offsetSec: 1.8 },
    ],
  },
  ruins_gauntlet: {
    id: 'ruins_gauntlet',
    cover: [
      { x: -6.4, z: 2.4, radius: 0.85, height: 2.1 },
      { x: 6.4, z: 2.4, radius: 0.85, height: 2.1 },
    ],
    props: [
      { kind: 'cracked_rock', x: -4.2, z: -1.4, rewardHint: 'gold' },
      { kind: 'cracked_rock', x: 4.2, z: -1.4, rewardHint: 'heal' },
      { kind: 'explosive_crystal', x: 0.0, z: -1.8 },
      { kind: 'rune_switch', x: 0.0, z: -6.0 },
    ],
    hazards: [
      { x: -1.9, z: 0.4, radius: 1.6, offsetSec: 0.0 },
      { x: 1.9, z: 0.4, radius: 1.6, offsetSec: 1.6 },
    ],
  },
  caldera_forge: {
    id: 'caldera_forge',
    cover: [
      { x: -5.8, z: -1.4, radius: 0.92, height: 2.4 },
      { x: 5.8, z: -1.4, radius: 0.92, height: 2.4 },
    ],
    props: [
      { kind: 'explosive_crystal', x: -2.8, z: -3.2 },
      { kind: 'explosive_crystal', x: 2.8, z: -3.2 },
      { kind: 'cracked_rock', x: -4.4, z: 2.0, rewardHint: 'heal' },
      { kind: 'rune_switch', x: 0.0, z: -6.1 },
    ],
    hazards: [
      { x: 0.0, z: -0.8, radius: 1.85, offsetSec: 0.3 },
      { x: -5.6, z: -4.8, radius: 1.55, offsetSec: 1.5 },
      { x: 5.6, z: -4.8, radius: 1.55, offsetSec: 2.7 },
    ],
  },
  caldera_crossfire: {
    id: 'caldera_crossfire',
    cover: [
      { x: -6.2, z: -3.0, radius: 0.9, height: 2.4 },
      { x: 6.2, z: -3.0, radius: 0.9, height: 2.4 },
      { x: -6.2, z: 2.8, radius: 0.82, height: 1.7 },
      { x: 6.2, z: 2.8, radius: 0.82, height: 1.7 },
    ],
    props: [
      { kind: 'cracked_rock', x: 0.0, z: 0.2, rewardHint: 'gold' },
      { kind: 'explosive_crystal', x: -3.0, z: -1.8 },
      { kind: 'explosive_crystal', x: 3.0, z: -1.8 },
      { kind: 'rune_switch', x: -8.0, z: -0.2 },
    ],
    hazards: [
      { x: 0.0, z: -3.8, radius: 1.75, offsetSec: 0.0 },
      { x: 3.4, z: 1.4, radius: 1.55, offsetSec: 1.9 },
    ],
  },
  elite_ring: {
    id: 'elite_ring',
    cover: [
      { x: -6.4, z: -2.4, radius: 0.95, height: 2.6 },
      { x: 6.4, z: -2.4, radius: 0.95, height: 2.6 },
      { x: -6.4, z: 3.2, radius: 0.82, height: 1.8 },
      { x: 6.4, z: 3.2, radius: 0.82, height: 1.8 },
    ],
    props: [
      { kind: 'explosive_crystal', x: -3.4, z: -1.6 },
      { kind: 'explosive_crystal', x: 3.4, z: -1.6 },
      { kind: 'cracked_rock', x: -3.4, z: 2.2, rewardHint: 'heal' },
      { kind: 'rune_switch', x: 0.0, z: -6.2 },
    ],
    hazards: [
      { x: 0.0, z: 0.4, radius: 1.7, offsetSec: 0.8 },
    ],
  },
  boss_arena: {
    id: 'boss_arena',
    cover: [
      { x: -7.4, z: -3.2, radius: 0.92, height: 2.5 },
      { x: 7.4, z: -3.2, radius: 0.92, height: 2.5 },
      { x: -7.4, z: 3.4, radius: 0.82, height: 1.6 },
      { x: 7.4, z: 3.4, radius: 0.82, height: 1.6 },
    ],
    props: [
      { kind: 'explosive_crystal', x: -4.2, z: -0.4 },
      { kind: 'explosive_crystal', x: 4.2, z: -0.4 },
      { kind: 'cracked_rock', x: -4.6, z: 3.6, rewardHint: 'heal' },
      { kind: 'cracked_rock', x: 4.6, z: 3.6, rewardHint: 'gold' },
    ],
    hazards: [],
  },
  shop_alcove: {
    id: 'shop_alcove',
    cover: [],
    props: [],
    hazards: [],
  },
};

export interface BiomeVisualConfig {
  id: BiomeId;
  name: string;
  subtitle: string;
  skyHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  sunHex: number;
  sunIntensity: number;
  rimHex: number;
  rimIntensity: number;
  terraceHex: number;
  copingHex: number;
  pillarShaftHex: number;
  crystalHex: number;
  crystalEmissiveHex: number;
  trimHex: number;
  accentCss: string;
}

export const BIOME_CONFIGS: Record<BiomeId, BiomeVisualConfig> = {
  courtyard: {
    id: 'courtyard',
    name: '태양 석조 회랑',
    subtitle: '제1층 · Sunlit Courtyard',
    skyHex: 0xc5e0f4,
    fogHex: 0xc5e0f4,
    fogNear: 36,
    fogFar: 74,
    hemiSkyHex: 0xd4ecff,
    hemiGroundHex: 0xa8947a,
    hemiIntensity: 0.78,
    sunHex: 0xfff1d4,
    sunIntensity: 1.28,
    rimHex: 0x93c5fd,
    rimIntensity: 0.45,
    terraceHex: 0x95a5b8,
    copingHex: 0x9aa4b2,
    pillarShaftHex: 0xb7afa0,
    crystalHex: 0x38bdf8,
    crystalEmissiveHex: 0x0284c7,
    trimHex: 0xc9a96e,
    accentCss: '#38bdf8',
  },
  ruins: {
    id: 'ruins',
    name: '비취 폐허 정원',
    subtitle: '제2층 · Emerald Ruins',
    skyHex: 0xb7ded2,
    fogHex: 0xb7ded2,
    fogNear: 34,
    fogFar: 72,
    hemiSkyHex: 0xd1fae5,
    hemiGroundHex: 0x6b7f70,
    hemiIntensity: 0.80,
    sunHex: 0xfef3c7,
    sunIntensity: 1.20,
    rimHex: 0x34d399,
    rimIntensity: 0.55,
    terraceHex: 0x627c72,
    copingHex: 0x6c8077,
    pillarShaftHex: 0x8ea396,
    crystalHex: 0x34d399,
    crystalEmissiveHex: 0x059669,
    trimHex: 0x7ab893,
    accentCss: '#34d399',
  },
  sanctuary_shop: {
    id: 'sanctuary_shop',
    name: '성소 쉼터 상점',
    subtitle: '방랑 상인의 제단 · Wayfarer Alcove',
    skyHex: 0xd8cdb8,
    fogHex: 0xd8cdb8,
    fogNear: 34,
    fogFar: 72,
    hemiSkyHex: 0xfef3c7,
    hemiGroundHex: 0x8c7355,
    hemiIntensity: 0.82,
    sunHex: 0xfde68a,
    sunIntensity: 1.22,
    rimHex: 0xf59e0b,
    rimIntensity: 0.52,
    terraceHex: 0x7b6a58,
    copingHex: 0x8f7c66,
    pillarShaftHex: 0xb29e86,
    crystalHex: 0xfbbf24,
    crystalEmissiveHex: 0xd97706,
    trimHex: 0xeab308,
    accentCss: '#fbbf24',
  },
  caldera: {
    id: 'caldera',
    name: '황혼 용암 제단',
    subtitle: '제3층 · Obsidian Caldera',
    skyHex: 0x4b2e3f,
    fogHex: 0x4b2e3f,
    fogNear: 32,
    fogFar: 70,
    hemiSkyHex: 0xfca5a5,
    hemiGroundHex: 0x452424,
    hemiIntensity: 0.72,
    sunHex: 0xffd29d,
    sunIntensity: 1.32,
    rimHex: 0xf97316,
    rimIntensity: 0.75,
    terraceHex: 0xc2410c,
    copingHex: 0x524856,
    pillarShaftHex: 0x685c6c,
    crystalHex: 0xf97316,
    crystalEmissiveHex: 0xea580c,
    trimHex: 0xf59e0b,
    accentCss: '#f97316',
  },
};

export interface EnemyArchetypeSpec {
  archetype: EnemyArchetype;
  name: string;
  subtitle?: string;
  baseHp: number;
  baseArmor: number;
  baseDefense: number;
  baseMagicResist: number;
  radius: number;
  moveSpeed: number;
  attackDamage: number;
  attackRange: number;
  windupDuration: number;
  attackDuration: number;
  recoverDuration: number;
  cooldown: number;
  goldDrop: number;
  shardDrop: number;
}

export const ENEMY_ARCHETYPES: Record<EnemyArchetype, EnemyArchetypeSpec> = {
  training_dummy: {
    archetype: 'training_dummy',
    name: '수련 목각 더미',
    baseHp: 220,
    baseArmor: 0,
    baseDefense: 0,
    baseMagicResist: 0,
    radius: 0.62,
    moveSpeed: 0,
    attackDamage: 0,
    attackRange: 0,
    windupDuration: 99,
    attackDuration: 0.1,
    recoverDuration: 1,
    cooldown: 99,
    goldDrop: 0,
    shardDrop: 0,
  },
  skirmisher: {
    archetype: 'skirmisher',
    name: '철갑 추격병',
    baseHp: 82,
    baseArmor: 0,
    baseDefense: 6,
    baseMagicResist: 4,
    radius: 0.56,
    moveSpeed: 3.35,
    attackDamage: 12,
    attackRange: 2.35,
    windupDuration: 0.52,
    attackDuration: 0.16,
    recoverDuration: 0.52,
    cooldown: 1.25,
    goldDrop: 12,
    shardDrop: 2,
  },
  caster: {
    archetype: 'caster',
    name: '비전 술사',
    baseHp: 66,
    baseArmor: 0,
    baseDefense: 4,
    baseMagicResist: 14,
    radius: 0.54,
    moveSpeed: 2.7,
    attackDamage: 14,
    attackRange: 9.2,
    windupDuration: 0.68,
    attackDuration: 0.14,
    recoverDuration: 0.62,
    cooldown: 2.1,
    goldDrop: 15,
    shardDrop: 3,
  },
  charger: {
    archetype: 'charger',
    name: '돌진 기갑병',
    baseHp: 118,
    baseArmor: 0,
    baseDefense: 14,
    baseMagicResist: 6,
    radius: 0.68,
    moveSpeed: 2.55,
    attackDamage: 18,
    attackRange: 7.5,
    windupDuration: 0.72,
    attackDuration: 0.42,
    recoverDuration: 0.78,
    cooldown: 2.3,
    goldDrop: 18,
    shardDrop: 4,
  },
  elite_golem: {
    archetype: 'elite_golem',
    name: '수호 골렘 대장',
    baseHp: 260,
    baseArmor: 100,
    baseDefense: 22,
    baseMagicResist: 18,
    radius: 0.96,
    moveSpeed: 2.4,
    attackDamage: 20,
    attackRange: 4.5,
    windupDuration: 0.72,
    attackDuration: 0.22,
    recoverDuration: 0.68,
    cooldown: 1.6,
    goldDrop: 48,
    shardDrop: 16,
  },
  boss_warden: {
    archetype: 'boss_warden',
    name: '회랑 거신 아우렐리우스',
    subtitle: '1층 수호자 · 태양 석조 회랑',
    baseHp: 460,
    baseArmor: 120,
    baseDefense: 18,
    baseMagicResist: 14,
    radius: 1.12,
    moveSpeed: 2.7,
    attackDamage: 18,
    attackRange: 6.4,
    windupDuration: 0.72,
    attackDuration: 0.30,
    recoverDuration: 0.72,
    cooldown: 1.55,
    goldDrop: 75,
    shardDrop: 26,
  },
  boss_verdant: {
    archetype: 'boss_verdant',
    name: '비취 폭풍군주 베르단트',
    subtitle: '2층 수호자 · 비취 폐허 정원',
    baseHp: 600,
    baseArmor: 75,
    baseDefense: 28,
    baseMagicResist: 34,
    radius: 1.14,
    moveSpeed: 3.15,
    attackDamage: 20,
    attackRange: 7.4,
    windupDuration: 0.66,
    attackDuration: 0.28,
    recoverDuration: 0.65,
    cooldown: 1.4,
    goldDrop: 90,
    shardDrop: 36,
  },
  boss_solaris: {
    archetype: 'boss_solaris',
    name: '태양 심판관 솔라리스',
    subtitle: '3층 최종 보스 · 황혼 용암 제단',
    baseHp: 740,
    baseArmor: 90,
    baseDefense: 40,
    baseMagicResist: 40,
    radius: 1.18,
    moveSpeed: 3.1,
    attackDamage: 22,
    attackRange: 6.2,
    windupDuration: 0.68,
    attackDuration: 0.28,
    recoverDuration: 0.65,
    cooldown: 1.35,
    goldDrop: 120,
    shardDrop: 50,
  },
};

/**
 * 3-Weapon Melee Shift Registry:
 * 1. Sword (균형 & 3타 초승달 검기 · 사파이어 블루)
 * 2. Twin Daggers (초고속 연격 & 3타 적 관통 돌진 X-베기 · 에메랄드 민트)
 * 3. Greathammer (중량 파괴 · 방어막/바위/폭발 수정 파쇄 · 앰버 골드)
 */
export const WEAPON_REGISTRY: Record<WeaponId, WeaponConfig> = {
  sword: {
    id: 'sword',
    name: '아스트랄 롱소드',
    shortName: '롱소드',
    roleLabel: '절단·반사·대검기',
    themeColor: '#0284c7',
    themeHex: 0x0284c7,
    accentHex: 0xbae6fd,
    comboWindow: 0.76,
    steps: [
      {
        step: 1,
        name: '1단 대횡베기',
        shape: 'sector',
        windupDuration: 0.055,
        activeDuration: 0.095,
        recoveryDuration: 0.18,
        range: 3.25,
        arcAngleDeg: 136,
        damage: 25,
        knockback: 2.9,
        moveSpeedMultiplier: 0.42,
        lungeSpeed: 2.6,
        hitstopDuration: 0.034,
        cameraShake: 0.28,
        slashStyle: 'forehand',
      },
      {
        step: 2,
        name: '2단 역섬광 베기',
        shape: 'sector',
        windupDuration: 0.055,
        activeDuration: 0.095,
        recoveryDuration: 0.19,
        range: 3.45,
        arcAngleDeg: 146,
        damage: 30,
        knockback: 3.4,
        moveSpeedMultiplier: 0.40,
        lungeSpeed: 3.1,
        hitstopDuration: 0.040,
        cameraShake: 0.36,
        slashStyle: 'backhand',
      },
      {
        step: 3,
        name: '3단 초승달 대검기',
        shape: 'sector',
        windupDuration: 0.085,
        activeDuration: 0.12,
        recoveryDuration: 0.26,
        range: 3.95,
        arcAngleDeg: 168,
        damage: 44,
        knockback: 5.2,
        moveSpeedMultiplier: 0.28,
        lungeSpeed: 4.5,
        hitstopDuration: 0.062,
        cameraShake: 0.62,
        slashStyle: 'finisher',
        firesSwordWave: true,
      },
    ],
    shiftStrike: {
      step: 2,
      name: '시프트 반월 일섬',
      shape: 'sector',
      windupDuration: 0.045,
      activeDuration: 0.11,
      recoveryDuration: 0.19,
      range: 3.9,
      arcAngleDeg: 158,
      damage: 38,
      knockback: 4.4,
      moveSpeedMultiplier: 0.48,
      lungeSpeed: 8.4,
      hitstopDuration: 0.052,
      cameraShake: 0.48,
      slashStyle: 'finisher',
      isShiftStrike: true,
    },
    dashStrike: {
      step: 2,
      name: '돌진 쾌검 찌르기',
      shape: 'sector',
      windupDuration: 0.045,
      activeDuration: 0.105,
      recoveryDuration: 0.15,
      range: 4.15,
      arcAngleDeg: 74,
      damage: 34,
      knockback: 4.2,
      moveSpeedMultiplier: 0.52,
      lungeSpeed: 10.6,
      hitstopDuration: 0.046,
      cameraShake: 0.44,
      slashStyle: 'dash_sword_thrust',
      isDashStrike: true,
    },
  },

  daggers: {
    id: 'daggers',
    name: '질풍 쌍단검',
    shortName: '쌍단검',
    roleLabel: '연타·관통 X-베기',
    themeColor: '#10b981',
    themeHex: 0x10b981,
    accentHex: 0xa7f3d0,
    comboWindow: 0.64,
    steps: [
      {
        step: 1,
        name: '1단 교차 베기',
        shape: 'sector',
        windupDuration: 0.032,
        activeDuration: 0.062,
        recoveryDuration: 0.112,
        range: 2.05,
        arcAngleDeg: 92,
        damage: 14,
        knockback: 1.2,
        moveSpeedMultiplier: 0.68,
        lungeSpeed: 3.5,
        hitstopDuration: 0.016,
        cameraShake: 0.08,
        slashStyle: 'dagger_twin',
      },
      {
        step: 2,
        name: '2단 고속 찌르기',
        shape: 'sector',
        windupDuration: 0.032,
        activeDuration: 0.066,
        recoveryDuration: 0.116,
        range: 2.25,
        arcAngleDeg: 82,
        damage: 18,
        knockback: 1.6,
        moveSpeedMultiplier: 0.66,
        lungeSpeed: 4.9,
        hitstopDuration: 0.020,
        cameraShake: 0.11,
        slashStyle: 'dagger_thrust',
      },
      {
        step: 3,
        name: '3단 관통 X-베기',
        shape: 'sector',
        windupDuration: 0.044,
        activeDuration: 0.145,
        recoveryDuration: 0.185,
        range: 2.65,
        arcAngleDeg: 122,
        damage: 30,
        secondaryBurstDamage: 22,
        bonusCritChance: 0.3,
        knockback: 2.2,
        moveSpeedMultiplier: 0.35,
        lungeSpeed: 17.0,
        hitstopDuration: 0.044,
        cameraShake: 0.34,
        slashStyle: 'dagger_pierce_x',
        pierceDash: true,
      },
    ],
    shiftStrike: {
      step: 2,
      name: '시프트 쌍섬 X-베기',
      shape: 'sector',
      windupDuration: 0.028,
      activeDuration: 0.08,
      recoveryDuration: 0.145,
      range: 2.45,
      arcAngleDeg: 125,
      damage: 30,
      bonusCritChance: 0.18,
      knockback: 2.1,
      moveSpeedMultiplier: 0.72,
      lungeSpeed: 7.8,
      hitstopDuration: 0.036,
      cameraShake: 0.25,
      slashStyle: 'dagger_pierce_x',
      isShiftStrike: true,
    },
    dashStrike: {
      step: 2,
      name: '회전 질풍 베기',
      shape: 'circle',
      windupDuration: 0.035,
      activeDuration: 0.115,
      recoveryDuration: 0.13,
      range: 2.55,
      arcAngleDeg: 360,
      aoeForwardOffset: 0.3,
      aoeRadius: 2.55,
      damage: 29,
      bonusCritChance: 0.22,
      knockback: 2.6,
      moveSpeedMultiplier: 0.72,
      lungeSpeed: 8.4,
      hitstopDuration: 0.032,
      cameraShake: 0.22,
      slashStyle: 'dash_dagger_whirl',
      isDashStrike: true,
    },
  },

  hammer: {
    id: 'hammer',
    name: '태양 대형 해머',
    shortName: '대형 해머',
    roleLabel: '파쇄·붕괴 특화',
    themeColor: '#f59e0b',
    themeHex: 0xf59e0b,
    accentHex: 0xfef08a,
    comboWindow: 0.84,
    steps: [
      {
        step: 1,
        name: '1단 대횡타',
        shape: 'sector',
        windupDuration: 0.145,
        activeDuration: 0.11,
        recoveryDuration: 0.25,
        range: 2.95,
        arcAngleDeg: 126,
        damage: 34,
        knockback: 5.0,
        moveSpeedMultiplier: 0.20,
        lungeSpeed: 2.1,
        hitstopDuration: 0.056,
        cameraShake: 0.50,
        slashStyle: 'hammer_sweep',
      },
      {
        step: 2,
        name: '2단 올려치기',
        shape: 'sector',
        windupDuration: 0.135,
        activeDuration: 0.11,
        recoveryDuration: 0.26,
        range: 3.05,
        arcAngleDeg: 118,
        damage: 40,
        knockback: 5.8,
        moveSpeedMultiplier: 0.18,
        lungeSpeed: 2.9,
        hitstopDuration: 0.064,
        cameraShake: 0.60,
        slashStyle: 'hammer_upper',
      },
      {
        step: 3,
        name: '3단 대지 분쇄',
        shape: 'circle',
        windupDuration: 0.20,
        activeDuration: 0.125,
        recoveryDuration: 0.36,
        range: 3.35,
        arcAngleDeg: 360,
        aoeForwardOffset: 1.5,
        aoeRadius: 2.55,
        damage: 64,
        knockback: 8.2,
        moveSpeedMultiplier: 0.12,
        lungeSpeed: 4.6,
        hitstopDuration: 0.082,
        cameraShake: 0.94,
        slashStyle: 'hammer_slam',
      },
    ],
    shiftStrike: {
      step: 3,
      name: '시프트 즉발 대지 강타',
      shape: 'circle',
      windupDuration: 0.075,
      activeDuration: 0.12,
      recoveryDuration: 0.28,
      range: 3.25,
      arcAngleDeg: 360,
      aoeForwardOffset: 1.4,
      aoeRadius: 2.45,
      damage: 54,
      knockback: 7.4,
      moveSpeedMultiplier: 0.22,
      lungeSpeed: 5.4,
      hitstopDuration: 0.074,
      cameraShake: 0.82,
      slashStyle: 'hammer_slam',
      isShiftStrike: true,
    },
    dashStrike: {
      step: 2,
      name: '돌진 올려치기',
      shape: 'sector',
      windupDuration: 0.082,
      activeDuration: 0.115,
      recoveryDuration: 0.22,
      range: 3.55,
      arcAngleDeg: 138,
      damage: 52,
      knockback: 9.2,
      moveSpeedMultiplier: 0.32,
      lungeSpeed: 7.8,
      hitstopDuration: 0.068,
      cameraShake: 0.70,
      slashStyle: 'dash_hammer_upper',
      isDashStrike: true,
    },
  },
};
