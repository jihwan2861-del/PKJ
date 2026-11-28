import { computePlayerStats, rollBoonOffers } from './boons';
import {
  CORE_STORY_FLOORS,
  CRACKED_FLOOR_PIT_DAMAGE,
  CRACKED_FLOOR_RADIUS,
  DAGGER_X_BURST_DELAY,
  DAGGER_X_INVULN,
  DASH_AFTERIMAGE_INTERVAL,
  DASH_ATTACK_WINDOW,
  DASH_CANCEL_MIN_ELAPSED,
  DASH_DURATION,
  DASH_INVULN_DURATION,
  DASH_MAX_CHARGES,
  DASH_RECHARGE_TIME,
  DASH_SPEED,
  ENEMY_ARCHETYPES,
  ENEMY_HIT_FLASH_DURATION,
  ENEMY_KNOCKBACK_DAMP,
  ENEMY_KO_ANIM_DURATION,
  EXPLOSIVE_CRYSTAL_DAMAGE,
  EXPLOSIVE_CRYSTAL_RADIUS,
  HAMMER_ARMOR_BREAK_MULT,
  HAMMER_PROP_DAMAGE_MULT,
  HAMMER_SHRED_DURATION,
  HAMMER_SHRED_RATIO,
  HANGING_STRUCTURE_DAMAGE,
  HANGING_STRUCTURE_RADIUS,
  HP_TRAIL_HOLD_DURATION,
  INPUT_BUFFER_WINDOW,
  INTERACT_RADIUS,
  MAX_CONCURRENT_ENEMY_ATTACKERS,
  MAX_DELTA_TIME,
  PILLAR_TOPPLE_DAMAGE,
  PILLAR_TOPPLE_LENGTH,
  PILLAR_TOPPLE_WIDTH,
  PLAYER_ACCEL,
  PLAYER_DECEL,
  PLAYER_MAX_HP,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Z,
  REWARD_ORB_POS,
  RUNE_SWITCH_DISABLE_DURATION,
  RUNE_SWITCH_SHOCK_DAMAGE,
  SHIFT_CHAIN_WINDOW,
  SHIFT_LIGHTNING_ICD,
  SHOP_FOUNTAIN_POS,
  SWORD_DEFLECT_DAMAGE,
  SWORD_DEFLECT_SPEED_MULT,
  SWORD_WAVE_DAMAGE,
  SWORD_WAVE_LIFE,
  SWORD_WAVE_RADIUS,
  SWORD_WAVE_SPEED,
  TIMED_PLATE_BUFF_DURATION,
  TIMED_PLATE_BURST_DAMAGE,
  TIMED_PLATE_BURST_RADIUS,
  TIMED_PLATE_HITS_REQUIRED,
  TIMED_PLATE_WINDOW,
  WEAPON_REGISTRY,
  WEAPON_SHIFT_COOLDOWN,
} from './constants';
import {
  buildTutorialStage,
  createEnemyInstance,
  generateNextDoorOptions,
  generateShopInventory,
  getFloorBlueprint,
  getRoomPlan,
  REWARD_META,
  spawnRoomWave,
} from './dungeon';
import {
  cycleWeaponId,
  dampAngle,
  isTargetInAttackSector,
  isTargetInCircleAoE,
  normalizeAngle,
  resolveArenaCollision,
  resolveCircleStaticPush,
  screenInputToWorldDir,
  stepHpTrail,
} from './math';
import { createDefaultMetaSave } from './meta';
import {
  type AttackStepConfig,
  type BoonId,
  type CircleObstacle,
  type ComputedPlayerStats,
  type DelayedXBurstState,
  type EnemySimState,
  type MetaSaveData,
  type PlayerProjectileState,
  type PlayerSimState,
  PlayerState,
  type ProjectileSimState,
  type RewardKind,
  type RunSimState,
  type RunSummary,
  type SimEvent,
  type StagePropState,
  type StepInput,
  type TutorialSimState,
  type WeaponConfig,
  type WeaponId,
} from './types';

const ALLOWED_TRANSITIONS: Record<PlayerState, ReadonlySet<PlayerState>> = {
  [PlayerState.Idle]: new Set([
    PlayerState.Move,
    PlayerState.Attack,
    PlayerState.Dodge,
    PlayerState.Hit,
    PlayerState.Dead,
  ]),
  [PlayerState.Move]: new Set([
    PlayerState.Idle,
    PlayerState.Attack,
    PlayerState.Dodge,
    PlayerState.Hit,
    PlayerState.Dead,
  ]),
  [PlayerState.Attack]: new Set([
    PlayerState.Attack,
    PlayerState.Dodge,
    PlayerState.Move,
    PlayerState.Idle,
    PlayerState.Hit,
    PlayerState.Dead,
  ]),
  [PlayerState.Dodge]: new Set([
    PlayerState.Idle,
    PlayerState.Move,
    PlayerState.Attack,
    PlayerState.Dead,
  ]),
  [PlayerState.Hit]: new Set([
    PlayerState.Idle,
    PlayerState.Move,
    PlayerState.Dodge,
    PlayerState.Dead,
  ]),
  [PlayerState.Dead]: new Set([]),
};

let projSeq = 1;
let playerProjSeq = 1;

export class GameSimulation {
  public player: PlayerSimState;
  public enemies: EnemySimState[] = [];
  public projectiles: ProjectileSimState[] = [];
  public playerProjectiles: PlayerProjectileState[] = [];
  public run: RunSimState;
  public meta: MetaSaveData;
  public hitstopTimer = 0;
  public elapsedTime = 0;

  private rng: () => number;
  private attackBufferTimer = 0;
  private dashBufferTimer = 0;
  private shiftBufferTimer = 0;
  private shiftBufferDir: -1 | 0 | 1 = 0;
  private slashEmittedForCurrentAttack = false;
  private pierceAfterimageAccum = 0;
  private bossSummonedPhase2 = false;
  private delayedXBursts: DelayedXBurstState[] = [];
  private events: SimEvent[] = [];

  constructor(meta?: MetaSaveData, rng: () => number = Math.random) {
    this.rng = rng;
    this.meta = meta ?? createDefaultMetaSave();
    this.player = this.createInitialPlayer(this.meta);
    this.run = this.createInitialRunState(this.meta);
    this.loadRoom(1, 1, 'boon', false, false);
  }

  public startNewRun(meta?: MetaSaveData, startFloor = 1, startRoom = 1): SimEvent[] {
    this.events.length = 0;
    if (meta) {
      this.meta = meta;
    }
    this.player = this.createInitialPlayer(this.meta);
    this.run = this.createInitialRunState(this.meta);
    this.hitstopTimer = 0;
    this.elapsedTime = 0;
    this.attackBufferTimer = 0;
    this.dashBufferTimer = 0;
    this.shiftBufferTimer = 0;
    this.shiftBufferDir = 0;
    this.slashEmittedForCurrentAttack = false;
    this.bossSummonedPhase2 = false;
    this.projectiles = [];
    this.playerProjectiles = [];
    this.delayedXBursts = [];

    const f = Math.max(1, Math.floor(startFloor));
    const floorBp = getFloorBlueprint(f);
    const r = Math.max(1, Math.min(floorBp.roomTypes.length, Math.floor(startRoom)));
    this.run.isEndless = f > CORE_STORY_FLOORS;
    const rewardKind: RewardKind = floorBp.roomTypes[r - 1] === 'boss' ? 'boss' : 'boon';
    this.loadRoom(f, r, rewardKind, true, true);
    return [...this.events];
  }

  public startTutorial(meta?: MetaSaveData): SimEvent[] {
    this.events.length = 0;
    if (meta) {
      this.meta = meta;
    }
    this.player = this.createInitialPlayer(this.meta);
    this.run = this.createInitialRunState(this.meta);
    this.hitstopTimer = 0;
    this.elapsedTime = 0;
    this.attackBufferTimer = 0;
    this.dashBufferTimer = 0;
    this.shiftBufferTimer = 0;
    this.shiftBufferDir = 0;
    this.slashEmittedForCurrentAttack = false;
    this.projectiles = [];
    this.playerProjectiles = [];
    this.delayedXBursts = [];

    this.run.tutorial = this.createTutorialStageState(1);
    this.loadTutorialStage(1, true);
    return [...this.events];
  }

  public advanceTutorialStageManual(): SimEvent[] {
    this.events.length = 0;
    if (!this.run.tutorial) return [];
    if (this.run.tutorial.stage < 3) {
      const nextStage = (this.run.tutorial.stage + 1) as 2 | 3;
      this.run.tutorial = this.createTutorialStageState(nextStage);
      this.loadTutorialStage(nextStage, true);
    } else {
      this.run.tutorial.completed = true;
      this.events.push({ type: 'tutorial_complete' });
    }
    return [...this.events];
  }

  private createTutorialStageState(stage: 1 | 2 | 3): TutorialSimState {
    if (stage === 1) {
      return {
        active: true,
        stage: 1,
        title: '튜토리얼 1/3 · 기본 조작과 3단 검기',
        subtitle: '이동, 회피 대시, 장검 3단 콤보(초승달 검기)를 익혀보세요.',
        moveDistance: 0,
        dashed: false,
        combo3Done: false,
        hammerRockBroken: false,
        swordSwitchTriggered: false,
        daggerXHit: false,
        shiftStrikeDone: false,
        completed: false,
        stageAdvanceTimer: 0,
        items: [
          { id: 'move', label: 'WASD로 아레나 이동하기', done: false },
          { id: 'dash', label: '우클릭 또는 Space로 회피 대시', done: false },
          { id: 'combo3', label: '좌클릭 3연타로 장검 검기 발사', done: false },
        ],
      };
    }
    if (stage === 2) {
      return {
        active: true,
        stage: 2,
        title: '튜토리얼 2/3 · 3종 무기 전환과 맵 기믹',
        subtitle: 'Q/E로 무기를 바꾸며 각 무기에 특화된 스테이지 기믹을 풀어보세요.',
        moveDistance: 0,
        dashed: false,
        combo3Done: false,
        hammerRockBroken: false,
        swordSwitchTriggered: false,
        daggerXHit: false,
        shiftStrikeDone: false,
        completed: false,
        stageAdvanceTimer: 0,
        items: [
          { id: 'hammer_rock', label: '대형 해머(Q/E)로 좌측 균열 바위 파괴', done: false },
          { id: 'sword_switch', label: '롱소드 3타 검기로 북쪽 룬 스위치 작동', done: false },
          { id: 'dagger_x', label: '쌍단검 3타 관통 X-베기로 우측 더미 타격', done: false },
        ],
      };
    }
    return {
      active: true,
      stage: 3,
      title: '튜토리얼 3/3 · 심화 연계 실전',
      subtitle: '공격 중 무기 전환(시프트 강타)과 폭발 수정을 활용해 적을 제압하세요.',
      moveDistance: 0,
      dashed: false,
      combo3Done: false,
      hammerRockBroken: false,
      swordSwitchTriggered: false,
      daggerXHit: false,
      shiftStrikeDone: false,
      completed: false,
      stageAdvanceTimer: 0,
      items: [
        { id: 'shift_strike', label: '공격 도중 Q/E 입력으로 시프트 강타 발동', done: false },
        { id: 'clear_spar', label: '폭발 수정 연계 등으로 수련 적 전원 처치', done: false },
      ],
    };
  }

  private loadTutorialStage(stage: 1 | 2 | 3, emitEvent: boolean): void {
    const built = buildTutorialStage(stage);
    this.run.floorIndex = 1;
    this.run.roomIndex = stage;
    this.run.totalRooms = 3;
    this.run.roomNodeTypes = ['tutorial', 'tutorial', 'tutorial'];
    this.run.biomeId = stage === 3 ? 'ruins' : 'courtyard';
    this.run.roomType = 'tutorial';
    this.run.squadName = `수련 ${stage}단계`;
    this.run.waveIndex = 0;
    this.run.totalWaves = 1;
    this.run.coverObstacles = built.coverObstacles;
    this.run.stageProps = built.stageProps;
    this.run.floorHazards = built.floorHazards;
    this.run.doors = [];
    this.run.shopItems = [];
    this.run.rewardOrb.active = false;
    this.enemies = built.enemies;
    this.projectiles = [];
    this.playerProjectiles = [];
    this.delayedXBursts = [];

    this.player.x = PLAYER_SPAWN_X;
    this.player.z = PLAYER_SPAWN_Z;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.facingAngle = Math.PI;
    this.player.aimAngle = Math.PI;
    this.player.hp = this.player.maxHp;
    this.player.state = PlayerState.Idle;
    this.player.comboStep = 0;
    this.player.isShiftAttack = false;
    this.player.isDashAttack = false;
    this.player.dashAttackWindowTimer = 0;
    this.player.invulnerableTimer = 0.5;
    if (stage === 1) {
      this.player.weaponId = 'sword';
    }

    this.run.phase = 'fighting';
    this.run.phaseTimer = 0;

    if (emitEvent) {
      this.events.push({
        type: 'room_transition',
        nextFloorIndex: 1,
        nextRoomIndex: stage,
        nextBiomeId: this.run.biomeId,
        nextRoomType: 'tutorial',
        isNewFloor: false,
      });
    }
  }

  public reset(): void {
    this.startNewRun(this.meta, 1, 1);
  }

  private createInitialPlayer(meta: MetaSaveData): PlayerSimState {
    const initialFacing = Math.PI;
    const maxHp = PLAYER_MAX_HP + (meta.upgrades.vitality ?? 0) * 15;
    return {
      state: PlayerState.Idle,
      x: PLAYER_SPAWN_X,
      z: PLAYER_SPAWN_Z,
      vx: 0,
      vz: 0,
      facingAngle: initialFacing,
      aimAngle: initialFacing,
      aimWorldX: 0,
      aimWorldZ: -2.0,
      hp: maxHp,
      maxHp,
      trailHp: maxHp,
      trailHoldTimer: 0,
      weaponId: 'sword',
      weaponShiftCooldown: 0,
      shiftLightningCooldown: 0,
      speedBuffTimer: 0,
      isShiftAttack: false,
      isDashAttack: false,
      dashAttackWindowTimer: 0,
      shiftChainCount: 0,
      shiftChainTimer: 0,
      postDashBuffTimer: 0,
      comboStep: 0,
      activeAttackStep: 1,
      attackTimer: 0,
      attackPhase: 'windup',
      attackAngle: initialFacing,
      attackHitIds: new Set<string>(),
      comboResetTimer: 0,
      dashCharges: DASH_MAX_CHARGES,
      maxDashCharges: DASH_MAX_CHARGES,
      dashRechargeTimer: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
      dashAfterimageTimer: 0,
      invulnerableTimer: 0,
      hitStunTimer: 0,
      hurtFlashTimer: 0,
      walkCycle: 0,
      moveSpeedRatio: 0,
    };
  }

