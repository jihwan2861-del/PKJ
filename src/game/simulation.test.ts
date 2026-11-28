import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARENA_HALF_D,
  ARENA_HALF_W,
  ARENA_WALL_INSET,
  DASH_RECHARGE_TIME,
  HP_TRAIL_HOLD_DURATION,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  SHIFT_LIGHTNING_ICD,
  WEAPON_REGISTRY,
  WEAPON_SHIFT_COOLDOWN,
} from './constants';
import { BOON_CATALOG } from './boons';
import { createStageProp, getFloorBlueprint, getRoomPlan, spawnRoomWave } from './dungeon';
import {
  computeWeaponSwingShake,
  isTargetInAttackSector,
  isTargetInCircleAoE,
  screenInputToWorldDir,
  stepHpTrail,
} from './math';
import {
  createDefaultMetaSave,
  loadMetaSave,
  markTutorialCompleted,
  META_STORAGE_KEY,
  purchaseMetaUpgrade,
  saveMetaSave,
} from './meta';
import { GameSimulation } from './simulation';
import { PlayerState, type StepInput } from './types';

function neutralInput(overrides: Partial<StepInput> = {}): StepInput {
  return {
    moveScreenX: 0,
    moveScreenY: 0,
    aimWorldX: 0,
    aimWorldZ: -5,
    hasAimPoint: true,
    attackPressed: false,
    dashPressed: false,
    shiftDir: 0,
    interactPressed: false,
    ...overrides,
  };
}

function advance(
  sim: GameSimulation,
  seconds: number,
  inputOrFn: StepInput | ((t: number) => StepInput) = neutralInput(),
  dt = 1 / 60,
) {
  const allEvents = [];
  let elapsed = 0;
  while (elapsed < seconds - 1e-6) {
    const stepDt = Math.min(dt, seconds - elapsed);
    const inp = typeof inputOrFn === 'function' ? inputOrFn(elapsed) : inputOrFn;
    allEvents.push(...sim.step(stepDt, inp));
    elapsed += stepDt;
  }
  return allEvents;
}

test('camera-relative WASD basis maps screen-up and screen-right orthogonally at 45 deg azimuth', () => {
  const up = screenInputToWorldDir(0, 1);
  const right = screenInputToWorldDir(1, 0);
  const dot = up.x * right.x + up.z * right.z;
  assert.ok(Math.abs(dot) < 1e-6);
  assert.ok(up.x < 0 && up.z < 0);
  assert.ok(right.x > 0 && right.z < 0);
});

test('player accelerates smoothly to 6 m/s and decelerates back to Idle', () => {
  const sim = new GameSimulation();
  sim.enemies = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  advance(sim, 0.3, neutralInput({ moveScreenX: 1, moveScreenY: 0 }));
  const speed = Math.hypot(sim.player.vx, sim.player.vz);
  assert.ok(Math.abs(speed - PLAYER_MAX_SPEED) < 0.05);
  assert.equal(sim.player.state, PlayerState.Move);

  advance(sim, 0.35, neutralInput());
  assert.equal(sim.player.state, PlayerState.Idle);
  assert.ok(Math.hypot(sim.player.vx, sim.player.vz) < 0.01);
});

test('arena collision clamps player inside 24m x 18m bounds even under huge deltaTime', () => {
  const sim = new GameSimulation();
  sim.enemies = [];
  sim.run.stageProps = [];
  advance(sim, 4.0, neutralInput({ moveScreenX: 1, moveScreenY: 1 }));
  assert.ok(sim.player.x <= ARENA_HALF_W - ARENA_WALL_INSET - PLAYER_RADIUS + 0.01);
  assert.ok(sim.player.z >= -ARENA_HALF_D + ARENA_WALL_INSET + PLAYER_RADIUS - 0.01);
});

test('sector and circle AoE hit detection distinguish inside vs outside targets', () => {
  assert.equal(isTargetInAttackSector(0, 0, Math.PI, 3.0, 120, 0, -2.0, 0.5), true);
  assert.equal(isTargetInAttackSector(0, 0, Math.PI, 3.0, 120, 0, 2.5, 0.5), false);
  assert.equal(isTargetInCircleAoE(0, -1.5, 2.6, 1.8, -1.5, 0.6), true);
  assert.equal(isTargetInCircleAoE(0, -1.5, 2.6, 4.8, -1.5, 0.6), false);
});

