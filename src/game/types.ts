export enum PlayerState {
  Idle = 'Idle',
  Move = 'Move',
  Attack = 'Attack',
  Dodge = 'Dodge',
  Hit = 'Hit',
  Dead = 'Dead',
}

export type GameScreenState =
  | 'title'
  | 'playing'
  | 'paused'
  | 'boon_select'
  | 'shop_modal'
  | 'sanctuary'
  | 'floor_clear_choice'
  | 'gameover';

export type WeaponId = 'sword' | 'daggers' | 'hammer';

export type AttackPhase = 'windup' | 'active' | 'recovery';

export type AttackShape = 'sector' | 'circle';

export type SlashStyle =
  | 'forehand'
  | 'backhand'
  | 'finisher'
  | 'dagger_twin'
  | 'dagger_thrust'
  | 'dagger_spin'
  | 'dagger_pierce_x'
  | 'hammer_sweep'
  | 'hammer_upper'
  | 'hammer_slam'
  | 'dash_sword_thrust'
  | 'dash_dagger_whirl'
  | 'dash_hammer_upper';

export type BiomeId = 'courtyard' | 'ruins' | 'sanctuary_shop' | 'caldera';

export type RoomType = 'combat' | 'elite' | 'shop' | 'boss' | 'tutorial';

export type RewardKind =
  | 'boon'
  | 'gold'
  | 'max_hp'
  | 'shards'
  | 'shop_gold'
  | 'shop_heal'
  | 'boss'
  | 'floor_portal';

export type RoomPhase =
  | 'entering'
  | 'fighting'
  | 'reward_ready'
  | 'doors_open'
  | 'floor_clear_choice'
  | 'transitioning'
  | 'victory'
  | 'defeat';

export type EnemyArchetype =
  | 'training_dummy'
  | 'skirmisher'
  | 'caster'
  | 'charger'
  | 'elite_golem'
  | 'boss_warden'
  | 'boss_verdant'
  | 'boss_solaris';

export type EnemyAiState =
  | 'spawning'
  | 'move'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'dead';

export type TelegraphShape = 'none' | 'sector' | 'circle' | 'line';

export type StagePropKind =
  | 'cracked_rock'
  | 'explosive_crystal'
  | 'rune_switch'
  | 'hanging_structure'
  | 'timed_plate'
  | 'cracked_floor'
  | 'destructible_pillar';

export type FloorHazardPhase = 'idle' | 'warning' | 'active' | 'disabled';

export type BoonRarity = 'common' | 'rare' | 'epic';

export type BoonCategory = 'shift' | 'weapon' | 'mobility';

export type BoonId =
  | 'shift_surge'
  | 'shift_lightning'
  | 'shift_momentum'
  | 'shift_haste'
  | 'weapon_might'
  | 'weapon_crit'
  | 'weapon_reach'
  | 'weapon_vampiric'
  | 'mobility_extra_dash'
  | 'mobility_ambush'
  | 'mobility_nova'
  | 'mobility_vitality';

export type MetaUpgradeId = 'vitality' | 'might' | 'celerity' | 'fortune' | 'defiance';

export interface Vec2 {
  x: number;
  z: number;
}

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
  height?: number;
}

export interface StagePropState {
  id: string;
  kind: StagePropKind;
  x: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  active: boolean;
  triggered: boolean;
  hitFlashTimer: number;
  cooldownTimer: number;
  rewardHint?: 'gold' | 'heal';
  /** Hanging structure drop / Pillar topple animation progress (0 = intact, 0..1 = falling/toppling, 1 = landed) */
  fallProgress?: number;
  fallAngle?: number;
  fallImpactDone?: boolean;
  /** Timed plate (Daggers): current rapid-hit / step charge count and active countdown window */
  chargeCount?: number;
  chargeTarget?: number;
  windowTimer?: number;
  maxWindowTimer?: number;
  /** Cracked floor (Hammer): true once shattered into an open chasm pitfall */
  pitOpen?: boolean;
  pitEnemyCooldowns?: Record<string, number>;
}

export interface FloorHazardState {
  id: string;
  x: number;
  z: number;
  radius: number;
  phase: FloorHazardPhase;
  timer: number;
  idleDuration: number;
  warningDuration: number;
  activeDuration: number;
  disabledTimer: number;
  playerHitCooldown: number;
  enemyHitCooldowns: Record<string, number>;
}