  private createInitialRunState(meta: MetaSaveData): RunSimState {
    const defiances = meta.upgrades.defiance ?? 0;
    const startGold = (meta.upgrades.fortune ?? 0) * 30;
    return {
      floorIndex: 1,
      isEndless: false,
      roomIndex: 1,
      totalRooms: 5,
      totalRoomsCleared: 0,
      biomeId: 'courtyard',
      roomType: 'combat',
      roomNodeTypes: ['combat', 'combat', 'elite', 'shop', 'boss'],
      squadName: null,
      lastSquadId: null,
      lastLayoutId: null,
      phase: 'entering',
      phaseTimer: 0.35,
      currentRewardKind: 'boon',
      waveIndex: 0,
      totalWaves: 1,
      gold: startGold,
      shardsEarned: 0,
      defeatedCount: 0,
      maxShiftChain: 0,
      elapsedRunTime: 0,
      deathDefiancesLeft: defiances,
      maxDeathDefiances: defiances,
      activeBoons: [],
      pendingBoonOffers: null,
      rewardOrb: {
        active: false,
        claimed: false,
        kind: 'boon',
        label: REWARD_META.boon.label,
        x: REWARD_ORB_POS.x,
        z: REWARD_ORB_POS.z,
        accentColor: REWARD_META.boon.color,
      },
      doors: [],
      shopItems: [],
      coverObstacles: [],
      stageProps: [],
      floorHazards: [],
      fountainUsed: false,
      tutorial: null,
    };
  }

  public getComputedStats(): ComputedPlayerStats {
    return computePlayerStats(this.run.activeBoons, this.meta, this.player.shiftChainCount);
  }

  private getSolidObstacles(): CircleObstacle[] {
    const list: CircleObstacle[] = [...this.run.coverObstacles];
    for (let i = 0; i < this.run.stageProps.length; i++) {
      const prop = this.run.stageProps[i];
      if (!prop.active) continue;
      if (
        prop.kind === 'cracked_rock' ||
        prop.kind === 'explosive_crystal' ||
        (prop.kind === 'destructible_pillar' && !prop.triggered)
      ) {
        list.push({ x: prop.x, z: prop.z, radius: prop.radius });
      }
    }
    return list;
  }

  public loadRoom(
    floorIndex: number,
    roomIndex: number,
    rewardKind: RewardKind,
    emitEvent = true,
    isNewFloor = false,
  ): void {
    const plan = getRoomPlan(floorIndex, roomIndex, this.rng, this.run.lastLayoutId);
    this.run.floorIndex = plan.floorIndex;
    this.run.roomIndex = plan.roomIndex;
    this.run.totalRooms = plan.totalRooms;
    this.run.roomNodeTypes = plan.roomNodeTypes;
    this.run.biomeId = plan.biomeId;
    this.run.roomType = plan.roomType;
    this.run.totalWaves = plan.totalWaves;
    this.run.waveIndex = 0;
    this.run.lastLayoutId = plan.layoutId;
    this.run.currentRewardKind = rewardKind === 'floor_portal' ? 'boon' : rewardKind;
    this.run.coverObstacles = plan.coverObstacles;
    this.run.stageProps = plan.stageProps;
    this.run.floorHazards = plan.floorHazards;
    this.run.pendingBoonOffers = null;
    this.run.fountainUsed = false;
    this.run.tutorial = null;
    this.bossSummonedPhase2 = false;

    // Reset player to South entrance facing North
    this.player.x = PLAYER_SPAWN_X;
    this.player.z = PLAYER_SPAWN_Z;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.facingAngle = Math.PI;
    this.player.aimAngle = Math.PI;
    this.player.aimWorldX = 0;
    this.player.aimWorldZ = -2.0;
    this.player.state = PlayerState.Idle;
    this.player.comboStep = 0;
    this.player.isShiftAttack = false;
    this.player.isDashAttack = false;
    this.player.dashAttackWindowTimer = 0;
    this.player.invulnerableTimer = 0.6;
    this.projectiles = [];
    this.playerProjectiles = [];
    this.delayedXBursts = [];

    // Floor transition recovery bonus (30% HP restored on entering a deeper floor)
    if (isNewFloor && floorIndex > 1) {
      const healAmt = Math.round(this.player.maxHp * 0.3);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
    }

    // Apply Shop entrance arrival perk
    if (plan.roomType === 'shop') {
      if (rewardKind === 'shop_gold') {
        this.run.gold += 30;
      } else if (rewardKind === 'shop_heal') {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      }
    }

    // Prepare twin exit doors (or Next Floor Portals after Floor Boss)
    this.run.doors = generateNextDoorOptions(plan.floorIndex, plan.roomIndex, this.rng);

    const orbReward = this.run.currentRewardKind;
    this.run.rewardOrb = {
      active: false,
      claimed: false,
      kind: orbReward,
      label: REWARD_META[orbReward]?.label ?? REWARD_META.boon.label,
      x: REWARD_ORB_POS.x,
      z: REWARD_ORB_POS.z,
      accentColor: REWARD_META[orbReward]?.color ?? '#38bdf8',
    };

    if (plan.roomType === 'shop') {
      this.enemies = [];
      this.run.squadName = null;
      this.run.shopItems = generateShopInventory(plan.floorIndex, this.rng);
      this.run.phase = 'doors_open';
      this.run.phaseTimer = 0;
      for (const d of this.run.doors) d.unlocked = true;
    } else {
      this.run.shopItems = [];
      const spawned = spawnRoomWave(
        plan.floorIndex,
        plan.roomIndex,
        plan.roomType,
        0,
        this.rng,
        this.run.lastSquadId,
      );
      this.enemies = spawned.enemies;
      this.run.lastSquadId = spawned.squadId;
      this.run.squadName = spawned.squadName;
      this.run.phase = 'entering';
      this.run.phaseTimer = 0.35;
    }

    if (emitEvent) {
      this.events.push({
        type: 'room_transition',
        nextFloorIndex: plan.floorIndex,
        nextRoomIndex: plan.roomIndex,
        nextBiomeId: plan.biomeId,
        nextRoomType: plan.roomType,
        isNewFloor,
      });
    }
  }

  public finishRunVictory(): SimEvent[] {
    this.events.length = 0;
    this.run.phase = 'victory';
    this.run.shardsEarned += 45;
    this.events.push({
      type: 'run_victory',
      summary: this.buildRunSummary(true),
    });
    return [...this.events];
  }

  public continueToEndlessMode(): SimEvent[] {
    this.events.length = 0;
    this.run.isEndless = true;
    this.run.shardsEarned += 30; // Milestone bonus for daring Endless Deep
    this.loadRoom(this.run.floorIndex + 1, 1, 'boon', true, true);
    return [...this.events];
  }

  public getWeaponConfig(): WeaponConfig {
    return WEAPON_REGISTRY[this.player.weaponId];
  }

  public getActiveAttackConfig(): AttackStepConfig {
    const weapon = this.getWeaponConfig();
    if (this.player.isShiftAttack) {
      return weapon.shiftStrike;
    }
    if (this.player.isDashAttack) {
      return weapon.dashStrike;
    }
    return weapon.steps[this.player.activeAttackStep - 1];
  }

  public canTransition(next: PlayerState): boolean {
    return ALLOWED_TRANSITIONS[this.player.state].has(next);
  }

  private transitionTo(next: PlayerState): boolean {
    if (!this.canTransition(next)) {
      return false;
    }
    this.player.state = next;
    return true;
  }

  public selectBoon(boonId: BoonId): SimEvent[] {
    this.events.length = 0;
    const offers = this.run.pendingBoonOffers;
    if (!offers) return [];
    const chosen = offers.find((o) => o.id === boonId);
    if (!chosen) return [];

    const prevMaxHp = this.player.maxHp;
    this.run.activeBoons.push({
      id: chosen.id,
      name: chosen.name,
      category: chosen.category,
      categoryLabel: chosen.categoryLabel,
      rarity: chosen.rarity,
      accentColor: chosen.accentColor,
      description: chosen.description,
    });
    this.run.pendingBoonOffers = null;

    const stats = this.getComputedStats();
    const newMaxHp = PLAYER_MAX_HP + stats.bonusMaxHp;
    if (newMaxHp > prevMaxHp) {
      const gain = newMaxHp - prevMaxHp;
      this.player.maxHp = newMaxHp;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + gain);
    }
    const newMaxDash = DASH_MAX_CHARGES + stats.extraDashCharges;
    if (newMaxDash > this.player.maxDashCharges) {
      const diff = newMaxDash - this.player.maxDashCharges;
      this.player.maxDashCharges = newMaxDash;
      this.player.dashCharges = Math.min(newMaxDash, this.player.dashCharges + diff);
    }