test('Q/E enforces 1.35s weapon shift cooldown, emits blocked event, and triggers Shift Strike mid-attack', () => {
  const sim = new GameSimulation();
  sim.enemies = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  assert.equal(sim.player.weaponId, 'sword');
  sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(sim.player.weaponId, 'daggers');

  // Immediate spam during cooldown is blocked and emits shift_cooldown_blocked
  const blockedEvs = sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(sim.player.weaponId, 'daggers');
  assert.ok(blockedEvs.some((e) => e.type === 'shift_cooldown_blocked'));

  // Wait past WEAPON_SHIFT_COOLDOWN -> succeeds
  advance(sim, WEAPON_SHIFT_COOLDOWN + 0.05, neutralInput());
  sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(sim.player.weaponId, 'hammer');

  // Mid-attack Shift Strike cancel back to Sword after cooldown clears
  advance(sim, WEAPON_SHIFT_COOLDOWN + 0.05, neutralInput());
  sim.step(1 / 60, neutralInput({ attackPressed: true }));
  advance(sim, 0.16, neutralInput());
  const evs = sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(sim.player.weaponId, 'sword');
  assert.equal(sim.player.isShiftAttack, true);
  assert.ok(evs.some((e) => e.type === 'weapon_shift' && e.triggeredShiftStrike));
});

test('Longsword 3rd hit fires piercing Sword Wave that hits distant enemies and activates Rune Switch', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.run.coverObstacles = [];
  sim.run.floorHazards = [
    {
      id: 'haz-test',
      x: 0,
      z: -2,
      radius: 1.5,
      phase: 'active',
      timer: 0,
      idleDuration: 2,
      warningDuration: 1,
      activeDuration: 1,
      disabledTimer: 0,
      playerHitCooldown: 0,
      enemyHitCooldowns: {},
    },
  ];
  sim.run.stageProps = [
    {
      id: 'switch-test',
      kind: 'rune_switch',
      x: 0,
      z: -5.5,
      radius: 0.7,
      hp: 1,
      maxHp: 1,
      active: true,
      triggered: false,
      hitFlashTimer: 0,
      cooldownTimer: 0,
    },
  ];
  sim.enemies = [
    {
      ...sim.enemies[0],
      id: 'far-enemy',
      x: 0,
      z: -3.2,
      hp: 100,
      maxHp: 100,
      aiState: 'move',
    },
  ];
  sim.player.x = 0;
  sim.player.z = 2.0;
  sim.player.weaponId = 'sword';
  sim.player.comboStep = 2; // Next hit is 3rd hit!
  sim.player.comboResetTimer = 0.6;

  // Trigger 3rd hit aiming north (0, -6)
  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -6 }));
  const events = advance(sim, 0.7, neutralInput({ aimWorldX: 0, aimWorldZ: -6 }));

  assert.ok(events.some((e) => e.type === 'sword_wave_spawn'), '3rd hit should spawn Sword Wave');
  assert.ok(sim.enemies[0].hp < 100, 'Sword Wave should pierce and damage distant enemy');
  assert.equal(sim.run.stageProps[0].triggered, true, 'Sword Wave should trigger distant Rune Switch');
  assert.equal(sim.run.floorHazards[0].phase, 'disabled', 'Rune Switch should disable floor hazards');
});

test('Twin Daggers 3rd hit performs piercing dash X-Slash passing through enemy with delayed X-Burst', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.2);
  sim.run.coverObstacles = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  const target = {
    ...sim.enemies[0],
    id: 'dagger-target',
    x: 0,
    z: 0.4,
    hp: 200,
    maxHp: 200,
    aiState: 'move' as const,
  };
  sim.enemies = [target];
  sim.player.x = 0;
  sim.player.z = 2.2;
  sim.player.weaponId = 'daggers';
  sim.player.comboStep = 2; // Next hit is 3rd hit!
  sim.player.comboResetTimer = 0.6;

  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -4 }));
  const events = advance(sim, 0.42, neutralInput({ aimWorldX: 0, aimWorldZ: -4 }));

  // Player pierced past target's z = 0.4 to negative Z!
  assert.ok(sim.player.z < target.z, `Expected player (${sim.player.z}) to pierce past enemy (${target.z})`);
  assert.ok(events.some((e) => e.type === 'dagger_x_burst'), 'Should trigger delayed X-Burst second hit');
  const hitsOnTarget = events.filter((e) => e.type === 'hit' && e.enemyId === 'dagger-target');
  assert.ok(hitsOnTarget.length >= 2, 'Twin Daggers 3rd hit should land both pierce slash and X-Burst');
});