export interface AttackStepConfig {
  step: 1 | 2 | 3;
  name: string;
  shape: AttackShape;
  windupDuration: number;
  activeDuration: number;
  recoveryDuration: number;
  range: number;
  arcAngleDeg: number;
  aoeForwardOffset?: number;
  aoeRadius?: number;
  damage: number;
  knockback: number;
  moveSpeedMultiplier: number;
  lungeSpeed: number;
  hitstopDuration: number;
  cameraShake: number;
  slashStyle: SlashStyle;
  isShiftStrike?: boolean;
  isDashStrike?: boolean;
  firesSwordWave?: boolean;
  pierceDash?: boolean;
  bonusCritChance?: number;
  secondaryBurstDamage?: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortName: string;
  roleLabel: string;
  themeColor: string;
  themeHex: number;
  accentHex: number;
  comboWindow: number;
  steps: readonly [AttackStepConfig, AttackStepConfig, AttackStepConfig];
  shiftStrike: AttackStepConfig;
  dashStrike: AttackStepConfig;
}

export interface BoonDefinition {
  id: BoonId;
  name: string;
  category: BoonCategory;
  categoryLabel: string;
  accentColor: string;
  description: (rarity: BoonRarity) => string;
  shortTag: string;
}

export interface ActiveBoon {
  id: BoonId;
  name: string;
  category: BoonCategory;
  categoryLabel: string;
  rarity: BoonRarity;
  accentColor: string;
  description: string;
}

export interface BoonOffer extends ActiveBoon {
  rarityLabel: string;
}

export interface ComputedPlayerStats {
  damageMultiplier: number;
  shiftBonusMultiplier: number;
  critChance: number;
  critMultiplier: number;
  aoeScale: number;
  shiftCooldownMultiplier: number;
  dashRechargeMultiplier: number;
  extraDashCharges: number;
  lifeStealOnHit: number;
  hasShiftLightning: boolean;
  shiftLightningDamage: number;
  hasDashNova: boolean;
  dashNovaDamage: number;
  postDashBonusDamage: number;
  shiftChainDamagePerStack: number;
  bonusMaxHp: number;
}

export interface MetaSaveData {
  version: number;
  shards: number;
  upgrades: Record<MetaUpgradeId, number>;
  runsAttempted: number;
  runsCompleted: number;
  bestRoomReached: number;
  bestFloorReached: number;
  bestClearSeconds: number | null;
  tutorialCompleted: boolean;
}

export interface MetaUpgradeConfig {
  id: MetaUpgradeId;
  name: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  summary: (level: number) => string;
  nextBonusLabel: string;
}

export interface DoorOption {
  index: 0 | 1;
  x: number;
  z: number;
  nextRoomIndex: number;
  nextFloorIndex: number;
  nextRoomType: RoomType;
  nextBiomeId: BiomeId;
  rewardKind: RewardKind;
  rewardLabel: string;
  accentColor: string;
  unlocked: boolean;
  isFloorPortal?: boolean;
}

export interface ShopItem {
  id: string;
  slotIndex: 0 | 1 | 2;
  x: number;
  z: number;
  name: string;
  description: string;
  cost: number;
  kind: 'heal' | 'boon' | 'max_hp' | 'shards';
  amount: number;
  accentColor: string;
  purchased: boolean;
}

export interface RoomRewardOrb {
  active: boolean;
  claimed: boolean;
  kind: RewardKind;
  label: string;
  x: number;
  z: number;
  accentColor: string;
}

export interface PlayerSimState {
  state: PlayerState;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  aimAngle: number;
  aimWorldX: number;
  aimWorldZ: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  trailHoldTimer: number;
  weaponId: WeaponId;
  weaponShiftCooldown: number;
  shiftLightningCooldown: number;
  speedBuffTimer: number;
  isShiftAttack: boolean;
  isDashAttack: boolean;
  dashAttackWindowTimer: number;
  shiftChainCount: number;
  shiftChainTimer: number;
  postDashBuffTimer: number;
  comboStep: 0 | 1 | 2 | 3;
  activeAttackStep: 1 | 2 | 3;
  attackTimer: number;
  attackPhase: AttackPhase;
  attackAngle: number;
  attackHitIds: Set<string>;
  comboResetTimer: number;
  dashCharges: number;
  maxDashCharges: number;
  dashRechargeTimer: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  dashAfterimageTimer: number;
  invulnerableTimer: number;
  hitStunTimer: number;
  hurtFlashTimer: number;
  walkCycle: number;
  moveSpeedRatio: number;
}