    if (this.run.phase === 'reward_ready') {
      this.unlockRoomDoors();
    }
    return [...this.events];
  }

  public buyShopItem(itemId: string): { bought: boolean; events: SimEvent[] } {
    this.events.length = 0;
    const item = this.run.shopItems.find((s) => s.id === itemId && !s.purchased);
    if (!item || this.run.gold < item.cost) {
      return { bought: false, events: [] };
    }

    this.run.gold -= item.cost;
    item.purchased = true;

    if (item.kind === 'heal') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.amount);
    } else if (item.kind === 'max_hp') {
      this.player.maxHp += item.amount;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.amount);
    } else if (item.kind === 'shards') {
      this.run.shardsEarned += item.amount;
    } else if (item.kind === 'boon') {
      const rarityBoostRoom = this.run.floorIndex * 2 + this.run.roomIndex;
      const offers = rollBoonOffers(this.run.activeBoons, rarityBoostRoom, this.rng);
      this.run.pendingBoonOffers = offers;
      this.events.push({ type: 'boon_offer', offers });
    }

    this.events.push({
      type: 'shop_purchased',
      itemName: item.name,
      x: item.x,
      z: item.z,
    });
    return { bought: true, events: [...this.events] };
  }

  public enterDoor(doorIndex: 0 | 1): SimEvent[] {
    this.events.length = 0;
    if (this.run.phase !== 'doors_open') return [];
    const door = this.run.doors[doorIndex];
    if (!door || !door.unlocked) return [];
    const isNewFloor = door.nextFloorIndex !== this.run.floorIndex;
    const nextReward: RewardKind =
      door.isFloorPortal ? (door.index === 0 ? 'boon' : 'shards') : door.rewardKind;
    this.loadRoom(door.nextFloorIndex, door.nextRoomIndex, nextReward, true, isNewFloor);
    return [...this.events];
  }

  public interactNearest(): SimEvent[] {
    this.events.length = 0;
    this.tryHandleInteraction();
    return [...this.events];
  }

  private unlockRoomDoors(): void {
    this.run.phase = 'doors_open';
    for (let i = 0; i < this.run.doors.length; i++) {
      this.run.doors[i].unlocked = true;
    }
    this.events.push({ type: 'doors_unlocked', roomIndex: this.run.roomIndex });
  }

  public applyDamageToPlayer(amount: number): boolean {
    const p = this.player;
    if (
      p.state === PlayerState.Dead ||
      p.invulnerableTimer > 0 ||
      amount <= 0 ||
      this.run.phase === 'victory' ||
      this.run.phase === 'defeat' ||
      this.run.phase === 'floor_clear_choice'
    ) {
      return false;
    }

    const dmg = Math.max(1, Math.round(amount));
    const prevHp = p.hp;
    if (this.run.tutorial) {
      // Tutorial safety net: player still feels hits & hurt flash but never dies in training
      p.hp = Math.max(20, p.hp - dmg);
    } else {
      p.hp = Math.max(0, p.hp - dmg);
    }
    if (p.hp < prevHp) {
      p.trailHp = Math.max(p.trailHp, prevHp);
      p.trailHoldTimer = HP_TRAIL_HOLD_DURATION;
    }
    p.hurtFlashTimer = 0.22;
    p.invulnerableTimer = 0.55;

    this.events.push({
      type: 'player_hit',
      damage: dmg,
      x: p.x,
      z: p.z,
      remainingHp: p.hp,
    });

    if (p.hp <= 0) {
      if (this.run.deathDefiancesLeft > 0) {
        this.run.deathDefiancesLeft -= 1;
        p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
        p.trailHp = p.hp;
        p.trailHoldTimer = 0;
        p.invulnerableTimer = 1.65;
        this.hitstopTimer = 0.10;
        for (const e of this.enemies) {
          if (e.aiState === 'dead') continue;
          const dx = e.x - p.x;
          const dz = e.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          if (dist < 5.5) {
            e.vx += (dx / dist) * 11;
            e.vz += (dz / dist) * 11;
          }
        }
        this.events.push({
          type: 'death_defiance',
          x: p.x,
          z: p.z,
          remainingDefiances: this.run.deathDefiancesLeft,
        });
        return true;
      }

      this.transitionTo(PlayerState.Dead);
      p.vx = 0;
      p.vz = 0;
      this.run.phase = 'defeat';
      this.events.push({
        type: 'run_defeat',
        summary: this.buildRunSummary(false),
      });
    } else if (p.state !== PlayerState.Dodge && this.transitionTo(PlayerState.Hit)) {
      p.hitStunTimer = 0.14;
    }
    return true;
  }

  public buildRunSummary(victory: boolean): RunSummary {
    return {
      victory,
      floorReached: this.run.floorIndex,
      roomReached: this.run.roomIndex,
      totalRooms: this.run.totalRooms,
      totalRoomsCleared: this.run.totalRoomsCleared,
      isEndless: this.run.isEndless,
      elapsedSeconds: this.run.elapsedRunTime,
      defeatedCount: this.run.defeatedCount,
      maxShiftChain: this.run.maxShiftChain,
      goldCollected: this.run.gold,
      shardsEarned: this.run.shardsEarned,
      boons: [...this.run.activeBoons],
    };
  }

  public step(rawDt: number, input: StepInput): SimEvent[] {
    this.events.length = 0;
    const dt = Math.max(0, Math.min(rawDt, MAX_DELTA_TIME));
    if (dt === 0) return this.events;

    this.elapsedTime += dt;
    if (
      this.run.phase !== 'victory' &&
      this.run.phase !== 'defeat' &&
      this.run.phase !== 'floor_clear_choice' &&
      !this.run.tutorial
    ) {
      this.run.elapsedRunTime += dt;
    }

    // 1. Input buffers
    if (input.attackPressed) {
      this.attackBufferTimer = INPUT_BUFFER_WINDOW;
    } else if (this.attackBufferTimer > 0) {
      this.attackBufferTimer = Math.max(0, this.attackBufferTimer - dt);
    }

    if (input.dashPressed) {
      this.dashBufferTimer = INPUT_BUFFER_WINDOW;
    } else if (this.dashBufferTimer > 0) {
      this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    }

    const shiftDir = input.shiftDir ?? 0;
    if (shiftDir !== 0) {
      this.shiftBufferDir = shiftDir;
      this.shiftBufferTimer = INPUT_BUFFER_WINDOW;
    } else if (this.shiftBufferTimer > 0) {
      this.shiftBufferTimer = Math.max(0, this.shiftBufferTimer - dt);
      if (this.shiftBufferTimer === 0) this.shiftBufferDir = 0;
    }

    // 2. Always keep aim updated
    this.updateAim(input);

    // 3. Hitstop pause
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.hitFlashTimer > 0) {
          e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt * 0.45);
        }
      }
      return this.events;
    }

    // 4. Room entry brief beat
    if (this.run.phase === 'entering') {
      this.run.phaseTimer -= dt;
      if (this.run.phaseTimer <= 0) {
        this.run.phase = 'fighting';
      }
    }

    // 5. Timers & delayed Twin Daggers X-bursts
    this.updateTimers(dt);
    this.updateDelayedXBursts(dt);

    // 6. Player FSM
    const prevX = this.player.x;
    const prevZ = this.player.z;
    const moveDir = screenInputToWorldDir(input.moveScreenX, input.moveScreenY);
    const hasMoveInput = moveDir.x !== 0 || moveDir.z !== 0;
    this.updatePlayerStateMachine(dt, moveDir.x, moveDir.z, hasMoveInput);

    // Track tutorial movement progress
    if (this.run.tutorial && this.run.tutorial.stage === 1) {
      this.run.tutorial.moveDistance += Math.hypot(this.player.x - prevX, this.player.z - prevZ);
    }

    // 7. Interaction (F key) or walking into open exit door
    if (input.interactPressed) {
      this.tryHandleInteraction();
    } else if (this.run.phase === 'doors_open') {
      this.checkDoorAutoThreshold();
    }

    // 8. Stage Props, Floor Hazards, Player Projectiles, Enemy AI & Projectiles
    this.updateStagePropsAndHazards(dt);
    this.updatePlayerProjectiles(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);

    if (this.run.tutorial) {
      this.updateTutorialProgress(dt);
    } else if (this.run.phase === 'fighting') {
      this.checkWaveAndRoomCompletion();
    }

    return this.events;
  }

  private updateTutorialProgress(dt: number): void {
    const tut = this.run.tutorial;
    if (!tut || tut.completed) return;

    if (tut.stage === 1) {
      tut.items[0].done = tut.moveDistance >= 2.8;
      tut.items[1].done = tut.dashed;
      tut.items[2].done = tut.combo3Done;
    } else if (tut.stage === 2) {
      tut.items[0].done = tut.hammerRockBroken;
      tut.items[1].done = tut.swordSwitchTriggered;
      tut.items[2].done = tut.daggerXHit;
    } else if (tut.stage === 3) {
      const allCleared = this.enemies.every((e) => e.aiState === 'dead');
      tut.items[0].done = tut.shiftStrikeDone;
      tut.items[1].done = allCleared;
    }

    const stageDone = tut.items.every((it) => it.done);
    if (stageDone) {
      if (tut.stageAdvanceTimer === 0) {
        this.events.push({ type: 'tutorial_stage_clear', stage: tut.stage });
      }
      tut.stageAdvanceTimer += dt;
      if (tut.stageAdvanceTimer >= 0.9) {
        if (tut.stage < 3) {
          const next = (tut.stage + 1) as 2 | 3;
          this.run.tutorial = this.createTutorialStageState(next);
          this.loadTutorialStage(next, true);
        } else {
          tut.completed = true;
          this.events.push({ type: 'tutorial_complete' });
        }
      }
    }
  }

  private tryHandleInteraction(): boolean {
    const p = this.player;
    if (p.state === PlayerState.Dead) return false;

    // 1. Reward Orb at room center
    if (this.run.phase === 'reward_ready' && this.run.rewardOrb.active && !this.run.rewardOrb.claimed) {
      const dist = Math.hypot(p.x - this.run.rewardOrb.x, p.z - this.run.rewardOrb.z);
      if (dist <= INTERACT_RADIUS) {
        this.claimRewardOrb();
        return true;
      }
    }

    // 2. Shop Pedestals & Healing Fountain
    if (this.run.roomType === 'shop') {
      if (!this.run.fountainUsed && Math.hypot(p.x - SHOP_FOUNTAIN_POS.x, p.z - SHOP_FOUNTAIN_POS.z) <= INTERACT_RADIUS) {
        this.run.fountainUsed = true;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
        this.events.push({
          type: 'reward_claimed',
          kind: 'shop_heal',
          label: '성소 샘물 (+30 HP)',
          x: SHOP_FOUNTAIN_POS.x,
          z: SHOP_FOUNTAIN_POS.z,
        });
        return true;
      }

      let bestItem = null;
      let bestDist = INTERACT_RADIUS;
      for (const item of this.run.shopItems) {
        if (item.purchased) continue;
        const d = Math.hypot(p.x - item.x, p.z - item.z);
        if (d <= bestDist) {
          bestDist = d;
          bestItem = item;
        }
      }
      if (bestItem && this.run.gold >= bestItem.cost) {
        this.buyShopItem(bestItem.id);
        return true;
      }
    }

    // 3. Unlocked North Exit Doors / Next-Floor Portals
    if (this.run.phase === 'doors_open') {
      for (let i = 0; i < this.run.doors.length; i++) {
        const door = this.run.doors[i];
        if (!door.unlocked) continue;
        if (Math.hypot(p.x - door.x, p.z - door.z) <= INTERACT_RADIUS + 0.3) {
          const isNewFloor = door.nextFloorIndex !== this.run.floorIndex;
          const nextReward: RewardKind =
            door.isFloorPortal ? (door.index === 0 ? 'boon' : 'shards') : door.rewardKind;
          this.loadRoom(door.nextFloorIndex, door.nextRoomIndex, nextReward, true, isNewFloor);
          return true;
        }
      }
    }

    return false;
  }

  private checkDoorAutoThreshold(): void {
    const p = this.player;
    for (let i = 0; i < this.run.doors.length; i++) {
      const door = this.run.doors[i];
      if (!door.unlocked) continue;
      if (Math.abs(p.x - door.x) < 1.15 && p.z < door.z + 0.68) {
        const isNewFloor = door.nextFloorIndex !== this.run.floorIndex;
        const nextReward: RewardKind =
          door.isFloorPortal ? (door.index === 0 ? 'boon' : 'shards') : door.rewardKind;
        this.loadRoom(door.nextFloorIndex, door.nextRoomIndex, nextReward, true, isNewFloor);
        return;
      }
    }
  }

  private claimRewardOrb(): void {
    const orb = this.run.rewardOrb;
    orb.claimed = true;
    orb.active = false;

    if (orb.kind === 'boon') {
      const rarityDepth = this.run.floorIndex * 2 + this.run.roomIndex;
      const offers = rollBoonOffers(this.run.activeBoons, rarityDepth, this.rng);
      this.run.pendingBoonOffers = offers;
      this.events.push({
        type: 'reward_claimed',
        kind: orb.kind,
        label: orb.label,
        x: orb.x,
        z: orb.z,
      });
      this.events.push({ type: 'boon_offer', offers });
      return;
    }

    if (orb.kind === 'gold') {
      this.run.gold += 80;
    } else if (orb.kind === 'max_hp') {
      this.player.maxHp += 25;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
    } else if (orb.kind === 'shards') {
      this.run.shardsEarned += 20 + (this.run.floorIndex - 1) * 5;
    }

    this.events.push({
      type: 'reward_claimed',
      kind: orb.kind,
      label: orb.label,
      x: orb.x,
      z: orb.z,
    });
    this.unlockRoomDoors();
  }

  private checkWaveAndRoomCompletion(): void {
    if (this.run.phase !== 'fighting') return;

    const anyAlive = this.enemies.some((e) => e.aiState !== 'dead');
    if (anyAlive) return;

    // Spawn next wave if remaining
    if (this.run.waveIndex + 1 < this.run.totalWaves) {
      this.run.waveIndex += 1;
      const nextWave = spawnRoomWave(
        this.run.floorIndex,
        this.run.roomIndex,
        this.run.roomType,
        this.run.waveIndex,
        this.rng,
        this.run.lastSquadId,
      );
      this.run.lastSquadId = nextWave.squadId;
      this.run.squadName = nextWave.squadName;
      this.enemies.push(...nextWave.enemies);
      return;
    }

    this.run.totalRoomsCleared += 1;

    // Floor Boss cleared!
    if (this.run.roomType === 'boss') {
      if (this.run.floorIndex === CORE_STORY_FLOORS && !this.run.isEndless) {
        // 3rd Floor Final Boss Cleared -> Let player choose: Claim Victory OR Enter Endless Deep (Floor 4+)!
        this.run.phase = 'floor_clear_choice';
        this.run.shardsEarned += 35;
        this.events.push({
          type: 'floor_clear_choice',
          floorIndex: this.run.floorIndex,
        });
        return;
      }

      // Floor 1 / Floor 2 / Floor 4+ Boss cleared -> spawn high-tier Boon Orb -> unlocks Twin Next-Floor Portals!
      this.run.phase = 'reward_ready';
      this.run.rewardOrb = {
        active: true,
        claimed: false,
        kind: 'boon',
        label: `${this.run.floorIndex}층 보스 전리품 (축복)`,
        x: REWARD_ORB_POS.x,
        z: REWARD_ORB_POS.z,
        accentColor: '#38bdf8',
      };
      this.run.shardsEarned += 18 + this.run.floorIndex * 8;
      this.events.push({
        type: 'room_clear',
        roomIndex: this.run.roomIndex,
        rewardKind: 'boon',
        x: this.run.rewardOrb.x,
        z: this.run.rewardOrb.z,
      });
      return;
    }

    // Combat / Elite room cleared -> spawn central reward orb
    this.run.phase = 'reward_ready';
    this.run.rewardOrb.active = true;
    this.run.rewardOrb.claimed = false;
    const floorShardBonus = Math.max(0, this.run.floorIndex - 1) * 3;
    this.run.shardsEarned += (this.run.roomType === 'elite' ? 12 : 5) + floorShardBonus;
    this.events.push({
      type: 'room_clear',
      roomIndex: this.run.roomIndex,
      rewardKind: this.run.rewardOrb.kind,
      x: this.run.rewardOrb.x,
      z: this.run.rewardOrb.z,
    });
  }

  private updateAim(input: StepInput): void {
    const p = this.player;
    if (input.hasAimPoint) {
      p.aimWorldX = input.aimWorldX;
      p.aimWorldZ = input.aimWorldZ;
      const dx = p.aimWorldX - p.x;
      const dz = p.aimWorldZ - p.z;
      if (dx * dx + dz * dz > 1e-4) {
        p.aimAngle = normalizeAngle(Math.atan2(dx, dz));
      }
    }
  }

  private updateTimers(dt: number): void {
    const p = this.player;
    const stats = this.getComputedStats();

    if (p.invulnerableTimer > 0) p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
    if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - dt);
    const pTrail = stepHpTrail(p.hp, p.trailHp, p.trailHoldTimer, p.maxHp, dt);
    p.trailHp = pTrail.trailHp;
    p.trailHoldTimer = pTrail.trailHoldTimer;
    if (p.postDashBuffTimer > 0) p.postDashBuffTimer = Math.max(0, p.postDashBuffTimer - dt);
    if (p.dashAttackWindowTimer > 0) {
      p.dashAttackWindowTimer = Math.max(0, p.dashAttackWindowTimer - dt);
    }
    if (p.weaponShiftCooldown > 0) p.weaponShiftCooldown = Math.max(0, p.weaponShiftCooldown - dt);
    if (p.shiftLightningCooldown > 0) {
      p.shiftLightningCooldown = Math.max(0, p.shiftLightningCooldown - dt);
    }
    if (p.speedBuffTimer > 0) {
      p.speedBuffTimer = Math.max(0, p.speedBuffTimer - dt);
    }

    if (p.shiftChainTimer > 0) {
      p.shiftChainTimer -= dt;
      if (p.shiftChainTimer <= 0) {
        p.shiftChainTimer = 0;
        p.shiftChainCount = 0;
      }
    }

    const effectiveDashRecharge = DASH_RECHARGE_TIME / stats.dashRechargeMultiplier;
    if (p.dashCharges < p.maxDashCharges) {
      p.dashRechargeTimer += dt;
      while (p.dashRechargeTimer >= effectiveDashRecharge && p.dashCharges < p.maxDashCharges) {
        p.dashRechargeTimer -= effectiveDashRecharge;
        p.dashCharges += 1;
        this.events.push({ type: 'dash_recharged', charges: p.dashCharges });
      }
      if (p.dashCharges >= p.maxDashCharges) {
        p.dashRechargeTimer = 0;
      }
    } else {
      p.dashRechargeTimer = 0;
    }

    if (p.state !== PlayerState.Attack && p.comboStep > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) {
        p.comboStep = 0;
        p.comboResetTimer = 0;
      }
    }
  }

  private updateDelayedXBursts(dt: number): void {
    for (let i = this.delayedXBursts.length - 1; i >= 0; i--) {
      const burst = this.delayedXBursts[i];
      burst.timer -= dt;
      if (burst.timer <= 0) {
        this.delayedXBursts.splice(i, 1);
        const target = this.enemies.find((e) => e.id === burst.enemyId && e.aiState !== 'dead');
        if (target) {
          this.events.push({
            type: 'dagger_x_burst',
            x: target.x,
            z: target.z,
            angle: Math.atan2(burst.dirX, burst.dirZ),
          });
          this.damageEnemy(
            target,
            burst.damage,
            target.x - burst.dirX,
            target.z - burst.dirZ,
            2.6,
            0.28,
            3,
            true,
            false,
            burst.isCrit,
            false,
            'daggers',
          );
        }
      }
    }
  }

  private tryExecuteWeaponShift(): boolean {
    const p = this.player;
    if (
      this.shiftBufferTimer <= 0 ||
      this.shiftBufferDir === 0 ||
      p.state === PlayerState.Dead ||
      p.state === PlayerState.Hit
    ) {
      return false;
    }

    if (p.weaponShiftCooldown > 0) {
      this.events.push({
        type: 'shift_cooldown_blocked',
        remaining: p.weaponShiftCooldown,
      });
      this.shiftBufferTimer = 0;
      this.shiftBufferDir = 0;
      return false;
    }

    const inMidAttackCancel =
      p.state === PlayerState.Attack &&
      (p.attackPhase === 'active' || p.attackPhase === 'recovery');

    if (p.state === PlayerState.Attack && p.attackPhase === 'windup') {
      return false;
    }

    const stats = this.getComputedStats();
    const dir = this.shiftBufferDir as -1 | 1;
    const fromWeapon = p.weaponId;
    const toWeapon = cycleWeaponId(fromWeapon, dir);

    p.weaponId = toWeapon;
    p.weaponShiftCooldown = WEAPON_SHIFT_COOLDOWN * stats.shiftCooldownMultiplier;
    this.shiftBufferTimer = 0;
    this.shiftBufferDir = 0;

    const shouldShiftStrike =
      (inMidAttackCancel || (p.state !== PlayerState.Dodge && p.comboStep > 0)) &&
      this.canTransition(PlayerState.Attack);

    this.events.push({
      type: 'weapon_shift',
      fromWeapon,
      toWeapon,
      x: p.x,
      z: p.z,
      triggeredShiftStrike: shouldShiftStrike,
    });

    if (shouldShiftStrike && this.run.tutorial && this.run.tutorial.stage === 3) {
      this.run.tutorial.shiftStrikeDone = true;
    }

    // Shift Lightning Boon: ONLY triggers on combat Shift Strike AND respects internal cooldown
    if (stats.hasShiftLightning && shouldShiftStrike && p.shiftLightningCooldown <= 0) {
      let nearest: EnemySimState | null = null;
      let nearestDist = 9.5;
      for (const e of this.enemies) {
        if (e.aiState === 'dead') continue;
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        p.shiftLightningCooldown = SHIFT_LIGHTNING_ICD;
        this.events.push({ type: 'lightning_strike', x: nearest.x, z: nearest.z });
        this.damageEnemy(
          nearest,
          stats.shiftLightningDamage,
          0,
          0,
          2.2,
          0.22,
          2,
          false,
          true,
          false,
          true,
          p.weaponId,
          false,
          'magic',
        );
      }
    }

    if (shouldShiftStrike) {
      this.startShiftStrike();
    } else {
      p.comboStep = 0;
      p.comboResetTimer = 0;
      p.isShiftAttack = false;
      p.isDashAttack = false;
    }

    return true;
  }

  private updatePlayerStateMachine(
    dt: number,
    moveDirX: number,
    moveDirZ: number,
    hasMoveInput: boolean,
  ): void {
    const p = this.player;
    if (p.state === PlayerState.Dead) return;

    if (
      this.dashBufferTimer > 0 &&
      p.dashCharges > 0 &&
      p.state !== PlayerState.Dodge &&
      this.canTransition(PlayerState.Dodge)
    ) {
      this.startDash(moveDirX, moveDirZ, hasMoveInput);
    }

    this.tryExecuteWeaponShift();

    switch (p.state) {
      case PlayerState.Idle:
      case PlayerState.Move: {
        if (this.attackBufferTimer > 0 && this.canTransition(PlayerState.Attack)) {
          if (p.dashAttackWindowTimer > 0) {
            this.startDashAttack();
          } else {
            this.startNormalAttack();
          }
          this.stepAttack(dt, moveDirX, moveDirZ, hasMoveInput);
          break;
        }

        const maxSpeed = PLAYER_MAX_SPEED * (p.speedBuffTimer > 0 ? 1.22 : 1.0);
        this.applyLocomotion(dt, moveDirX, moveDirZ, maxSpeed);
        p.facingAngle = dampAngle(p.facingAngle, p.aimAngle, 22, dt);

        const speed = Math.hypot(p.vx, p.vz);
        p.moveSpeedRatio = Math.min(1, speed / maxSpeed);
        if (speed > 0.15) {
          p.walkCycle += speed * dt * 2.15;
          if (p.state !== PlayerState.Move) this.transitionTo(PlayerState.Move);
        } else if (!hasMoveInput && p.state !== PlayerState.Idle) {
          this.transitionTo(PlayerState.Idle);
        }
        break;
      }

      case PlayerState.Attack: {
        this.stepAttack(dt, moveDirX, moveDirZ, hasMoveInput);
        break;
      }

      case PlayerState.Dodge: {
        this.stepDash(dt, moveDirX, moveDirZ, hasMoveInput);
        break;
      }

      case PlayerState.Hit: {
        p.hitStunTimer -= dt;
        this.applyLocomotion(dt, 0, 0, 0);
        if (p.hitStunTimer <= 0) {
          this.transitionTo(hasMoveInput ? PlayerState.Move : PlayerState.Idle);
        }
        break;
      }
    }

    this.integratePlayerPosition(dt);
  }

  private applyLocomotion(dt: number, dirX: number, dirZ: number, maxSpeed: number): void {
    const p = this.player;
    const targetVx = dirX * maxSpeed;
    const targetVz = dirZ * maxSpeed;
    const accelRate = dirX !== 0 || dirZ !== 0 ? PLAYER_ACCEL : PLAYER_DECEL;
    const maxDelta = accelRate * dt;
    const dvx = targetVx - p.vx;
    const dvz = targetVz - p.vz;
    const dist = Math.hypot(dvx, dvz);
    if (dist <= maxDelta || dist < 1e-6) {
      p.vx = targetVx;
      p.vz = targetVz;
    } else {
      const ratio = maxDelta / dist;
      p.vx += dvx * ratio;
      p.vz += dvz * ratio;
    }
  }

  private startNormalAttack(): void {
    const p = this.player;
    const weapon = this.getWeaponConfig();
    const nextStep: 1 | 2 | 3 = p.comboStep === 1 ? 2 : p.comboStep === 2 ? 3 : 1;

    this.transitionTo(PlayerState.Attack);
    p.isShiftAttack = false;
    p.isDashAttack = false;
    p.dashAttackWindowTimer = 0;
    p.activeAttackStep = nextStep;
    p.comboStep = nextStep;
    p.attackTimer = 0;
    p.attackPhase = 'windup';
    p.attackAngle = p.aimAngle;
    p.facingAngle = p.attackAngle;
    p.attackHitIds.clear();
    p.comboResetTimer = weapon.comboWindow;
    this.attackBufferTimer = 0;
    this.slashEmittedForCurrentAttack = false;
    this.pierceAfterimageAccum = 0;
  }

  private startDashAttack(): void {
    const p = this.player;
    const weapon = this.getWeaponConfig();
    const cfg = weapon.dashStrike;

    this.transitionTo(PlayerState.Attack);
    p.isShiftAttack = false;
    p.isDashAttack = true;
    p.dashAttackWindowTimer = 0;
    p.dashTimer = 0;
    p.activeAttackStep = cfg.step;
    p.comboStep = cfg.step;
    p.attackTimer = 0;
    p.attackPhase = 'windup';
    p.attackAngle = p.aimAngle;
    p.facingAngle = p.attackAngle;
    p.attackHitIds.clear();
    p.comboResetTimer = weapon.comboWindow;
    p.invulnerableTimer = Math.max(p.invulnerableTimer, 0.10);
    this.attackBufferTimer = 0;
    this.slashEmittedForCurrentAttack = false;
    this.pierceAfterimageAccum = 0;
  }

  private startShiftStrike(): void {
    const p = this.player;
    const weapon = this.getWeaponConfig();
    const cfg = weapon.shiftStrike;

    this.transitionTo(PlayerState.Attack);
    p.isShiftAttack = true;
    p.isDashAttack = false;
    p.dashAttackWindowTimer = 0;
    p.activeAttackStep = cfg.step;
    p.comboStep = cfg.step;
    p.attackTimer = 0;
    p.attackPhase = 'windup';
    p.attackAngle = p.aimAngle;
    p.facingAngle = p.attackAngle;
    p.attackHitIds.clear();
    p.comboResetTimer = weapon.comboWindow;
    p.shiftChainCount += 1;
    p.shiftChainTimer = SHIFT_CHAIN_WINDOW;
    if (p.shiftChainCount > this.run.maxShiftChain) {
      this.run.maxShiftChain = p.shiftChainCount;
    }
    this.attackBufferTimer = 0;
    this.slashEmittedForCurrentAttack = false;
    this.pierceAfterimageAccum = 0;
  }

  private spawnSwordWave(stats: ComputedPlayerStats): void {
    const p = this.player;
    const dirX = Math.sin(p.attackAngle);
    const dirZ = Math.cos(p.attackAngle);
    const waveDmg = Math.max(1, Math.round(SWORD_WAVE_DAMAGE * stats.damageMultiplier));

    this.playerProjectiles.push({
      id: `swave-${playerProjSeq++}`,
      kind: 'sword_wave',
      x: p.x + dirX * 1.05,
      z: p.z + dirZ * 1.05,
      vx: dirX * SWORD_WAVE_SPEED,
      vz: dirZ * SWORD_WAVE_SPEED,
      angle: p.attackAngle,
      radius: SWORD_WAVE_RADIUS * stats.aoeScale,
      damage: waveDmg,
      life: 0,
      maxLife: SWORD_WAVE_LIFE,
      hitIds: new Set<string>(),
      colorHex: 0x38bdf8,
      active: true,
    });

    this.events.push({
      type: 'sword_wave_spawn',
      x: p.x + dirX * 0.9,
      z: p.z + dirZ * 0.9,
      angle: p.attackAngle,
    });
  }

  private stepAttack(dt: number, moveDirX: number, moveDirZ: number, hasMoveInput: boolean): void {
    const p = this.player;
    const cfg = this.getActiveAttackConfig();
    const weapon = this.getWeaponConfig();
    const stats = this.getComputedStats();

    p.attackTimer += dt;
    p.facingAngle = p.attackAngle;

    const windupEnd = cfg.windupDuration;
    const activeEnd = windupEnd + cfg.activeDuration;
    const totalDuration = activeEnd + cfg.recoveryDuration;

    if (p.attackTimer < windupEnd) {
      p.attackPhase = 'windup';
      this.applyLocomotion(dt, moveDirX, moveDirZ, PLAYER_MAX_SPEED * cfg.moveSpeedMultiplier);
    } else if (p.attackTimer < activeEnd) {
      p.attackPhase = 'active';
      if (!this.slashEmittedForCurrentAttack) {
        this.slashEmittedForCurrentAttack = true;
        this.events.push({
          type: 'slash',
          weaponId: p.weaponId,
          step: cfg.step,
          style: cfg.slashStyle,
          isShiftStrike: p.isShiftAttack,
          isDashAttack: p.isDashAttack,
          x: p.x,
          z: p.z,
          angle: p.attackAngle,
          range: cfg.range * stats.aoeScale,
          arcAngleDeg: cfg.arcAngleDeg,
          aoeForwardOffset: cfg.aoeForwardOffset,
          aoeRadius: cfg.aoeRadius ? cfg.aoeRadius * stats.aoeScale : undefined,
        });

        // Longsword 3rd hit fires piercing Crescent Sword Wave!
        if (cfg.firesSwordWave) {
          this.spawnSwordWave(stats);
          if (this.run.tutorial && this.run.tutorial.stage === 1) {
            this.run.tutorial.combo3Done = true;
          }
        }

        // Twin Daggers 3rd hit grants brief pierce invulnerability + trail burst!
        if (cfg.pierceDash) {
          p.invulnerableTimer = Math.max(p.invulnerableTimer, DAGGER_X_INVULN);
          this.events.push({
            type: 'dash_afterimage',
            weaponId: 'daggers',
            x: p.x,
            z: p.z,
            facingAngle: p.attackAngle,
          });
        }
      }

      if (cfg.pierceDash) {
        this.pierceAfterimageAccum += dt;
        if (this.pierceAfterimageAccum >= 0.038) {
          this.pierceAfterimageAccum -= 0.038;
          this.events.push({
            type: 'dash_afterimage',
            weaponId: 'daggers',
            x: p.x,
            z: p.z,
            facingAngle: p.attackAngle,
          });
        }
      }

      const lungeVx = Math.sin(p.attackAngle) * cfg.lungeSpeed;
      const lungeVz = Math.cos(p.attackAngle) * cfg.lungeSpeed;
      const steerVx = moveDirX * PLAYER_MAX_SPEED * cfg.moveSpeedMultiplier * 0.5;
      const steerVz = moveDirZ * PLAYER_MAX_SPEED * cfg.moveSpeedMultiplier * 0.5;
      p.vx = lungeVx + steerVx;
      p.vz = lungeVz + steerVz;

      this.checkAttackHits(cfg, stats);
    } else {
      p.attackPhase = 'recovery';
      this.applyLocomotion(dt, moveDirX, moveDirZ, PLAYER_MAX_SPEED * cfg.moveSpeedMultiplier * 0.85);

      const comboChainTime = activeEnd + cfg.recoveryDuration * 0.56;
      if (this.attackBufferTimer > 0 && p.attackTimer >= comboChainTime) {
        this.startNormalAttack();
        return;
      }

      if (p.attackTimer >= totalDuration) {
        const finishedFinisher = cfg.step === 3 && !p.isShiftAttack && !p.isDashAttack;
        p.comboResetTimer = finishedFinisher ? 0 : weapon.comboWindow;
        if (finishedFinisher) p.comboStep = 0;
        p.isShiftAttack = false;
        p.isDashAttack = false;
        this.transitionTo(hasMoveInput ? PlayerState.Move : PlayerState.Idle);
      }
    }

    p.moveSpeedRatio = Math.min(1, Math.hypot(p.vx, p.vz) / PLAYER_MAX_SPEED);
  }

  private checkAttackHits(cfg: AttackStepConfig, stats: ComputedPlayerStats): void {
    const p = this.player;
    let landedHitThisFrame = false;

    const aoeOffset = cfg.aoeForwardOffset ?? 1.4;
    const aoeCenterX = p.x + Math.sin(p.attackAngle) * aoeOffset;
    const aoeCenterZ = p.z + Math.cos(p.attackAngle) * aoeOffset;
    const aoeRadius = (cfg.aoeRadius ?? 2.4) * stats.aoeScale;
    const effectiveRange = cfg.range * stats.aoeScale;

    // 1. Check Enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      if (enemy.aiState === 'dead' || p.attackHitIds.has(enemy.id)) {
        continue;
      }

      const hit =
        cfg.shape === 'circle'
          ? isTargetInCircleAoE(aoeCenterX, aoeCenterZ, aoeRadius, enemy.x, enemy.z, enemy.radius)
          : cfg.pierceDash
            ? isTargetInCircleAoE(p.x, p.z, 1.55, enemy.x, enemy.z, enemy.radius) ||
              isTargetInAttackSector(
                p.x,
                p.z,
                p.attackAngle,
                effectiveRange,
                cfg.arcAngleDeg,
                enemy.x,
                enemy.z,
                enemy.radius,
              )
            : isTargetInAttackSector(
                p.x,
                p.z,
                p.attackAngle,
                effectiveRange,
                cfg.arcAngleDeg,
                enemy.x,
                enemy.z,
                enemy.radius,
              );

      if (hit) {
        p.attackHitIds.add(enemy.id);
        landedHitThisFrame = true;

        let dmg = cfg.damage * stats.damageMultiplier;
        if (p.isShiftAttack) {
          dmg *= stats.shiftBonusMultiplier;
        }
        if (p.postDashBuffTimer > 0 && stats.postDashBonusDamage > 0) {
          dmg *= 1 + stats.postDashBonusDamage;
          p.postDashBuffTimer = 0;
        }

        const speedBuffCrit = p.speedBuffTimer > 0 ? 0.25 : 0;
        const totalCritChance = Math.min(
          0.95,
          stats.critChance + (cfg.bonusCritChance ?? 0) + speedBuffCrit,
        );
        const isCrit = this.rng() < totalCritChance;
        if (isCrit) {
          dmg *= stats.critMultiplier;
        }
        const finalDamage = Math.max(1, Math.round(dmg));

        if (p.shiftChainCount > 0) {
          p.shiftChainTimer = SHIFT_CHAIN_WINDOW;
        }

        if (stats.lifeStealOnHit > 0 && p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + stats.lifeStealOnHit);
        }

        const kbOriginX = cfg.shape === 'circle' ? aoeCenterX : p.x;
        const kbOriginZ = cfg.shape === 'circle' ? aoeCenterZ : p.z;
        this.damageEnemy(
          enemy,
          finalDamage,
          kbOriginX,
          kbOriginZ,
          cfg.knockback,
          cfg.cameraShake,
          cfg.step,
          cfg.step === 3,
          p.isShiftAttack,
          isCrit,
          false,
          p.weaponId,
          false,
          'physical',
        );

        // Twin Daggers 3rd hit queues a crisp delayed X-Burst crit strike!
        if (cfg.pierceDash && cfg.secondaryBurstDamage && enemy.hp > 0) {
          const burstCrit = this.rng() < totalCritChance;
          const burstDmg = Math.max(
            1,
            Math.round(
              cfg.secondaryBurstDamage *
                stats.damageMultiplier *
                (burstCrit ? stats.critMultiplier : 1),
            ),
          );
          this.delayedXBursts.push({
            enemyId: enemy.id,
            timer: DAGGER_X_BURST_DELAY,
            damage: burstDmg,
            isCrit: burstCrit,
            dirX: Math.sin(p.attackAngle),
            dirZ: Math.cos(p.attackAngle),
          });
          if (this.run.tutorial && this.run.tutorial.stage === 2) {
            this.run.tutorial.daggerXHit = true;
          }
        }
      }
    }

    // 1b. Longsword Gimmick — Projectile Deflection (투사체 반사)
    if (p.weaponId === 'sword') {
      for (let i = 0; i < this.projectiles.length; i++) {
        const proj = this.projectiles[i];
        if (!proj.active || proj.deflected) continue;
        const inDeflectArc =
          isTargetInCircleAoE(p.x, p.z, 1.45, proj.x, proj.z, proj.radius) ||
          isTargetInAttackSector(
            p.x,
            p.z,
            p.attackAngle,
            effectiveRange + 0.85,
            Math.max(150, cfg.arcAngleDeg + 20),
            proj.x,
            proj.z,
            proj.radius + 0.25,
          );
        if (inDeflectArc) {
          proj.deflected = true;
          proj.colorHex = 0x38bdf8;
          proj.life = 0;
          proj.maxLife = 2.4;
          proj.damage = Math.round(
            SWORD_DEFLECT_DAMAGE * (1 + (this.run.floorIndex - 1) * 0.22),
          );

          // Smart deflect targeting: lock onto nearest enemy near player's aim cone, else fly along aimAngle
          let reflectAngle = p.attackAngle;
          let bestScore = Infinity;
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.aiState === 'dead') continue;
            const ang = Math.atan2(e.x - proj.x, e.z - proj.z);
            const diff = Math.abs(normalizeAngle(ang - p.attackAngle));
            const dist = Math.hypot(e.x - proj.x, e.z - proj.z);
            if (diff < 0.85 && dist < bestScore) {
              bestScore = dist;
              reflectAngle = ang;
            }
          }

          const origSpeed = Math.max(9.0, Math.hypot(proj.vx, proj.vz));
          const newSpeed = origSpeed * SWORD_DEFLECT_SPEED_MULT;
          proj.vx = Math.sin(reflectAngle) * newSpeed;
          proj.vz = Math.cos(reflectAngle) * newSpeed;
          proj.radius = Math.max(proj.radius, 0.44);

          landedHitThisFrame = true;
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
          this.events.push({
            type: 'projectile_deflected',
            x: proj.x,
            z: proj.z,
            angle: reflectAngle,
          });
        }
      }
    }

    // 2. Check Interactive Stage Props
    const isHeavyHammer =
      p.weaponId === 'hammer' &&
      (cfg.step === 3 || p.isShiftAttack || p.isDashAttack || cfg.slashStyle === 'hammer_slam');
    const isDaggerFinisher = p.weaponId === 'daggers' && Boolean(cfg.pierceDash);

    for (let i = 0; i < this.run.stageProps.length; i++) {
      const prop = this.run.stageProps[i];
      if (!prop.active || p.attackHitIds.has(prop.id)) continue;
      if (prop.kind === 'cracked_floor' && prop.pitOpen) continue;
      if ((prop.kind === 'hanging_structure' || prop.kind === 'destructible_pillar') && prop.triggered) {
        continue;
      }

      const hit =
        cfg.shape === 'circle'
          ? isTargetInCircleAoE(aoeCenterX, aoeCenterZ, aoeRadius, prop.x, prop.z, prop.radius)
          : isTargetInAttackSector(
              p.x,
              p.z,
              p.attackAngle,
              effectiveRange,
              cfg.arcAngleDeg,
              prop.x,
              prop.z,
              prop.radius,
            );

      if (hit) {
        p.attackHitIds.add(prop.id);
        landedHitThisFrame = true;
        this.damageStageProp(prop, cfg.damage, p.weaponId, isHeavyHammer, isDaggerFinisher);
      }
    }

    if (landedHitThisFrame) {
      this.hitstopTimer = Math.max(this.hitstopTimer, cfg.hitstopDuration);
    }
  }

  private damageStageProp(
    prop: StagePropState,
    rawDamage: number,
    weaponId: WeaponId,
    isHeavyHammer = false,
    isDaggerFinisher = false,
  ): void {
    if (!prop.active) return;

    if (prop.kind === 'rune_switch') {
      if (prop.cooldownTimer <= 0) {
        this.triggerRuneSwitch(prop);
      }
      return;
    }

    // Longsword Gimmick: Hanging Structure (sever rope -> drop heavy stone block!)
    if (prop.kind === 'hanging_structure') {
      if (prop.triggered) return;
      const cutDmg = weaponId === 'sword' ? prop.hp : 1;
      prop.hp = Math.max(0, prop.hp - cutDmg);
      prop.hitFlashTimer = 0.16;
      if (prop.hp <= 0) {
        prop.triggered = true;
        prop.fallProgress = 0.01;
        prop.fallImpactDone = false;
        this.events.push({
          type: 'hanging_rope_cut',
          propId: prop.id,
          x: prop.x,
          z: prop.z,
        });
      } else {
        this.events.push({
          type: 'prop_hit',
          propId: prop.id,
          kind: prop.kind,
          x: prop.x,
          z: prop.z,
          damage: cutDmg,
          weaponId,
        });
      }
      return;
    }

    // Twin Daggers Gimmick: Timed Pressure Plate (rapid multi-hit before timer expires)
    if (prop.kind === 'timed_plate') {
      if (prop.cooldownTimer > 0) return;
      const target = prop.chargeTarget ?? TIMED_PLATE_HITS_REQUIRED;
      if ((prop.windowTimer ?? 0) <= 0) {
        prop.windowTimer = TIMED_PLATE_WINDOW;
        prop.maxWindowTimer = TIMED_PLATE_WINDOW;
        prop.chargeCount = 0;
      }
      const add = isDaggerFinisher ? 2 : 1;
      prop.chargeCount = Math.min(target, (prop.chargeCount ?? 0) + add);
      prop.hitFlashTimer = 0.14;

      this.events.push({
        type: 'timed_plate_tick',
        propId: prop.id,
        x: prop.x,
        z: prop.z,
        charge: prop.chargeCount,
        target,
      });

      if (prop.chargeCount >= target) {
        this.activateTimedPlate(prop);
      }
      return;
    }

    // Hammer Gimmick: Cracked Floor (heavy smash shatters into open abyssal pitfall)
    if (prop.kind === 'cracked_floor') {
      if (prop.pitOpen) return;
      const finalDmg = isHeavyHammer
        ? prop.hp
        : Math.max(1, Math.round(rawDamage * (weaponId === 'hammer' ? HAMMER_PROP_DAMAGE_MULT : 0.35)));
      prop.hp = Math.max(0, prop.hp - finalDmg);
      prop.hitFlashTimer = 0.16;
      this.events.push({
        type: 'prop_hit',
        propId: prop.id,
        kind: prop.kind,
        x: prop.x,
        z: prop.z,
        damage: finalDmg,
        weaponId,
      });
      if (prop.hp <= 0) {
        prop.pitOpen = true;
        prop.triggered = true;
        prop.pitEnemyCooldowns = {};
        this.events.push({
          type: 'cracked_floor_broken',
          propId: prop.id,
          x: prop.x,
          z: prop.z,
          radius: prop.radius,
        });
      }
      return;
    }

    // Hammer Gimmick: Destructible Pillar (topple away from strike -> crush corridor + dynamic cover)
    if (prop.kind === 'destructible_pillar') {
      if (prop.triggered) return;
      const mult = weaponId === 'hammer' ? HAMMER_PROP_DAMAGE_MULT : 0.45;
      const finalDmg = isHeavyHammer
        ? Math.max(prop.hp, Math.round(rawDamage * mult))
        : Math.max(1, Math.round(rawDamage * mult));
      prop.hp = Math.max(0, prop.hp - finalDmg);
      prop.hitFlashTimer = 0.16;
      this.events.push({
        type: 'prop_hit',
        propId: prop.id,
        kind: prop.kind,
        x: prop.x,
        z: prop.z,
        damage: finalDmg,
        weaponId,
      });
      if (prop.hp <= 0) {
        prop.triggered = true;
        prop.fallProgress = 0.01;
        prop.fallImpactDone = false;
        prop.fallAngle = Math.atan2(prop.x - this.player.x, prop.z - this.player.z);
        this.events.push({
          type: 'pillar_toppled',
          propId: prop.id,
          x: prop.x,
          z: prop.z,
          angle: prop.fallAngle,
        });
      }
      return;
    }

    // Hammer shatters Cracked Rocks & Explosive Crystals with massive breach bonus!
    const mult = weaponId === 'hammer' ? HAMMER_PROP_DAMAGE_MULT : 0.72;
    const finalDmg = Math.max(1, Math.round(rawDamage * mult));
    prop.hp = Math.max(0, prop.hp - finalDmg);
    prop.hitFlashTimer = 0.16;

    this.events.push({
      type: 'prop_hit',
      propId: prop.id,
      kind: prop.kind,
      x: prop.x,
      z: prop.z,
      damage: finalDmg,
      weaponId,
    });

    if (prop.hp <= 0) {
      prop.active = false;
      this.events.push({
        type: 'prop_destroyed',
        propId: prop.id,
        kind: prop.kind,
        x: prop.x,
        z: prop.z,
        rewardHint: prop.rewardHint,
      });

      if (prop.kind === 'cracked_rock') {
        if (prop.rewardHint === 'heal') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 24);
        } else {
          this.run.gold += 28;
        }
        if (this.run.tutorial && this.run.tutorial.stage === 2) {
          this.run.tutorial.hammerRockBroken = true;
        }
      } else if (prop.kind === 'explosive_crystal') {
        this.detonateExplosiveCrystal(prop);
      }
    }
  }

  private activateTimedPlate(prop: StagePropState): void {
    prop.triggered = true;
    prop.cooldownTimer = 7.5;
    prop.windowTimer = 0;
    this.player.speedBuffTimer = TIMED_PLATE_BUFF_DURATION;
    this.run.gold += 25;

    const burstDmg = Math.round(
      TIMED_PLATE_BURST_DAMAGE * (1 + (this.run.floorIndex - 1) * 0.2),
    );
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
      if (isTargetInCircleAoE(prop.x, prop.z, TIMED_PLATE_BURST_RADIUS, e.x, e.z, e.radius)) {
        this.damageEnemy(
          e,
          burstDmg,
          prop.x,
          prop.z,
          6.8,
          0.35,
          3,
          true,
          false,
          true,
          false,
          'daggers',
          false,
          'true',
        );
      }
    }

    this.events.push({
      type: 'timed_plate_activated',
      propId: prop.id,
      x: prop.x,
      z: prop.z,
      radius: TIMED_PLATE_BURST_RADIUS,
    });
  }

  private detonateExplosiveCrystal(prop: StagePropState): void {
    const blastDamage = Math.round(
      EXPLOSIVE_CRYSTAL_DAMAGE * (1 + (this.run.floorIndex - 1) * 0.18),
    );
    this.events.push({
      type: 'crystal_explosion',
      x: prop.x,
      z: prop.z,
      radius: EXPLOSIVE_CRYSTAL_RADIUS,
    });

    // Blast all nearby enemies (True breach damage!)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.aiState === 'dead') continue;
      if (isTargetInCircleAoE(prop.x, prop.z, EXPLOSIVE_CRYSTAL_RADIUS, e.x, e.z, e.radius)) {
        this.damageEnemy(
          e,
          blastDamage,
          prop.x,
          prop.z,
          8.8,
          0.65,
          3,
          true,
          false,
          true,
          false,
          'hammer',
          false,
          'true',
        );
      }
    }

    // Chain-detonate nearby explosive crystals & crack adjacent rocks!
    for (let i = 0; i < this.run.stageProps.length; i++) {
      const other = this.run.stageProps[i];
      if (!other.active || other.id === prop.id) continue;
      if (
        (other.kind === 'explosive_crystal' || other.kind === 'cracked_rock') &&
        Math.hypot(other.x - prop.x, other.z - prop.z) <= EXPLOSIVE_CRYSTAL_RADIUS + other.radius
      ) {
        this.damageStageProp(other, 45, 'hammer');
      }
    }
  }

  private triggerRuneSwitch(prop: StagePropState): void {
    prop.triggered = true;
    prop.cooldownTimer = RUNE_SWITCH_DISABLE_DURATION;
    prop.hitFlashTimer = 0.25;

    // Disable all floor hazards in room!
    for (let i = 0; i < this.run.floorHazards.length; i++) {
      const haz = this.run.floorHazards[i];
      haz.phase = 'disabled';
      haz.disabledTimer = RUNE_SWITCH_DISABLE_DURATION;
      haz.timer = 0;
    }

    // Shock all enemies in the room!
    const shockDmg = Math.round(RUNE_SWITCH_SHOCK_DAMAGE * (1 + (this.run.floorIndex - 1) * 0.15));
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
      this.events.push({ type: 'lightning_strike', x: e.x, z: e.z });
      this.damageEnemy(
        e,
        shockDmg,
        prop.x,
        prop.z,
        3.0,
        0.25,
        2,
        false,
        false,
        false,
        true,
        'sword',
        false,
        'true',
      );
    }

    this.run.gold += 20;
    this.events.push({ type: 'rune_switch_triggered', x: prop.x, z: prop.z });

    if (this.run.tutorial && this.run.tutorial.stage === 2) {
      this.run.tutorial.swordSwitchTriggered = true;
    }
  }

  private updateStagePropsAndHazards(dt: number): void {
    const p = this.player;
    const floorScale = 1 + (this.run.floorIndex - 1) * 0.22;

    for (let i = 0; i < this.run.stageProps.length; i++) {
      const prop = this.run.stageProps[i];
      if (!prop.active) continue;
      if (prop.hitFlashTimer > 0) prop.hitFlashTimer = Math.max(0, prop.hitFlashTimer - dt);

      if (prop.cooldownTimer > 0) {
        prop.cooldownTimer = Math.max(0, prop.cooldownTimer - dt);
        if (prop.cooldownTimer === 0) {
          if (prop.kind === 'rune_switch') {
            prop.triggered = false;
          } else if (prop.kind === 'timed_plate') {
            prop.triggered = false;
            prop.chargeCount = 0;
          } else if (prop.kind === 'hanging_structure' && prop.fallImpactDone) {
            prop.active = false;
            continue;
          }
        }
      }

      // 1) Hanging Structure Drop Physics & Impact
      if (prop.kind === 'hanging_structure' && prop.triggered && !prop.fallImpactDone) {
        prop.fallProgress = Math.min(1, (prop.fallProgress ?? 0) + dt / 0.22);
        if (prop.fallProgress >= 1) {
          prop.fallImpactDone = true;
          prop.cooldownTimer = 0.75; // Brief crushed rubble display before clearing
          const dropDmg = Math.round(HANGING_STRUCTURE_DAMAGE * floorScale);
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
            if (isTargetInCircleAoE(prop.x, prop.z, HANGING_STRUCTURE_RADIUS, e.x, e.z, e.radius)) {
              this.damageEnemy(
                e,
                dropDmg,
                prop.x,
                prop.z,
                7.5,
                0.6,
                3,
                true,
                false,
                true,
                false,
                'sword',
                false,
                'true',
              );
            }
          }
          this.events.push({
            type: 'hanging_structure_crash',
            propId: prop.id,
            x: prop.x,
            z: prop.z,
            radius: HANGING_STRUCTURE_RADIUS,
          });
        }
      }

      // 2) Destructible Pillar Topple Physics -> Corridor Crush + Dynamic Fallen Rubble Cover
      if (prop.kind === 'destructible_pillar' && prop.triggered) {
        if ((prop.fallProgress ?? 0) < 1) {
          prop.fallProgress = Math.min(1, (prop.fallProgress ?? 0) + dt / 0.26);
        }
        if ((prop.fallProgress ?? 0) >= 0.75 && !prop.fallImpactDone) {
          prop.fallImpactDone = true;
          const angle = prop.fallAngle ?? 0;
          const fx = Math.sin(angle);
          const fz = Math.cos(angle);
          const crushDmg = Math.round(PILLAR_TOPPLE_DAMAGE * floorScale);

          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
            const relX = e.x - prop.x;
            const relZ = e.z - prop.z;
            const along = relX * fx + relZ * fz;
            const perp = Math.abs(relX * fz - relZ * fx);
            if (
              along >= -0.4 &&
              along <= PILLAR_TOPPLE_LENGTH + e.radius &&
              perp <= PILLAR_TOPPLE_WIDTH * 0.5 + e.radius
            ) {
              this.damageEnemy(
                e,
                crushDmg,
                prop.x,
                prop.z,
                8.2,
                0.55,
                3,
                true,
                false,
                true,
                false,
                'hammer',
                false,
                'true',
              );
            }
          }

          // Spawn 2 fallen stone rubble obstacles along the toppled pillar axis to block enemy pathing & projectiles!
          const rubble1X = prop.x + fx * 1.45;
          const rubble1Z = prop.z + fz * 1.45;
          const rubble2X = prop.x + fx * 2.85;
          const rubble2Z = prop.z + fz * 2.85;
          if (Math.abs(rubble1X) < 10.6 && Math.abs(rubble1Z) < 7.6) {
            this.run.coverObstacles.push({ x: rubble1X, z: rubble1Z, radius: 0.78, height: 0.95 });
          }
          if (Math.abs(rubble2X) < 10.6 && Math.abs(rubble2Z) < 7.6) {
            this.run.coverObstacles.push({ x: rubble2X, z: rubble2Z, radius: 0.72, height: 0.85 });
          }
        }
      }

      // 3) Timed Pressure Plate (Twin Daggers): step-on start + countdown expiry
      if (prop.kind === 'timed_plate' && prop.cooldownTimer <= 0 && !prop.triggered) {
        const distPlayer = Math.hypot(p.x - prop.x, p.z - prop.z);
        if ((prop.windowTimer ?? 0) <= 0) {
          if (distPlayer <= prop.radius + PLAYER_RADIUS * 0.6) {
            prop.windowTimer = TIMED_PLATE_WINDOW;
            prop.maxWindowTimer = TIMED_PLATE_WINDOW;
            prop.chargeCount = 1;
            prop.hitFlashTimer = 0.14;
            this.events.push({
              type: 'timed_plate_tick',
              propId: prop.id,
              x: prop.x,
              z: prop.z,
              charge: 1,
              target: prop.chargeTarget ?? TIMED_PLATE_HITS_REQUIRED,
            });
          }
        } else {
          prop.windowTimer = Math.max(0, (prop.windowTimer ?? 0) - dt);
          if (prop.windowTimer === 0) {
            prop.chargeCount = 0;
            prop.cooldownTimer = 4.0;
            this.events.push({
              type: 'timed_plate_expired',
              propId: prop.id,
              x: prop.x,
              z: prop.z,
            });
          }
        }
      }

      // 4) Cracked Floor Open Pitfall Hazard (Hammer)
      if (prop.kind === 'cracked_floor' && prop.pitOpen) {
        const cds = (prop.pitEnemyCooldowns ??= {});
        for (const eid of Object.keys(cds)) {
          cds[eid] = Math.max(0, cds[eid] - dt);
        }

        const pitDmg = Math.round(CRACKED_FLOOR_PIT_DAMAGE * floorScale);
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
          if ((cds[e.id] ?? 0) > 0) continue;
          const dist = Math.hypot(e.x - prop.x, e.z - prop.z);
          if (dist <= CRACKED_FLOOR_RADIUS * 0.92) {
            cds[e.id] = 1.15;
            this.damageEnemy(
              e,
              pitDmg,
              prop.x,
              prop.z,
              9.0,
              0.42,
              3,
              true,
              false,
              true,
              false,
              'hammer',
              false,
              'true',
            );
            this.events.push({
              type: 'pitfall_drop',
              enemyId: e.id,
              x: e.x,
              z: e.z,
              damage: pitDmg,
            });
          }
        }

        // Player walking over open pit rim without dash/pierce is bounced safely back onto edge
        const isDashingOrPiercing =
          p.state === PlayerState.Dodge ||
          p.invulnerableTimer > 0 ||
          (p.state === PlayerState.Attack && Boolean(this.getActiveAttackConfig().pierceDash));
        if (!isDashingOrPiercing) {
          const dx = p.x - prop.x;
          const dz = p.z - prop.z;
          const d = Math.hypot(dx, dz);
          const safeRim = CRACKED_FLOOR_RADIUS * 0.72 + PLAYER_RADIUS * 0.5;
          if (d < safeRim) {
            const nx = d > 1e-4 ? dx / d : 0;
            const nz = d > 1e-4 ? dz / d : 1;
            p.x = prop.x + nx * safeRim;
            p.z = prop.z + nz * safeRim;
          }
        }
      }
    }

    for (let i = 0; i < this.run.floorHazards.length; i++) {
      const h = this.run.floorHazards[i];
      if (h.playerHitCooldown > 0) h.playerHitCooldown = Math.max(0, h.playerHitCooldown - dt);
      for (const eid of Object.keys(h.enemyHitCooldowns)) {
        h.enemyHitCooldowns[eid] = Math.max(0, h.enemyHitCooldowns[eid] - dt);
      }

      if (h.phase === 'disabled') {
        h.disabledTimer -= dt;
        if (h.disabledTimer <= 0) {
          h.disabledTimer = 0;
          h.phase = 'idle';
          h.timer = 0;
        }
        continue;
      }

      h.timer += dt;
      if (h.phase === 'idle' && h.timer >= h.idleDuration) {
        h.phase = 'warning';
        h.timer = 0;
      } else if (h.phase === 'warning' && h.timer >= h.warningDuration) {
        h.phase = 'active';
        h.timer = 0;
        this.events.push({ type: 'hazard_trigger', x: h.x, z: h.z, radius: h.radius });
      } else if (h.phase === 'active') {
        if (
          h.playerHitCooldown <= 0 &&
          p.invulnerableTimer <= 0 &&
          Math.hypot(p.x - h.x, p.z - h.z) <= h.radius + PLAYER_RADIUS * 0.45
        ) {
          if (this.applyDamageToPlayer(12 + (this.run.floorIndex - 1) * 3)) {
            h.playerHitCooldown = 0.65;
          }
        }
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.aiState === 'dead' || e.archetype === 'training_dummy') continue;
          if ((h.enemyHitCooldowns[e.id] ?? 0) > 0) continue;
          if (Math.hypot(e.x - h.x, e.z - h.z) <= h.radius + e.radius * 0.5) {
            h.enemyHitCooldowns[e.id] = 0.75;
            this.damageEnemy(
              e,
              18,
              h.x,
              h.z,
              2.0,
              0.12,
              1,
              false,
              false,
              false,
              false,
              'daggers',
              false,
              'true',
            );
          }
        }

        if (h.timer >= h.activeDuration) {
          h.phase = 'idle';
          h.timer = 0;
        }
      }
    }
  }

  private updatePlayerProjectiles(dt: number): void {
    const obstacles = this.run.coverObstacles;
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const wave = this.playerProjectiles[i];
      if (!wave.active) {
        this.playerProjectiles.splice(i, 1);
        continue;
      }

      wave.life += dt;
      wave.x += wave.vx * dt;
      wave.z += wave.vz * dt;

      if (wave.life >= wave.maxLife) {
        wave.active = false;
        this.playerProjectiles.splice(i, 1);
        continue;
      }

      // Check arena walls
      const clamped = resolveArenaCollision(wave.x, wave.z, 0.25, obstacles);
      if (Math.hypot(clamped.x - wave.x, clamped.z - wave.z) > 0.04) {
        wave.active = false;
        this.playerProjectiles.splice(i, 1);
        continue;
      }

      // Hit enemies (piercing!)
      for (let j = 0; j < this.enemies.length; j++) {
        const e = this.enemies[j];
        if (e.aiState === 'dead' || wave.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - wave.x, e.z - wave.z) <= wave.radius + e.radius) {
          wave.hitIds.add(e.id);
          this.damageEnemy(
            e,
            wave.damage,
            wave.x - wave.vx * 0.05,
            wave.z - wave.vz * 0.05,
            3.2,
            0.22,
            3,
            true,
            false,
            false,
            false,
            'sword',
            true,
          );
        }
      }

      // Hit distant Stage Props (Rune Switches, Hanging Structure ropes & Explosive Crystals!)
      for (let j = 0; j < this.run.stageProps.length; j++) {
        const prop = this.run.stageProps[j];
        if (!prop.active || wave.hitIds.has(prop.id)) continue;
        if (prop.kind === 'cracked_floor') continue;
        if (Math.hypot(prop.x - wave.x, prop.z - wave.z) <= wave.radius + prop.radius) {
          wave.hitIds.add(prop.id);
          this.damageStageProp(prop, wave.damage, 'sword');
          if (prop.kind === 'cracked_rock' || prop.kind === 'destructible_pillar') {
            wave.active = false;
            break;
          }
        }
      }
    }
  }

  private damageEnemy(
    enemy: EnemySimState,
    damage: number,
    originX: number,
    originZ: number,
    knockback: number,
    cameraShake: number,
    step: 1 | 2 | 3,
    isFinisher: boolean,
    isShiftStrike: boolean,
    isCrit: boolean,
    isLightning: boolean,
    weaponId: WeaponId,
    isWave = false,
    damageType: 'physical' | 'magic' | 'true' = 'physical',
  ): void {
    const p = this.player;
    const armorBreakBonus = weaponId === 'hammer' ? HAMMER_ARMOR_BREAK_MULT : 1.0;

    // Greathammer physical impacts shred 25% of enemy DEF & MRES for 4.2s!
    if (
      weaponId === 'hammer' &&
      damageType === 'physical' &&
      enemy.archetype !== 'training_dummy' &&
      (enemy.defense > 0 || enemy.magicResist > 0)
    ) {
      const wasShredded = enemy.shredTimer > 0;
      enemy.shredTimer = HAMMER_SHRED_DURATION;
      if (!wasShredded) {
        this.events.push({
          type: 'armor_shred',
          enemyId: enemy.id,
          x: enemy.x,
          z: enemy.z,
        });
      }
    }

    // Apply Physical DEF / Magic Resist mitigation (True damage from stage gimmicks bypasses!)
    const shredFactor = enemy.shredTimer > 0 ? 1 - HAMMER_SHRED_RATIO : 1;
    let mitigatedDamage = damage;
    if (damageType === 'physical') {
      const effDef = enemy.defense * shredFactor * (weaponId === 'hammer' ? 0.7 : 1.0);
      mitigatedDamage = Math.max(1, Math.round(damage * (100 / (100 + Math.max(0, effDef)))));
    } else if (damageType === 'magic') {
      const effMres = enemy.magicResist * shredFactor;
      mitigatedDamage = Math.max(1, Math.round(damage * (100 / (100 + Math.max(0, effMres)))));
    } else {
      mitigatedDamage = Math.max(1, Math.round(damage));
    }

    let remaining = mitigatedDamage;
    if (enemy.armor > 0) {
      const armorDmg = Math.round(remaining * armorBreakBonus);
      enemy.armor = Math.max(0, enemy.armor - armorDmg);
      remaining = Math.max(1, Math.round(remaining * (damageType === 'true' ? 0.75 : 0.45)));
    }

    const prevEnemyHp = enemy.hp;
    if (enemy.archetype === 'training_dummy') {
      enemy.hp = Math.max(40, enemy.hp - remaining);
      if (enemy.hp <= 50) {
        enemy.hp = enemy.maxHp;
        enemy.trailHp = enemy.maxHp;
        enemy.trailHoldTimer = 0;
      } else if (enemy.hp < prevEnemyHp) {
        enemy.trailHp = Math.max(enemy.trailHp, prevEnemyHp);
        enemy.trailHoldTimer = HP_TRAIL_HOLD_DURATION;
      }
    } else {
      enemy.hp = Math.max(0, enemy.hp - remaining);
      if (enemy.hp < prevEnemyHp) {
        enemy.trailHp = Math.max(enemy.trailHp, prevEnemyHp);
        enemy.trailHoldTimer = HP_TRAIL_HOLD_DURATION;
      }
    }
    enemy.hitFlashTimer = ENEMY_HIT_FLASH_DURATION;

    let dx = enemy.x - (originX || p.x);
    let dz = enemy.z - (originZ || p.z);
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) {
      dx /= len;
      dz /= len;
    } else {
      dx = Math.sin(p.attackAngle);
      dz = Math.cos(p.attackAngle);
    }

    const kbResist =
      enemy.archetype === 'training_dummy'
        ? 0.08
        : enemy.isBoss
          ? 0.14
          : enemy.armor > 0
            ? 0.25
            : 1.0;
    enemy.vx += dx * knockback * kbResist;
    enemy.vz += dz * knockback * kbResist;

    if (
      enemy.archetype !== 'training_dummy' &&
      !enemy.isBoss &&
      enemy.armor <= 0 &&
      enemy.aiState !== 'attack' &&
      enemy.aiState !== 'dead'
    ) {
      enemy.aiState = 'stagger';
      enemy.stateTimer = 0.16;
      enemy.telegraphShape = 'none';
      enemy.hasAttackToken = false;
    }

    const wobble = isFinisher ? 11.0 : 6.8;
    enemy.wobbleVelX += dz * wobble * Math.max(0.35, kbResist);
    enemy.wobbleVelZ -= dx * wobble * Math.max(0.35, kbResist);

    const hitX = enemy.x - dx * (enemy.radius * 0.5);
    const hitZ = enemy.z - dz * (enemy.radius * 0.5);

    this.events.push({
      type: 'hit',
      weaponId,
      enemyId: enemy.id,
      damage: remaining,
      step,
      isFinisher,
      isShiftStrike,
      isCrit,
      isLightning,
      isWave,
      hitX,
      hitZ,
      dirX: dx,
      dirZ: dz,
      cameraShake: isCrit ? Math.min(1, cameraShake * 1.25) : cameraShake,
    });

    // Any Floor Boss Phase 2 trigger at <= 50% HP
    if (
      enemy.isBoss &&
      enemy.phase === 1 &&
      enemy.hp > 0 &&
      enemy.hp <= enemy.maxHp * 0.5
    ) {
      enemy.phase = 2;
      enemy.telegraphShape = 'none';
      enemy.aiState = 'recover';
      enemy.stateTimer = 0.65;
      enemy.attackCooldown = 0.5;
      this.events.push({ type: 'boss_phase2', x: enemy.x, z: enemy.z });

      if (!this.bossSummonedPhase2) {
        this.bossSummonedPhase2 = true;
        const guardType = enemy.archetype === 'boss_verdant' ? 'caster' : 'skirmisher';
        this.enemies.push(
          createEnemyInstance(guardType, -5.2, -3.5, this.run.floorIndex, this.run.roomIndex),
          createEnemyInstance(guardType, 5.2, -3.5, this.run.floorIndex, this.run.roomIndex),
        );
      }
    }

    if (enemy.hp <= 0 && enemy.archetype !== 'training_dummy') {
      enemy.aiState = 'dead';
      enemy.telegraphShape = 'none';
      enemy.hasAttackToken = false;
      enemy.koTimer = 0;
      this.run.defeatedCount += 1;

      const spec = ENEMY_ARCHETYPES[enemy.archetype];
      const floorRewardMult = 1 + (this.run.floorIndex - 1) * 0.22;
      this.run.gold += Math.round(spec.goldDrop * floorRewardMult);
      this.run.shardsEarned += Math.round(spec.shardDrop * floorRewardMult);

      this.events.push({
        type: 'enemy_ko',
        enemyId: enemy.id,
        archetype: enemy.archetype,
        x: enemy.x,
        z: enemy.z,
        isBoss: enemy.isBoss,
      });
    }
  }

  private startDash(moveDirX: number, moveDirZ: number, hasMoveInput: boolean): void {
    const p = this.player;
    const stats = this.getComputedStats();
    const wasCancel = p.state === PlayerState.Attack;

    this.transitionTo(PlayerState.Dodge);
    this.dashBufferTimer = 0;
    p.isShiftAttack = false;
    p.isDashAttack = false;
    p.dashAttackWindowTimer = 0;
    p.postDashBuffTimer = 1.2;

    p.dashCharges = Math.max(0, p.dashCharges - 1);
    p.dashTimer = DASH_DURATION;
    p.invulnerableTimer = Math.max(p.invulnerableTimer, DASH_INVULN_DURATION);
    p.dashAfterimageTimer = 0;

    if (hasMoveInput) {
      p.dashDirX = moveDirX;
      p.dashDirZ = moveDirZ;
    } else {
      p.dashDirX = Math.sin(p.aimAngle);
      p.dashDirZ = Math.cos(p.aimAngle);
    }

    p.facingAngle = normalizeAngle(Math.atan2(p.dashDirX, p.dashDirZ));
    p.vx = p.dashDirX * DASH_SPEED;
    p.vz = p.dashDirZ * DASH_SPEED;

    if (this.run.tutorial && this.run.tutorial.stage === 1) {
      this.run.tutorial.dashed = true;
    }

    this.events.push({
      type: 'dash_start',
      weaponId: p.weaponId,
      x: p.x,
      z: p.z,
      dirX: p.dashDirX,
      dirZ: p.dashDirZ,
      wasCancel,
    });

    this.events.push({
      type: 'dash_afterimage',
      weaponId: p.weaponId,
      x: p.x,
      z: p.z,
      facingAngle: p.facingAngle,
    });

    if (stats.hasDashNova) {
      const novaRadius = 2.6;
      this.events.push({ type: 'dash_nova', x: p.x, z: p.z, radius: novaRadius });
      for (const e of this.enemies) {
        if (e.aiState === 'dead') continue;
        if (isTargetInCircleAoE(p.x, p.z, novaRadius, e.x, e.z, e.radius)) {
          this.damageEnemy(
            e,
            stats.dashNovaDamage,
            p.x,
            p.z,
            3.8,
            0.18,
            1,
            false,
            false,
            false,
            false,
            p.weaponId,
            false,
            'magic',
          );
        }
      }
    }
  }

  private stepDash(dt: number, moveDirX: number, moveDirZ: number, hasMoveInput: boolean): void {
    const p = this.player;
    p.dashTimer -= dt;
    p.vx = p.dashDirX * DASH_SPEED;
    p.vz = p.dashDirZ * DASH_SPEED;
    p.moveSpeedRatio = 1;

    p.dashAfterimageTimer += dt;
    if (p.dashAfterimageTimer >= DASH_AFTERIMAGE_INTERVAL && p.dashTimer > 0.02) {
      p.dashAfterimageTimer -= DASH_AFTERIMAGE_INTERVAL;
      this.events.push({
        type: 'dash_afterimage',
        weaponId: p.weaponId,
        x: p.x,
        z: p.z,
        facingAngle: p.facingAngle,
      });
    }

    // Allow snappy mid-dash cancel into weapon-specific Dash-Attack!
    const dashElapsed = DASH_DURATION - p.dashTimer;
    if (
      this.attackBufferTimer > 0 &&
      dashElapsed >= DASH_CANCEL_MIN_ELAPSED &&
      this.canTransition(PlayerState.Attack)
    ) {
      this.startDashAttack();
      this.stepAttack(dt, moveDirX, moveDirZ, hasMoveInput);
      return;
    }

    if (p.dashTimer <= 0) {
      p.dashTimer = 0;
      p.vx = hasMoveInput ? moveDirX * PLAYER_MAX_SPEED : 0;
      p.vz = hasMoveInput ? moveDirZ * PLAYER_MAX_SPEED : 0;

      if (this.attackBufferTimer > 0 && this.canTransition(PlayerState.Attack)) {
        this.startDashAttack();
      } else {
        p.dashAttackWindowTimer = DASH_ATTACK_WINDOW;
        this.transitionTo(hasMoveInput ? PlayerState.Move : PlayerState.Idle);
      }
    }
  }

  private integratePlayerPosition(dt: number): void {
    const p = this.player;
    let nx = p.x + p.vx * dt;
    let nz = p.z + p.vz * dt;

    // Allow passing cleanly through enemies during Dash OR Twin Daggers 3rd-hit Pierce Dash!
    const isPiercing =
      p.state === PlayerState.Dodge ||
      (p.state === PlayerState.Attack &&
        p.attackPhase === 'active' &&
        Boolean(this.getActiveAttackConfig().pierceDash));

    if (!isPiercing) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.aiState === 'dead' || e.aiState === 'spawning') continue;
        const pushed = resolveCircleStaticPush(nx, nz, PLAYER_RADIUS, e.x, e.z, e.radius);
        nx = pushed.x;
        nz = pushed.z;
      }
    }

    const clamped = resolveArenaCollision(nx, nz, PLAYER_RADIUS, this.getSolidObstacles());
    p.x = clamped.x;
    p.z = clamped.z;
  }

  private countActiveAttackTokens(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].hasAttackToken && this.enemies[i].aiState !== 'dead') {
        count++;
      }
    }
    return count;
  }

  private spawnEnemyProjectile(
    x: number,
    z: number,
    angle: number,
    speed: number,
    damage: number,
    colorHex: number,
    radius = 0.32,
  ): void {
    this.projectiles.push({
      id: `proj-${projSeq++}`,
      x,
      z,
      vx: Math.sin(angle) * speed,
      vz: Math.cos(angle) * speed,
      radius,
      damage,
      life: 0,
      maxLife: 2.6,
      colorHex,
      active: true,
    });
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const springK = 140;
    const springDamp = 10;
    const obstacles = this.getSolidObstacles();

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const spec = ENEMY_ARCHETYPES[e.archetype];

      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.shredTimer > 0) e.shredTimer = Math.max(0, e.shredTimer - dt);
      const eTrail = stepHpTrail(e.hp, e.trailHp, e.trailHoldTimer, e.maxHp, dt);
      e.trailHp = eTrail.trailHp;
      e.trailHoldTimer = eTrail.trailHoldTimer;

      const accX = -springK * e.wobbleAngleX - springDamp * e.wobbleVelX;
      const accZ = -springK * e.wobbleAngleZ - springDamp * e.wobbleVelZ;
      e.wobbleVelX += accX * dt;
      e.wobbleVelZ += accZ * dt;
      e.wobbleAngleX += e.wobbleVelX * dt;
      e.wobbleAngleZ += e.wobbleVelZ * dt;

      if (e.archetype === 'training_dummy') {
        const damp = Math.exp(-ENEMY_KNOCKBACK_DAMP * dt);
        e.vx *= damp;
        e.vz *= damp;
        continue;
      }

      if (e.aiState === 'dead') {
        e.koTimer = Math.min(ENEMY_KO_ANIM_DURATION, e.koTimer + dt);
        const damp = Math.exp(-ENEMY_KNOCKBACK_DAMP * dt);
        e.vx *= damp;
        e.vz *= damp;
        const clamped = resolveArenaCollision(e.x + e.vx * dt, e.z + e.vz * dt, e.radius, obstacles);
        e.x = clamped.x;
        e.z = clamped.z;
        continue;
      }

      if (e.aiState === 'spawning') {
        e.stateTimer -= dt;
        e.facingAngle = Math.atan2(p.x - e.x, p.z - e.z);
        if (e.stateTimer <= 0) {
          e.aiState = 'move';
        }
        continue;
      }

      if (e.attackCooldown > 0) {
        e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      }

      const toPx = p.x - e.x;
      const toPz = p.z - e.z;
      const distToPlayer = Math.hypot(toPx, toPz) || 0.001;
      const angleToPlayer = normalizeAngle(Math.atan2(toPx, toPz));

      if (e.aiState === 'stagger') {
        e.stateTimer -= dt;
        const damp = Math.exp(-ENEMY_KNOCKBACK_DAMP * dt);
        e.vx *= damp;
        e.vz *= damp;
        if (e.stateTimer <= 0) {
          e.aiState = 'move';
        }
      } else if (e.aiState === 'move') {
        e.facingAngle = dampAngle(e.facingAngle, angleToPlayer, 10, dt);

        let desiredSpeedX = 0;
        let desiredSpeedZ = 0;
        const speedMult = e.isBoss && e.phase === 2 ? 1.24 : 1.0;

        if (e.archetype === 'caster' || e.archetype === 'boss_verdant') {
          const minPref = e.isBoss ? 4.8 : 4.5;
          const maxPref = e.isBoss ? 8.6 : 8.2;
          if (distToPlayer < minPref) {
            desiredSpeedX = -(toPx / distToPlayer) * spec.moveSpeed * speedMult;
            desiredSpeedZ = -(toPz / distToPlayer) * spec.moveSpeed * speedMult;
          } else if (distToPlayer > maxPref) {
            desiredSpeedX = (toPx / distToPlayer) * spec.moveSpeed * speedMult;
            desiredSpeedZ = (toPz / distToPlayer) * spec.moveSpeed * speedMult;
          } else {
            const strafeSign = i % 2 === 0 ? 1 : -1;
            desiredSpeedX = (-toPz / distToPlayer) * spec.moveSpeed * 0.65 * strafeSign;
            desiredSpeedZ = (toPx / distToPlayer) * spec.moveSpeed * 0.65 * strafeSign;
          }
        } else {
          const stopDist = e.archetype === 'skirmisher' ? 1.7 : e.isBoss ? 3.2 : 2.8;
          if (distToPlayer > stopDist) {
            desiredSpeedX = (toPx / distToPlayer) * spec.moveSpeed * speedMult;
            desiredSpeedZ = (toPz / distToPlayer) * spec.moveSpeed * speedMult;
          }
        }

        for (let j = 0; j < this.enemies.length; j++) {
          if (i === j) continue;
          const other = this.enemies[j];
          if (other.aiState === 'dead') continue;
          const sdx = e.x - other.x;
          const sdz = e.z - other.z;
          const sDist = Math.hypot(sdx, sdz);
          const minSep = e.radius + other.radius + 0.55;
          if (sDist > 1e-4 && sDist < minSep) {
            const push = ((minSep - sDist) / minSep) * 4.5;
            desiredSpeedX += (sdx / sDist) * push;
            desiredSpeedZ += (sdz / sDist) * push;
          }
        }

        const blend = 1 - Math.exp(-8 * dt);
        e.vx += (desiredSpeedX - e.vx) * blend;
        e.vz += (desiredSpeedZ - e.vz) * blend;
        e.walkCycle += Math.hypot(e.vx, e.vz) * dt * 2.2;

        const inRange = distToPlayer <= spec.attackRange;
        const canClaimToken = e.isBoss || this.countActiveAttackTokens() < MAX_CONCURRENT_ENEMY_ATTACKERS;

        if (
          this.run.phase === 'fighting' &&
          p.state !== PlayerState.Dead &&
          inRange &&
          e.attackCooldown <= 0 &&
          canClaimToken
        ) {
          this.beginEnemyWindup(e, angleToPlayer);
        }
      } else if (e.aiState === 'windup') {
        const damp = Math.exp(-12 * dt);
        e.vx *= damp;
        e.vz *= damp;
        e.stateTimer -= dt;
        const totalWindup = this.getEnemyWindupDuration(e);
        e.telegraphProgress = Math.max(0, Math.min(1, 1 - e.stateTimer / totalWindup));

        if (e.telegraphProgress < 0.35 && e.telegraphShape !== 'circle') {
          e.telegraphAngle = dampAngle(e.telegraphAngle, angleToPlayer, 7, dt);
          e.facingAngle = e.telegraphAngle;
        }

        if (e.stateTimer <= 0) {
          this.beginEnemyActiveAttack(e);
        }
      } else if (e.aiState === 'attack') {
        e.stateTimer -= dt;
        this.stepEnemyActiveAttack(e, dt);
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = spec.recoverDuration * (e.isBoss && e.phase === 2 ? 0.78 : 1.0);
          e.telegraphShape = 'none';
          e.hasAttackToken = false;
        }
      } else if (e.aiState === 'recover') {
        const damp = Math.exp(-10 * dt);
        e.vx *= damp;
        e.vz *= damp;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'move';
          e.attackCooldown = spec.cooldown * (e.isBoss && e.phase === 2 ? 0.72 : 1.0);
        }
      }

      const nextX = e.x + e.vx * dt;
      const nextZ = e.z + e.vz * dt;
      const clamped = resolveArenaCollision(nextX, nextZ, e.radius, obstacles);
      if (
        (e.archetype === 'charger' || (e.archetype === 'boss_warden' && e.attackPattern === 1)) &&
        e.aiState === 'attack'
      ) {
        if (Math.hypot(clamped.x - nextX, clamped.z - nextZ) > 0.08) {
          e.vx = 0;
          e.vz = 0;
          e.stateTimer = 0;
        }
      }
      e.x = clamped.x;
      e.z = clamped.z;
    }
  }

  private getEnemyWindupDuration(e: EnemySimState): number {
    const base = ENEMY_ARCHETYPES[e.archetype].windupDuration;
    return e.isBoss && e.phase === 2 ? base * 0.82 : base;
  }

  private beginEnemyWindup(e: EnemySimState, angleToPlayer: number): void {
    const p = this.player;
    const windup = this.getEnemyWindupDuration(e);
    e.aiState = 'windup';
    e.stateTimer = windup;
    e.hasAttackToken = true;
    e.hitPlayerThisAttack = false;
    e.telegraphAngle = angleToPlayer;
    e.facingAngle = angleToPlayer;
    e.telegraphProgress = 0;

    if (e.archetype === 'skirmisher') {
      e.telegraphShape = 'sector';
      e.telegraphRange = 2.6;
      e.telegraphArcDeg = 95;
    } else if (e.archetype === 'caster') {
      e.telegraphShape = 'line';
      e.telegraphRange = 9.5;
    } else if (e.archetype === 'charger') {
      e.telegraphShape = 'line';
      e.telegraphRange = 6.8;
    } else if (e.archetype === 'elite_golem') {
      e.attackPattern = (e.attackPattern + 1) % 2;
      if (e.attackPattern === 0) {
        e.telegraphShape = 'circle';
        e.telegraphX = e.x;
        e.telegraphZ = e.z;
        e.telegraphRadius = 3.2;
      } else {
        e.telegraphShape = 'line';
        e.telegraphRange = 9.0;
      }
    } else if (e.archetype === 'boss_warden') {
      e.attackPattern = (e.attackPattern + 1) % 3;
      if (e.attackPattern === 0) {
        e.telegraphShape = 'circle';
        e.telegraphX = e.x;
        e.telegraphZ = e.z;
        e.telegraphRadius = e.phase === 2 ? 3.8 : 3.3;
      } else if (e.attackPattern === 1) {
        e.telegraphShape = 'line';
        e.telegraphRange = 8.6;
      } else {
        e.telegraphShape = 'sector';
        e.telegraphRange = 4.2;
        e.telegraphArcDeg = 140;
      }
    } else if (e.archetype === 'boss_verdant') {
      e.attackPattern = (e.attackPattern + 1) % 3;
      if (e.attackPattern === 0) {
        e.telegraphShape = 'line';
        e.telegraphRange = 10.5;
      } else if (e.attackPattern === 1) {
        e.telegraphShape = 'circle';
        e.telegraphX = p.x;
        e.telegraphZ = p.z;
        e.telegraphRadius = e.phase === 2 ? 3.5 : 2.9;
      } else {
        e.telegraphShape = 'sector';
        e.telegraphRange = 4.3;
        e.telegraphArcDeg = 145;
      }
    } else if (e.archetype === 'boss_solaris') {
      const patternCount = e.phase === 2 ? 4 : 3;
      e.attackPattern = (e.attackPattern + 1) % patternCount;
      if (e.attackPattern === 0) {
        e.telegraphShape = 'sector';
        e.telegraphRange = 4.4;
        e.telegraphArcDeg = 148;
      } else if (e.attackPattern === 1) {
        e.telegraphShape = 'line';
        e.telegraphRange = 10.0;
      } else if (e.attackPattern === 2) {
        e.telegraphShape = 'circle';
        e.telegraphX = p.x;
        e.telegraphZ = p.z;
        e.telegraphRadius = e.phase === 2 ? 3.5 : 3.0;
      } else {
        e.telegraphShape = 'line';
        e.telegraphRange = 9.2;
      }
    }

    this.events.push({
      type: 'enemy_telegraph',
      enemyId: e.id,
      archetype: e.archetype,
      x: e.x,
      z: e.z,
    });
  }

  private beginEnemyActiveAttack(e: EnemySimState): void {
    const spec = ENEMY_ARCHETYPES[e.archetype];
    const scaledDmg = Math.round(spec.attackDamage * e.damageScale);
    e.aiState = 'attack';
    e.stateTimer = spec.attackDuration;
    e.telegraphProgress = 1;

    if (e.archetype === 'skirmisher') {
      e.vx = Math.sin(e.telegraphAngle) * 7.5;
      e.vz = Math.cos(e.telegraphAngle) * 7.5;
      this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
    } else if (e.archetype === 'caster') {
      this.spawnEnemyProjectile(e.x, e.z, e.telegraphAngle, 9.6, scaledDmg, 0xa855f7, 0.34);
      e.telegraphShape = 'none';
      this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
    } else if (e.archetype === 'charger') {
      e.vx = Math.sin(e.telegraphAngle) * 14.2;
      e.vz = Math.cos(e.telegraphAngle) * 14.2;
      this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
    } else if (e.archetype === 'elite_golem') {
      if (e.attackPattern === 0) {
        if (isTargetInCircleAoE(e.telegraphX, e.telegraphZ, e.telegraphRadius, this.player.x, this.player.z, PLAYER_RADIUS)) {
          this.applyDamageToPlayer(scaledDmg);
        }
        this.events.push({
          type: 'enemy_attack',
          enemyId: e.id,
          archetype: e.archetype,
          x: e.telegraphX,
          z: e.telegraphZ,
          isAoE: true,
          aoeRadius: e.telegraphRadius,
        });
      } else {
        for (const offset of [-0.28, 0, 0.28]) {
          this.spawnEnemyProjectile(e.x, e.z, e.telegraphAngle + offset, 9.2, Math.round(14 * e.damageScale), 0x10b981, 0.36);
        }
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      }
      e.telegraphShape = 'none';
    } else if (e.archetype === 'boss_warden') {
      if (e.attackPattern === 0) {
        if (isTargetInCircleAoE(e.telegraphX, e.telegraphZ, e.telegraphRadius, this.player.x, this.player.z, PLAYER_RADIUS)) {
          this.applyDamageToPlayer(scaledDmg + 3);
        }
        if (e.phase === 2) {
          for (let k = 0; k < 6; k++) {
            this.spawnEnemyProjectile(e.x, e.z, (k / 6) * Math.PI * 2, 7.8, Math.round(13 * e.damageScale), 0x38bdf8, 0.34);
          }
        }
        e.telegraphShape = 'none';
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: true, aoeRadius: e.telegraphRadius });
      } else if (e.attackPattern === 1) {
        e.stateTimer = 0.44;
        e.vx = Math.sin(e.telegraphAngle) * 15.0;
        e.vz = Math.cos(e.telegraphAngle) * 15.0;
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      } else {
        e.vx = Math.sin(e.telegraphAngle) * 6.5;
        e.vz = Math.cos(e.telegraphAngle) * 6.5;
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      }
    } else if (e.archetype === 'boss_verdant') {
      if (e.attackPattern === 0) {
        const bolts = e.phase === 2 ? 7 : 5;
        const spread = e.phase === 2 ? 1.7 : 1.25;
        for (let k = 0; k < bolts; k++) {
          const frac = k / (bolts - 1) - 0.5;
          this.spawnEnemyProjectile(e.x, e.z, e.telegraphAngle + frac * spread, 10.2, Math.round(15 * e.damageScale), 0x34d399, 0.36);
        }
        e.telegraphShape = 'none';
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      } else if (e.attackPattern === 1) {
        if (isTargetInCircleAoE(e.telegraphX, e.telegraphZ, e.telegraphRadius, this.player.x, this.player.z, PLAYER_RADIUS)) {
          this.applyDamageToPlayer(scaledDmg + 2);
        }
        if (e.phase === 2) {
          for (let k = 0; k < 8; k++) {
            this.spawnEnemyProjectile(e.telegraphX, e.telegraphZ, (k / 8) * Math.PI * 2, 7.6, Math.round(12 * e.damageScale), 0x10b981, 0.32);
          }
        }
        e.telegraphShape = 'none';
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.telegraphX, z: e.telegraphZ, isAoE: true, aoeRadius: e.telegraphRadius });
      } else {
        e.vx = Math.sin(e.telegraphAngle) * 9.0;
        e.vz = Math.cos(e.telegraphAngle) * 9.0;
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      }
    } else if (e.archetype === 'boss_solaris') {
      if (e.attackPattern === 0) {
        e.vx = Math.sin(e.telegraphAngle) * 6.5;
        e.vz = Math.cos(e.telegraphAngle) * 6.5;
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      } else if (e.attackPattern === 1) {
        const bolts = e.phase === 2 ? 7 : 5;
        const spread = e.phase === 2 ? 1.55 : 1.15;
        for (let k = 0; k < bolts; k++) {
          const frac = k / (bolts - 1) - 0.5;
          this.spawnEnemyProjectile(e.x, e.z, e.telegraphAngle + frac * spread, 10.4, Math.round(15 * e.damageScale), 0xf97316, 0.36);
        }
        e.telegraphShape = 'none';
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      } else if (e.attackPattern === 2) {
        const clamped = resolveArenaCollision(e.telegraphX, e.telegraphZ, e.radius, this.getSolidObstacles());
        e.x = clamped.x;
        e.z = clamped.z;
        if (isTargetInCircleAoE(e.x, e.z, e.telegraphRadius, this.player.x, this.player.z, PLAYER_RADIUS)) {
          this.applyDamageToPlayer(scaledDmg + 4);
        }
        if (e.phase === 2) {
          for (let k = 0; k < 6; k++) {
            this.spawnEnemyProjectile(e.x, e.z, (k / 6) * Math.PI * 2, 8.2, Math.round(13 * e.damageScale), 0xf59e0b, 0.32);
          }
        }
        e.telegraphShape = 'none';
        this.events.push({
          type: 'enemy_attack',
          enemyId: e.id,
          archetype: e.archetype,
          x: e.x,
          z: e.z,
          isAoE: true,
          aoeRadius: e.telegraphRadius,
        });
      } else {
        e.stateTimer = 0.44;
        e.vx = Math.sin(e.telegraphAngle) * 16.5;
        e.vz = Math.cos(e.telegraphAngle) * 16.5;
        this.events.push({ type: 'enemy_attack', enemyId: e.id, archetype: e.archetype, x: e.x, z: e.z, isAoE: false });
      }
    }
  }

  private stepEnemyActiveAttack(e: EnemySimState, _dt: number): void {
    if (e.hitPlayerThisAttack) return;
    const p = this.player;
    const spec = ENEMY_ARCHETYPES[e.archetype];
    const scaledDmg = Math.round(spec.attackDamage * e.damageScale);

    if (
      e.archetype === 'skirmisher' ||
      (e.archetype === 'boss_solaris' && e.attackPattern === 0) ||
      (e.archetype === 'boss_warden' && e.attackPattern === 2) ||
      (e.archetype === 'boss_verdant' && e.attackPattern === 2)
    ) {
      if (
        isTargetInAttackSector(
          e.x,
          e.z,
          e.telegraphAngle,
          e.telegraphRange,
          e.telegraphArcDeg,
          p.x,
          p.z,
          PLAYER_RADIUS,
        )
      ) {
        if (this.applyDamageToPlayer(scaledDmg)) {
          e.hitPlayerThisAttack = true;
        }
      }
    } else if (
      e.archetype === 'charger' ||
      (e.archetype === 'boss_solaris' && e.attackPattern === 3) ||
      (e.archetype === 'boss_warden' && e.attackPattern === 1)
    ) {
      if (isTargetInCircleAoE(e.x, e.z, e.radius + 0.35, p.x, p.z, PLAYER_RADIUS)) {
        if (this.applyDamageToPlayer(scaledDmg)) {
          e.hitPlayerThisAttack = true;
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const obstacles = this.getSolidObstacles();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
        continue;
      }

      proj.life += dt;
      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;

      if (proj.life >= proj.maxLife) {
        proj.active = false;
        this.projectiles.splice(i, 1);
        continue;
      }

      const clamped = resolveArenaCollision(proj.x, proj.z, proj.radius * 0.6, obstacles);
      if (Math.hypot(clamped.x - proj.x, clamped.z - proj.z) > 0.04) {
        proj.active = false;
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.deflected) {
        // Deflected projectiles strike enemies OR trigger stage devices (rune switches, ropes, crystals)!
        let consumed = false;
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.aiState === 'dead') continue;
          if (Math.hypot(e.x - proj.x, e.z - proj.z) <= e.radius + proj.radius) {
            this.damageEnemy(
              e,
              proj.damage,
              proj.x - proj.vx * 0.05,
              proj.z - proj.vz * 0.05,
              5.6,
              0.4,
              3,
              true,
              false,
              true,
              false,
              'sword',
              false,
              'true',
            );
            consumed = true;
            break;
          }
        }
        if (!consumed) {
          for (let j = 0; j < this.run.stageProps.length; j++) {
            const prop = this.run.stageProps[j];
            if (!prop.active) continue;
            if (
              prop.kind === 'rune_switch' ||
              prop.kind === 'hanging_structure' ||
              prop.kind === 'explosive_crystal' ||
              prop.kind === 'timed_plate'
            ) {
              if (Math.hypot(prop.x - proj.x, prop.z - proj.z) <= prop.radius + proj.radius) {
                this.damageStageProp(prop, proj.damage, 'sword');
                consumed = true;
                break;
              }
            }
          }
        }
        if (consumed) {
          proj.active = false;
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (Math.hypot(p.x - proj.x, p.z - proj.z) <= PLAYER_RADIUS + proj.radius) {
        if (p.invulnerableTimer <= 0) {
          this.applyDamageToPlayer(proj.damage);
          proj.active = false;
          this.projectiles.splice(i, 1);
        }
      }
    }
  }
}