test('Greathammer shatters Cracked Rock for reward and detonates Explosive Crystal AoE', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
  sim.run.coverObstacles = [];
  sim.run.floorHazards = [];
  const startGold = sim.run.gold;
  sim.run.stageProps = [
    {
      id: 'rock-1',
      kind: 'cracked_rock',
      x: -1.4,
      z: 0.4,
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
      id: 'crystal-1',
      kind: 'explosive_crystal',
      x: 1.4,
      z: 0.4,
      radius: 0.72,
      hp: 40,
      maxHp: 40,
      active: true,
      triggered: false,
      hitFlashTimer: 0,
      cooldownTimer: 0,
    },
  ];
  const blastVictim = {
    ...sim.enemies[0],
    id: 'blast-victim',
    x: 2.2,
    z: -1.0,
    hp: 150,
    maxHp: 150,
    aiState: 'move' as const,
  };
  sim.enemies = [blastVictim];

  sim.player.weaponId = 'hammer';
  sim.player.x = 0;
  sim.player.z = 2.0;
  sim.player.comboStep = 2; // 3rd hit Ground Slam AoE hits both props!
  sim.player.comboResetTimer = 0.7;

  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -2 }));
  const events = advance(sim, 0.5, neutralInput({ aimWorldX: 0, aimWorldZ: -2 }));

  assert.equal(sim.run.stageProps[0].active, false, 'Hammer slam should shatter Cracked Rock in 1 hit');
  assert.equal(sim.run.stageProps[1].active, false, 'Hammer slam should detonate Explosive Crystal');
  assert.ok(sim.run.gold > startGold, 'Shattering gold Cracked Rock should grant gold');
  assert.ok(events.some((e) => e.type === 'crystal_explosion'), 'Should emit crystal_explosion AoE');
  assert.ok(blastVictim.hp < 150, 'Crystal explosion should blast nearby enemies');
});

test('Multi-floor dungeon spans 3 distinct biomes + bosses and unlocks Endless Floor 4+ choice', () => {
  assert.equal(getFloorBlueprint(1).biomeId, 'courtyard');
  assert.equal(getFloorBlueprint(1).bossArchetype, 'boss_warden');
  assert.equal(getFloorBlueprint(2).biomeId, 'ruins');
  assert.equal(getFloorBlueprint(2).bossArchetype, 'boss_verdant');
  assert.equal(getFloorBlueprint(3).biomeId, 'caldera');
  assert.equal(getFloorBlueprint(3).bossArchetype, 'boss_solaris');
  assert.equal(getFloorBlueprint(4).floorIndex, 4);

  // Verify dynamic squad non-repetition
  const rng = () => 0.1;
  const w1 = spawnRoomWave(2, 1, 'combat', 0, rng, null);
  const w2 = spawnRoomWave(2, 2, 'combat', 0, rng, w1.squadId);
  assert.notEqual(w1.squadId, w2.squadId);

  // Verify Floor 3 Boss clear triggers floor_clear_choice -> Endless Floor 4!
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.startNewRun(sim.meta, 3, 6); // Floor 3, Room 6 (Boss Solaris)
  assert.equal(sim.run.floorIndex, 3);
  assert.equal(sim.run.roomType, 'boss');
  advance(sim, 0.5, neutralInput());

  // Defeat boss
  sim.enemies[0].hp = 0;
  sim.enemies[0].aiState = 'dead';
  const choiceEvents = sim.step(1 / 60, neutralInput());
  assert.equal(sim.run.phase, 'floor_clear_choice');
  assert.ok(choiceEvents.some((e) => e.type === 'floor_clear_choice'));

  // Choose Endless Mode -> Floor 4 Room 1!
  sim.continueToEndlessMode();
  assert.equal(sim.run.floorIndex, 4);
  assert.equal(sim.run.roomIndex, 1);
  assert.equal(sim.run.isEndless, true);
});