export interface EnemySimState {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  isElite: boolean;
  isBoss: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  trailHoldTimer: number;
  armor: number;
  maxArmor: number;
  defense: number;
  magicResist: number;
  shredTimer: number;
  aiState: EnemyAiState;
  stateTimer: number;
  attackCooldown: number;
  attackPattern: number;
  phase: 1 | 2;
  hasAttackToken: boolean;
  hitPlayerThisAttack: boolean;
  telegraphShape: TelegraphShape;
  telegraphAngle: number;
  telegraphRange: number;
  telegraphArcDeg: number;
  telegraphX: number;
  telegraphZ: number;
  telegraphRadius: number;
  telegraphProgress: number; // 0..1
  hitFlashTimer: number;
  wobbleAngleX: number;
  wobbleAngleZ: number;
  wobbleVelX: number;
  wobbleVelZ: number;
  koTimer: number;
  walkCycle: number;
  damageScale: number;
}

export interface ProjectileSimState {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  colorHex: number;
  active: boolean;
  deflected?: boolean;
}

export interface PlayerProjectileState {
  id: string;
  kind: 'sword_wave';
  x: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  hitIds: Set<string>;
  colorHex: number;
  active: boolean;
}

export interface DelayedXBurstState {
  enemyId: string;
  timer: number;
  damage: number;
  isCrit: boolean;
  dirX: number;
  dirZ: number;
}

export interface TutorialChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface TutorialHudState {
  active: boolean;
  stage: 1 | 2 | 3;
  title: string;
  subtitle: string;
  completed: boolean;
  items: TutorialChecklistItem[];
}

export interface TutorialSimState extends TutorialHudState {
  moveDistance: number;
  dashed: boolean;
  combo3Done: boolean;
  hammerRockBroken: boolean;
  swordSwitchTriggered: boolean;
  daggerXHit: boolean;
  shiftStrikeDone: boolean;
  stageAdvanceTimer: number;
}

export interface RunSimState {
  floorIndex: number; // 1, 2, 3, 4+ (endless)
  isEndless: boolean;
  roomIndex: number; // 1..roomsInFloor
  totalRooms: number; // rooms in current floor
  totalRoomsCleared: number;
  biomeId: BiomeId;
  roomType: RoomType;
  roomNodeTypes: RoomType[]; // room node blueprint for current floor
  squadName: string | null;
  lastSquadId: string | null;
  lastLayoutId: string | null;
  phase: RoomPhase;
  phaseTimer: number;
  currentRewardKind: RewardKind;
  waveIndex: number;
  totalWaves: number;
  gold: number;
  shardsEarned: number;
  defeatedCount: number;
  maxShiftChain: number;
  elapsedRunTime: number;
  deathDefiancesLeft: number;
  maxDeathDefiances: number;
  activeBoons: ActiveBoon[];
  pendingBoonOffers: BoonOffer[] | null;
  rewardOrb: RoomRewardOrb;
  doors: DoorOption[];
  shopItems: ShopItem[];
  coverObstacles: CircleObstacle[];
  stageProps: StagePropState[];
  floorHazards: FloorHazardState[];
  fountainUsed: boolean;
  tutorial: TutorialSimState | null;
}

export interface StepInput {
  moveScreenX: number;
  moveScreenY: number;
  aimWorldX: number;
  aimWorldZ: number;
  hasAimPoint: boolean;
  attackPressed: boolean;
  dashPressed: boolean;
  shiftDir?: -1 | 0 | 1;
  interactPressed?: boolean;
}