test('Floor 1 Boss clear opens Next-Floor Portal transitioning cleanly to Floor 2 with HP recovery', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.startNewRun(sim.meta, 1, 5); // Floor 1 Boss
  assert.equal(sim.run.roomType, 'boss');
  sim.player.hp = 50;
  advance(sim, 0.5, neutralInput());

  sim.enemies[0].hp = 0;
  sim.enemies[0].aiState = 'dead';
  sim.step(1 / 60, neutralInput());
  assert.equal(sim.run.phase, 'reward_ready');

  // Claim boss reward orb & pick boon -> unlocks Floor 2 Portals
  sim.player.x = sim.run.rewardOrb.x;
  sim.player.z = sim.run.rewardOrb.z;
  sim.interactNearest();
  assert.ok(sim.run.pendingBoonOffers && sim.run.pendingBoonOffers.length === 3);
  sim.selectBoon(sim.run.pendingBoonOffers[0].id);
  assert.equal(sim.run.phase, 'doors_open');
  assert.equal(sim.run.doors[0].isFloorPortal, true);
  assert.equal(sim.run.doors[0].nextFloorIndex, 2);

  // Enter Floor 2 portal!
  sim.enterDoor(0);
  assert.equal(sim.run.floorIndex, 2);
  assert.equal(sim.run.roomIndex, 1);
  assert.equal(sim.run.biomeId, 'ruins');
  assert.ok(sim.player.hp > 50, 'Entering next floor should restore 30% HP');
});

test('3-Stage Interactive Tutorial tracks objectives and advances cleanly through completion', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.startTutorial();
  assert.ok(sim.run.tutorial);
  assert.equal(sim.run.tutorial.stage, 1);
  assert.equal(sim.run.roomType, 'tutorial');

  // Complete Stage 1: move, dash, 3rd hit Sword Wave
  advance(sim, 0.7, neutralInput({ moveScreenX: 1, moveScreenY: 0 }));
  sim.step(1 / 60, neutralInput({ dashPressed: true }));
  advance(sim, 0.45, neutralInput());
  sim.player.comboStep = 2;
  sim.player.comboResetTimer = 0.6;
  sim.step(1 / 60, neutralInput({ attackPressed: true }));
  advance(sim, 1.3, neutralInput());

  assert.equal(sim.run.tutorial?.stage, 2, 'Completing Stage 1 should advance to Stage 2');

  // Advance manually to Stage 3 and complete
  sim.advanceTutorialStageManual();
  assert.equal(sim.run.tutorial?.stage, 3);
  const doneEvs = sim.advanceTutorialStageManual();
  assert.equal(sim.run.tutorial?.completed, true);
  assert.ok(doneEvs.some((e) => e.type === 'tutorial_complete'));
});

test('dash invulnerability dodges enemy projectiles and recharges at 1.8s', () => {
  const sim = new GameSimulation();
  sim.enemies = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  const startHp = sim.player.hp;
  sim.projectiles.push({
    id: 'test-proj',
    x: sim.player.x,
    z: sim.player.z - 0.8,
    vx: 0,
    vz: 10,
    radius: 0.4,
    damage: 20,
    life: 0,
    maxLife: 2,
    colorHex: 0xa855f7,
    active: true,
  });

  sim.step(1 / 60, neutralInput({ dashPressed: true, moveScreenX: 1, moveScreenY: 0 }));
  advance(sim, 0.25, neutralInput());
  assert.equal(sim.player.hp, startHp);
  assert.equal(sim.player.dashCharges, 1);

  advance(sim, DASH_RECHARGE_TIME + 0.05, neutralInput());
  assert.equal(sim.player.dashCharges, 2);
});

test('Meta-Sanctuary localStorage persists bestFloorReached, tutorialCompleted, and upgrades', () => {
  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  let meta = createDefaultMetaSave();
  const tutRes = markTutorialCompleted(meta);
  assert.equal(tutRes.bonusShards, 15);
  meta = { ...tutRes.next, shards: 120, bestFloorReached: 4 };
  const buy = purchaseMetaUpgrade(meta, 'defiance');
  assert.equal(buy.purchased, true);

  saveMetaSave(buy.next, fakeStorage);
  assert.ok(mem.has(META_STORAGE_KEY));
  const reloaded = loadMetaSave(fakeStorage);
  assert.equal(reloaded.tutorialCompleted, true);
  assert.equal(reloaded.bestFloorReached, 4);
  assert.equal(reloaded.upgrades.defiance, 1);

  // Room plan sanity check
  const plan = getRoomPlan(2, 1, () => 0.2);
  assert.ok(plan.stageProps.length > 0);
});

test('Enemy DEF & Magic Resist scale across floors and Hammer applies Armor Shred', () => {
  const f1Wave = spawnRoomWave(1, 2, 'combat', 0, () => 0.3, null);
  const f3Wave = spawnRoomWave(3, 2, 'combat', 0, () => 0.3, null);
  assert.ok(
    f3Wave.enemies[0].defense > f1Wave.enemies[0].defense,
    'Floor 3 enemies must have higher physical DEF than Floor 1',
  );
  assert.ok(
    f3Wave.enemies[0].magicResist > f1Wave.enemies[0].magicResist,
    'Floor 3 enemies must have higher Magic Resist than Floor 1',
  );

  // Hammer strike shreds DEF/MRES and emits armor_shred
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
  sim.run.coverObstacles = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  const tank = {
    ...f3Wave.enemies[0],
    id: 'tank-target',
    x: 0,
    z: 0.2,
    hp: 400,
    maxHp: 400,
    defense: 60,
    magicResist: 50,
    shredTimer: 0,
    aiState: 'move' as const,
  };
  sim.enemies = [tank];
  sim.player.x = 0;
  sim.player.z = 2.0;
  sim.player.weaponId = 'hammer';

  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -3 }));
  const events = advance(sim, 0.35, neutralInput({ aimWorldX: 0, aimWorldZ: -3 }));
  assert.ok(events.some((e) => e.type === 'armor_shred'), 'Hammer hit should apply Armor Shred');
  assert.ok(tank.shredTimer > 3.5, 'Armor Shred timer should be active on enemy');
});

test('Shift Lightning boon does NOT fire on idle weapon swap, fires on combat Shift Strike, and obeys ICD', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.run.coverObstacles = [];
  sim.run.stageProps = [];
  sim.run.floorHazards = [];
  const boltDef = BOON_CATALOG.shift_lightning;
  sim.run.activeBoons = [
    {
      id: boltDef.id,
      name: boltDef.name,
      category: boltDef.category,
      categoryLabel: boltDef.categoryLabel,
      rarity: 'common',
      accentColor: boltDef.accentColor,
      description: '전투 중 시프트 스트라이크 발동 시 벼락 낙하',
    },
  ];
  const target = {
    ...sim.enemies[0],
    id: 'bolt-target',
    x: 0,
    z: -1.5,
    hp: 300,
    maxHp: 300,
    aiState: 'move' as const,
  };
  sim.enemies = [target];
  sim.player.x = 0;
  sim.player.z = 2.0;

  // 1. Idle Q/E swap MUST NOT trigger lightning
  const idleEvs = sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(
    idleEvs.some((e) => e.type === 'lightning_strike'),
    false,
    'Idle weapon swap must not cheese Shift Lightning',
  );

  // 2. Wait cooldown, attack, then mid-attack Shift Strike -> triggers lightning + starts ICD
  advance(sim, WEAPON_SHIFT_COOLDOWN + 0.05, neutralInput());
  sim.step(1 / 60, neutralInput({ attackPressed: true }));
  advance(sim, 0.14, neutralInput());
  const combatEvs = sim.step(1 / 60, neutralInput({ shiftDir: 1 }));
  assert.equal(
    combatEvs.some((e) => e.type === 'lightning_strike'),
    true,
    'Combat Shift Strike should trigger Shift Lightning',
  );
  assert.ok(
    sim.player.shiftLightningCooldown >= SHIFT_LIGHTNING_ICD - 0.1,
    'Shift Lightning should set ICD',
  );
});

test('Longsword deflects enemy projectiles back at enemies for True Damage and severs Hanging Structure', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
  sim.run.coverObstacles = [];
  sim.run.floorHazards = [];
  sim.run.stageProps = [createStageProp('hanging_structure', 0, -2.0, 1)];

  const target = {
    ...sim.enemies[0],
    id: 'parry-victim',
    x: 0,
    z: -2.2,
    hp: 300,
    maxHp: 300,
    defense: 80,
    magicResist: 80,
    aiState: 'move' as const,
  };
  sim.enemies = [target];
  sim.player.x = 0;
  sim.player.z = 0.6;
  sim.player.weaponId = 'sword';

  // Spawn an incoming enemy projectile right in front of player
  sim.projectiles.push({
    id: 'enemy-bolt',
    x: 0,
    z: -0.9,
    vx: 0,
    vz: 6.5,
    radius: 0.34,
    damage: 18,
    life: 0,
    maxLife: 3,
    colorHex: 0xf43f5e,
    active: true,
    deflected: false,
  });

  // Swing Longsword north -> deflects bolt AND severs hanging structure rope!
  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -4 }));
  const events = advance(sim, 0.55, neutralInput({ aimWorldX: 0, aimWorldZ: -4 }));

  assert.ok(
    events.some((e) => e.type === 'projectile_deflected'),
    'Longsword slash should deflect frontal enemy projectile',
  );
  assert.ok(
    events.some((e) => e.type === 'hanging_rope_cut'),
    'Longsword should sever Hanging Structure rope in 1 hit',
  );
  assert.ok(
    events.some((e) => e.type === 'hanging_structure_crash'),
    'Severed Hanging Structure should crash down after fall duration',
  );
  assert.ok(target.hp < 180, 'Deflected bolt + Hanging Structure True Damage should heavily damage armored enemy');
});