export type SimEvent =
  | {
      type: 'weapon_shift';
      fromWeapon: WeaponId;
      toWeapon: WeaponId;
      x: number;
      z: number;
      triggeredShiftStrike: boolean;
    }
  | {
      type: 'shift_cooldown_blocked';
      remaining: number;
    }
  | {
      type: 'projectile_deflected';
      x: number;
      z: number;
      angle: number;
    }
  | {
      type: 'hanging_rope_cut';
      propId: string;
      x: number;
      z: number;
    }
  | {
      type: 'hanging_structure_crash';
      propId: string;
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'timed_plate_tick';
      propId: string;
      x: number;
      z: number;
      charge: number;
      target: number;
    }
  | {
      type: 'timed_plate_activated';
      propId: string;
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'timed_plate_expired';
      propId: string;
      x: number;
      z: number;
    }
  | {
      type: 'cracked_floor_broken';
      propId: string;
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'pitfall_drop';
      enemyId: string;
      x: number;
      z: number;
      damage: number;
    }
  | {
      type: 'pillar_toppled';
      propId: string;
      x: number;
      z: number;
      angle: number;
    }
  | {
      type: 'armor_shred';
      enemyId: string;
      x: number;
      z: number;
    }
  | {
      type: 'slash';
      weaponId: WeaponId;
      step: 1 | 2 | 3;
      style: SlashStyle;
      isShiftStrike: boolean;
      isDashAttack?: boolean;
      x: number;
      z: number;
      angle: number;
      range: number;
      arcAngleDeg: number;
      aoeForwardOffset?: number;
      aoeRadius?: number;
    }
  | {
      type: 'sword_wave_spawn';
      x: number;
      z: number;
      angle: number;
    }
  | {
      type: 'dagger_x_burst';
      x: number;
      z: number;
      angle: number;
    }
  | {
      type: 'hit';
      weaponId: WeaponId;
      enemyId: string;
      damage: number;
      step: 1 | 2 | 3;
      isFinisher: boolean;
      isShiftStrike: boolean;
      isCrit: boolean;
      isLightning?: boolean;
      isWave?: boolean;
      hitX: number;
      hitZ: number;
      dirX: number;
      dirZ: number;
      cameraShake: number;
    }
  | {
      type: 'prop_hit';
      propId: string;
      kind: StagePropKind;
      x: number;
      z: number;
      damage: number;
      weaponId: WeaponId;
    }
  | {
      type: 'prop_destroyed';
      propId: string;
      kind: StagePropKind;
      x: number;
      z: number;
      rewardHint?: 'gold' | 'heal';
    }
  | {
      type: 'crystal_explosion';
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'rune_switch_triggered';
      x: number;
      z: number;
    }
  | {
      type: 'hazard_trigger';
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'enemy_ko';
      enemyId: string;
      archetype: EnemyArchetype;
      x: number;
      z: number;
      isBoss: boolean;
    }
  | {
      type: 'enemy_telegraph';
      enemyId: string;
      archetype: EnemyArchetype;
      x: number;
      z: number;
    }
  | {
      type: 'enemy_attack';
      enemyId: string;
      archetype: EnemyArchetype;
      x: number;
      z: number;
      isAoE: boolean;
      aoeRadius?: number;
    }
  | {
      type: 'player_hit';
      damage: number;
      x: number;
      z: number;
      remainingHp: number;
    }
  | {
      type: 'death_defiance';
      x: number;
      z: number;
      remainingDefiances: number;
    }
  | {
      type: 'lightning_strike';
      x: number;
      z: number;
    }
  | {
      type: 'dash_nova';
      x: number;
      z: number;
      radius: number;
    }
  | {
      type: 'dash_start';
      weaponId: WeaponId;
      x: number;
      z: number;
      dirX: number;
      dirZ: number;
      wasCancel: boolean;
    }
  | {
      type: 'dash_afterimage';
      weaponId: WeaponId;
      x: number;
      z: number;
      facingAngle: number;
    }
  | {
      type: 'dash_recharged';
      charges: number;
    }
  | {
      type: 'room_clear';
      roomIndex: number;
      rewardKind: RewardKind;
      x: number;
      z: number;
    }
  | {
      type: 'boon_offer';
      offers: BoonOffer[];
    }
  | {
      type: 'reward_claimed';
      kind: RewardKind;
      label: string;
      x: number;
      z: number;
    }
  | {
      type: 'doors_unlocked';
      roomIndex: number;
    }
  | {
      type: 'room_transition';
      nextFloorIndex: number;
      nextRoomIndex: number;
      nextBiomeId: BiomeId;
      nextRoomType: RoomType;
      isNewFloor: boolean;
    }
  | {
      type: 'floor_clear_choice';
      floorIndex: number;
    }
  | {
      type: 'tutorial_stage_clear';
      stage: 1 | 2 | 3;
    }
  | {
      type: 'tutorial_complete';
    }
  | {
      type: 'shop_purchased';
      itemName: string;
      x: number;
      z: number;
    }
  | {
      type: 'boss_phase2';
      x: number;
      z: number;
    }
  | {
      type: 'run_victory';
      summary: RunSummary;
    }
  | {
      type: 'run_defeat';
      summary: RunSummary;
    };