test('Twin Daggers rapidly charges Timed Plate granting Gale Speed Buff, gold, and AoE burst', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.4);
  sim.run.coverObstacles = [];
  sim.run.floorHazards = [];
  const plate = createStageProp('timed_plate', 0, 0, 1);
  sim.run.stageProps = [plate];
  const victim = {
    ...sim.enemies[0],
    id: 'plate-victim',
    x: 2.0,
    z: 0,
    hp: 200,
    maxHp: 200,
    aiState: 'move' as const,
  };
  sim.enemies = [victim];

  const startGold = sim.run.gold;
  sim.player.x = 0;
  sim.player.z = 0.2; // Standing on plate activates timer (+1 charge)
  sim.player.weaponId = 'daggers';

  const events = [];
  events.push(...advance(sim, 0.1, neutralInput({ aimWorldX: 0, aimWorldZ: -1 })));
  // Perform rapid Twin Dagger combo hits on the plate
  for (let i = 0; i < 4; i++) {
    events.push(...sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -1 })));
    events.push(...advance(sim, 0.24, neutralInput({ aimWorldX: 0, aimWorldZ: -1 })));
  }

  assert.equal(plate.triggered, true, 'Timed Plate should reach full charge and activate');
  assert.ok(events.some((e) => e.type === 'timed_plate_activated'));
  assert.ok(sim.player.speedBuffTimer > 4.0, 'Activated Timed Plate should grant Gale Speed Buff');
  assert.ok(sim.run.gold >= startGold + 25, 'Activated Timed Plate should grant +25G');
  assert.ok(victim.hp < 200, 'Timed Plate burst should damage nearby enemy');
});

test('Greathammer shatters Cracked Floor into pitfall and topples Destructible Pillar into dynamic cover', () => {
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
  sim.run.coverObstacles = [];
  sim.run.floorHazards = [];

  const crack = createStageProp('cracked_floor', -1.2, 0.2, 1);
  const pillar = createStageProp('destructible_pillar', 1.2, 0.2, 1);
  sim.run.stageProps = [crack, pillar];

  const pitVictim = {
    ...sim.enemies[0],
    id: 'pit-victim',
    x: -1.2,
    z: 0.2,
    hp: 220,
    maxHp: 220,
    aiState: 'move' as const,
  };
  const crushVictim = {
    ...sim.enemies[0],
    id: 'crush-victim',
    x: 1.5,
    z: -2.0,
    hp: 220,
    maxHp: 220,
    aiState: 'move' as const,
  };
  sim.enemies = [pitVictim, crushVictim];

  sim.player.weaponId = 'hammer';
  sim.player.x = 0;
  sim.player.z = 2.0;
  sim.player.comboStep = 2; // 3rd hit Hammer Slam hits both props!
  sim.player.comboResetTimer = 0.7;

  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -2 }));
  const events = advance(sim, 0.65, neutralInput({ aimWorldX: 0, aimWorldZ: -2 }));

  assert.equal(crack.pitOpen, true, 'Hammer slam should shatter Cracked Floor into open pitfall');
  assert.ok(events.some((e) => e.type === 'cracked_floor_broken'));
  assert.ok(events.some((e) => e.type === 'pitfall_drop'), 'Enemy over open pitfall should take pitfall drop damage');

  assert.equal(pillar.triggered, true, 'Hammer slam should topple Destructible Pillar');
  assert.ok(events.some((e) => e.type === 'pillar_toppled'));
  assert.ok(
    sim.run.coverObstacles.length >= 2,
    'Toppled Destructible Pillar should spawn dynamic fallen rubble cover obstacles',
  );
  assert.ok(crushVictim.hp < 220, 'Toppled Pillar should crush enemy along its fall path');
});

test('Procedural room generator produces uncluttered randomized layouts across different seeds', () => {
  const makeRng = (seed: number) => {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  };
  const planA = getRoomPlan(2, 2, makeRng(101));
  const planB = getRoomPlan(2, 2, makeRng(909));

  assert.ok(
    planA.stageProps.length >= 2 && planA.stageProps.length <= 3,
    `Combat room should have 2-3 uncluttered gimmicks (got ${planA.stageProps.length})`,
  );
  assert.ok(
    planB.stageProps.length >= 2 && planB.stageProps.length <= 3,
    `Combat room should have 2-3 uncluttered gimmicks (got ${planB.stageProps.length})`,
  );
  assert.ok(planA.coverObstacles.length <= 2, 'Cover pillar count should be capped at 2');
  assert.ok(planA.floorHazards.length <= 1, 'Floor hazard count should be capped at 1');

  const sigA = planA.stageProps.map((p) => `${p.kind}@${p.x.toFixed(1)},${p.z.toFixed(1)}`).join('|');
  const sigB = planB.stageProps.map((p) => `${p.kind}@${p.x.toFixed(1)},${p.z.toFixed(1)}`).join('|');
  assert.notEqual(sigA, sigB, 'Different RNG seeds must produce distinct randomized gimmick layouts');
});

test('Dash + Attack triggers distinct weapon-specific Dash-Attack styles mid-dash and post-dash', () => {
  const cases: Array<{
    weaponId: 'sword' | 'daggers' | 'hammer';
    expectedStyle: 'dash_sword_thrust' | 'dash_dagger_whirl' | 'dash_hammer_upper';
    triggerPostDash: boolean;
  }> = [
    { weaponId: 'sword', expectedStyle: 'dash_sword_thrust', triggerPostDash: false },
    { weaponId: 'daggers', expectedStyle: 'dash_dagger_whirl', triggerPostDash: true },
    { weaponId: 'hammer', expectedStyle: 'dash_hammer_upper', triggerPostDash: false },
  ];

  for (const tc of cases) {
    const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
    sim.enemies = [];
    sim.player.weaponId = tc.weaponId;
    sim.player.x = 0;
    sim.player.z = 2.5;

    // Trigger Dash
    sim.step(1 / 60, neutralInput({ dashPressed: true, aimWorldX: 0, aimWorldZ: -2 }));
    assert.equal(sim.player.state, PlayerState.Dodge);

    const events = [];
    if (tc.triggerPostDash) {
      // Wait for dash to finish, then attack inside DASH_ATTACK_WINDOW
      events.push(...advance(sim, 0.25, neutralInput({ aimWorldX: 0, aimWorldZ: -2 })));
      assert.ok(sim.player.dashAttackWindowTimer > 0, 'Post-dash window should be active');
      events.push(...sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -2 })));
    } else {
      // Press attack mid-dash after startup
      events.push(...advance(sim, 0.08, neutralInput({ aimWorldX: 0, aimWorldZ: -2 })));
      events.push(...sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: 0, aimWorldZ: -2 })));
    }

    assert.equal(sim.player.state, PlayerState.Attack);
    assert.equal(sim.player.isDashAttack, true, `${tc.weaponId} should enter Dash-Attack state`);
    assert.equal(sim.getActiveAttackConfig().slashStyle, tc.expectedStyle);

    // Advance into active frames to emit slash event
    events.push(...advance(sim, 0.2, neutralInput({ aimWorldX: 0, aimWorldZ: -2 })));
    const slashEv = events.find((e) => e.type === 'slash');
    assert.ok(slashEv && slashEv.type === 'slash', `${tc.weaponId} should emit slash event`);
    assert.equal(slashEv.style, tc.expectedStyle);
    assert.equal(slashEv.isDashAttack, true);
  }
});