export interface RunSummary {
  victory: boolean;
  floorReached: number;
  roomReached: number;
  totalRooms: number;
  totalRoomsCleared: number;
  isEndless: boolean;
  elapsedSeconds: number;
  defeatedCount: number;
  maxShiftChain: number;
  goldCollected: number;
  shardsEarned: number;
  boons: ActiveBoon[];
}

export interface ProjectedEnemyHud {
  id: string;
  name: string;
  isElite: boolean;
  screenX: number;
  screenY: number;
  visible: boolean;
  hp: number;
  maxHp: number;
  trailHp: number;
  armor: number;
  maxArmor: number;
  defense: number;
  magicResist: number;
  isShredded: boolean;
  hitFlashing: boolean;
  isWindup: boolean;
}

export interface ProjectedDoorHud {
  index: 0 | 1;
  screenX: number;
  screenY: number;
  visible: boolean;
  rewardKind: RewardKind;
  rewardLabel: string;
  accentColor: string;
  unlocked: boolean;
  isNear: boolean;
  isFloorPortal?: boolean;
}

export interface InteractPromptHud {
  kind: 'reward' | 'door' | 'shop_item' | 'fountain';
  label: string;
  sublabel?: string;
  screenX: number;
  screenY: number;
  canAfford?: boolean;
  targetId: string;
}

export interface DamageNumberItem {
  id: number;
  value: number;
  weaponId: WeaponId;
  isFinisher: boolean;
  isShiftStrike: boolean;
  isCrit?: boolean;
  isLightning?: boolean;
  isPlayerDamage?: boolean;
  screenX: number;
  screenY: number;
}

export interface BossHudInfo {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  trailHp: number;
  defense: number;
  magicResist: number;
  isShredded: boolean;
  hitFlashing: boolean;
  phase: 1 | 2;
}

export interface MinimapEntity {
  id: string;
  x: number; // 0..1 across ARENA_WIDTH
  z: number; // 0..1 across ARENA_DEPTH
  kind:
    | 'enemy'
    | 'elite'
    | 'boss'
    | 'pillar'
    | 'cracked_rock'
    | 'explosive_crystal'
    | 'rune_switch'
    | 'hanging_structure'
    | 'timed_plate'
    | 'cracked_floor'
    | 'destructible_pillar'
    | 'hazard_idle'
    | 'hazard_warn'
    | 'hazard_active'
    | 'reward'
    | 'shop';
  active?: boolean;
}

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  aimAngle: number;
  biomeAccent: string;
  doors: Array<{
    index: 0 | 1;
    x: number;
    z: number;
    unlocked: boolean;
    color: string;
    isFloorPortal?: boolean;
  }>;
  entities: MinimapEntity[];
}

export interface WorldOverlayFrame {
  enemies: Array<{ id: string; x: number; y: number; visible: boolean }>;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  trailHp: number;
  hurtFlashing: boolean;
  deathDefiancesLeft: number;
  maxDeathDefiances: number;
  dashCharges: number;
  maxDashCharges: number;
  dashRechargeProgress: number;
  weaponId: WeaponId;
  weaponName: string;
  shiftCooldownProgress: number;
  shiftCooldownRemaining: number;
  speedBuffRemaining: number;
  shiftChainCount: number;
  shiftChainProgress: number;
  isShiftAttack: boolean;
  isDashAttack: boolean;
  comboStep: 0 | 1 | 2 | 3;
  comboTimerProgress: number;
  playerState: PlayerState;
  isInvulnerable: boolean;
  // Multi-floor & Dungeon state
  floorIndex: number;
  isEndless: boolean;
  roomIndex: number;
  totalRooms: number;
  roomNodeTypes: RoomType[];
  biomeId: BiomeId;
  biomeName: string;
  roomType: RoomType;
  roomPhase: RoomPhase;
  squadName: string | null;
  waveIndex: number;
  totalWaves: number;
  enemiesRemaining: number;
  gold: number;
  shardsEarned: number;
  activeBoons: ActiveBoon[];
  boss: BossHudInfo | null;
  enemies: ProjectedEnemyHud[];
  doors: ProjectedDoorHud[];
  interactPrompt: InteractPromptHud | null;
  bannerText: string | null;
  minimap: MinimapSnapshot;
  tutorial: TutorialHudState | null;
}