test('Greathammer & Longsword produce distinct heavy/sharp swing and hit camera shake profiles', () => {
  const hammerSlam = computeWeaponSwingShake('hammer', 3, 'hammer_slam', false, false);
  const hammerSweep = computeWeaponSwingShake('hammer', 1, 'hammer_sweep', false, false);
  const swordWave = computeWeaponSwingShake('sword', 3, 'finisher', false, false);
  const swordSlash = computeWeaponSwingShake('sword', 1, 'forehand', false, false);
  const daggerLight = computeWeaponSwingShake('daggers', 1, 'dagger_twin', false, false);

  assert.equal(hammerSlam.style, 'heavy');
  assert.equal(swordWave.style, 'sharp');
  assert.ok(hammerSlam.trauma > swordWave.trauma, 'Hammer 3rd slam should shake heavier than Sword 3rd');
  assert.ok(hammerSlam.verticalKick < swordWave.verticalKick, 'Hammer slam should deliver stronger downward vertical punch');
  assert.ok(hammerSweep.trauma > swordSlash.trauma, 'Hammer 1st sweep should shake more than Longsword 1st slash');
  assert.ok(swordSlash.trauma > daggerLight.trauma, 'Longsword 1st swing should shake more than Twin Daggers 1st');
  assert.equal(daggerLight.trauma, 0, 'Twin Daggers 1st swing stays nimble with zero swing shake');

  assert.ok(
    WEAPON_REGISTRY.hammer.steps[2].cameraShake > WEAPON_REGISTRY.sword.steps[2].cameraShake,
    'Hammer finisher hit shake exceeds Longsword finisher',
  );
  assert.ok(
    WEAPON_REGISTRY.sword.steps[0].cameraShake > WEAPON_REGISTRY.daggers.steps[0].cameraShake,
    'Longsword hit shake exceeds Twin Daggers hit shake',
  );
});

test('HP bar ghost trail holds after damage, accumulates across combo hits, drains smoothly, and snaps on heal', () => {
  // 1. Pure stepHpTrail hold -> drain -> snap behavior
  let res = stepHpTrail(60, 100, HP_TRAIL_HOLD_DURATION, 100, 0.12);
  assert.equal(res.trailHp, 100, 'Trail HP stays frozen during hold window');
  assert.ok(res.trailHoldTimer > 0);

  // Expire remaining hold timer
  res = stepHpTrail(60, res.trailHp, res.trailHoldTimer, 100, 0.25);
  assert.equal(res.trailHoldTimer, 0);
  // Drain step
  const drained = stepHpTrail(60, res.trailHp, 0, 100, 0.25);
  assert.ok(drained.trailHp < 100 && drained.trailHp > 60, 'Trail HP should drain smoothly toward current HP');

  // Instant heal snap
  const healed = stepHpTrail(95, drained.trailHp, 0, 100, 0.016);
  assert.equal(healed.trailHp, 95, 'Healing above trailHp must snap trail immediately');

  // 2. Full GameSimulation integration on Enemy & Player HP
  const sim = new GameSimulation(createDefaultMetaSave(), () => 0.5);
  sim.startTutorial(createDefaultMetaSave());
  const dummy = sim.enemies[0];
  assert.ok(dummy, 'Tutorial dummy should exist');
  const startDummyHp = dummy.hp;
  sim.player.x = dummy.x;
  sim.player.z = dummy.z + 1.6;
  sim.player.weaponId = 'hammer';

  // Strike dummy with Greathammer
  sim.step(1 / 60, neutralInput({ attackPressed: true, aimWorldX: dummy.x, aimWorldZ: dummy.z }));
  advance(sim, 0.24, neutralInput({ aimWorldX: dummy.x, aimWorldZ: dummy.z }));
  assert.ok(dummy.hp < startDummyHp, 'Dummy should take damage');
  assert.equal(dummy.trailHp, startDummyHp, 'Dummy HP trail should hold at pre-hit HP immediately after hit');
  assert.ok(dummy.trailHoldTimer > 0, 'Dummy trailHoldTimer should be active');

  // Advance past hold window and confirm trail drains down to current HP
  advance(sim, 1.2, neutralInput({ aimWorldX: dummy.x, aimWorldZ: dummy.z }));
  assert.equal(dummy.trailHp, dummy.hp, 'Dummy HP trail should finish catching up after hold + drain');

  // Player damage trail check
  const startPlayerHp = sim.player.hp;
  sim.applyDamageToPlayer(25);
  assert.equal(sim.player.hp, startPlayerHp - 25);
  assert.equal(sim.player.trailHp, startPlayerHp, 'Player HP trail should hold at pre-hit HP');
  advance(sim, 1.2, neutralInput());
  assert.equal(sim.player.trailHp, sim.player.hp, 'Player HP trail should smoothly catch up');
});

