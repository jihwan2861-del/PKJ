import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  ARENA_DEPTH,
  ARENA_HALF_D,
  ARENA_HALF_W,
  ARENA_WIDTH,
  BIOME_CONFIGS,
  CAMERA_AZIMUTH_DEG,
  CAMERA_DISTANCE,
  CAMERA_FOLLOW_DAMP,
  CAMERA_FRUSTUM_HEIGHT,
  CAMERA_PITCH_DEG,
  DASH_RECHARGE_TIME,
  INTERACT_RADIUS,
  MAX_DELTA_TIME,
  SHIFT_CHAIN_WINDOW,
  SHOP_FOUNTAIN_POS,
  WEAPON_SHIFT_COOLDOWN,
} from './constants';
import { InputManager } from './input';
import { computeWeaponSwingShake, dampScalar, type CameraShakeStyle } from './math';
import {
  buildBiomeArena,
  createEnemyRig,
  createPlayerRig,
  type BiomeArenaHandle,
  type EnemyRig,
  type PlayerRig,
} from './models';
import { GameSimulation } from './simulation';
import { createArenaTextures, type ArenaTextures } from './textures';
import type {
  BiomeId,
  BoonId,
  BoonOffer,
  DamageNumberItem,
  GameScreenState,
  HudSnapshot,
  InteractPromptHud,
  MetaSaveData,
  MinimapEntity,
  MinimapSnapshot,
  ProjectedDoorHud,
  ProjectedEnemyHud,
  RunSummary,
  SimEvent,
  WorldOverlayFrame,
} from './types';
import { VfxPoolManager } from './vfx';

export interface EngineCallbacks {
  onScreenStateChange: (state: GameScreenState) => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onWorldOverlayFrame: (frame: WorldOverlayFrame) => void;
  onDamageNumber: (item: DamageNumberItem) => void;
  onMuteChange: (muted: boolean) => void;
  onPointerMove: (clientX: number, clientY: number) => void;
  onAttackPulse: (step: 1 | 2 | 3) => void;
  onHitFlash: (intensity: number, colorCss: string) => void;
  onBoonOffers: (offers: BoonOffer[] | null) => void;
  onFloorClearChoice: (floorIndex: number) => void;
  onTutorialComplete: () => void;
  onRunComplete: (summary: RunSummary) => void;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private envRT: THREE.WebGLRenderTarget;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private sim: GameSimulation;
  private sound: SoundEngine;
  private input: InputManager;
  private vfx: VfxPoolManager;
  private textures: ArenaTextures;
  private arena: BiomeArenaHandle;

  private playerRig: PlayerRig;
  private enemyRigs: Map<string, EnemyRig> = new Map();

  private screenState: GameScreenState = 'title';
  private frameId = 0;
  private lastFrameTime = 0;
  private visualElapsed = 0;
  private hudEmitAccum = 0;
  private dmgSeq = 1;
  private disposed = false;

  // Room banner notification
  private bannerText: string | null = null;
  private bannerTimer = 0;

  // Camera tracking + trauma^2 + directional spring punch + micro-zoom shake
  private camTargetX = 0;
  private camTargetZ = 1.6;
  private cameraTrauma = 0;
  private cameraShakeStyle: CameraShakeStyle = 'sharp';
  private camPunchX = 0;
  private camPunchY = 0;
  private camPunchZ = 0;
  private camPunchVelX = 0;
  private camPunchVelY = 0;
  private camPunchVelZ = 0;
  private camZoomPunch = 0;
  private readonly camOffsetDir = new THREE.Vector3();

  // Scratch helpers (zero GC in loop)
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly _aimHit = new THREE.Vector3();
  private readonly _projVec = new THREE.Vector3();
  private readonly _shakeVec = new THREE.Vector3();

  private resizeObserver: ResizeObserver;
  private viewportW = 1440;
  private viewportH = 900;

  constructor(
    container: HTMLElement,
    initialScreen: GameScreenState,
    initialMeta: MetaSaveData,
    startFloor: number,
    startRoom: number,
    startInTutorial: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.screenState = initialScreen;

    const rect = container.getBoundingClientRect();
    this.viewportW = Math.max(1, rect.width || window.innerWidth);
    this.viewportH = Math.max(1, rect.height || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.viewportW, this.viewportH);
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.scene = new THREE.Scene();
    const initialCfg = BIOME_CONFIGS.courtyard;
    this.scene.background = new THREE.Color(initialCfg.skyHex);
    this.scene.fog = new THREE.Fog(initialCfg.fogHex, initialCfg.fogNear, initialCfg.fogFar);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const aspect = this.viewportW / this.viewportH;
    this.camera = new THREE.OrthographicCamera(
      (-CAMERA_FRUSTUM_HEIGHT * aspect) / 2,
      (CAMERA_FRUSTUM_HEIGHT * aspect) / 2,
      CAMERA_FRUSTUM_HEIGHT / 2,
      -CAMERA_FRUSTUM_HEIGHT / 2,
      0.5,
      140,
    );
    const azRad = THREE.MathUtils.degToRad(CAMERA_AZIMUTH_DEG);
    const pitchRad = THREE.MathUtils.degToRad(CAMERA_PITCH_DEG);
    const horizDist = Math.cos(pitchRad) * CAMERA_DISTANCE;
    const vertDist = Math.sin(pitchRad) * CAMERA_DISTANCE;
    this.camOffsetDir.set(
      Math.sin(azRad) * horizDist,
      vertDist,
      Math.cos(azRad) * horizDist,
    );

    this.hemiLight = new THREE.HemisphereLight(
      initialCfg.hemiSkyHex,
      initialCfg.hemiGroundHex,
      initialCfg.hemiIntensity,
    );
    this.hemiLight.position.set(0, 30, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initialCfg.sunHex, initialCfg.sunIntensity);
    this.sunLight.position.set(14, 24, 12);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 14;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(initialCfg.rimHex, initialCfg.rimIntensity);
    this.rimLight.position.set(-14, 12, -14);
    this.scene.add(this.rimLight);

    // Simulation, Audio, Textures & World
    this.sim = new GameSimulation(initialMeta);
    this.sound = new SoundEngine();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createArenaTextures(maxAniso);

    this.arena = buildBiomeArena(this.textures);
    this.scene.add(this.arena.group);

    this.playerRig = createPlayerRig(this.textures.contactShadow);
    this.scene.add(this.playerRig.root);

    this.vfx = new VfxPoolManager();
    this.scene.add(this.vfx.group);

    // Load starting mode cleanly (supports ?tutorial=1 or ?floor=1..4&room=1..6)
    if (startInTutorial) {
      this.sim.startTutorial(initialMeta);
    } else {
      const clampedFloor = Math.max(1, Math.min(99, Math.floor(startFloor || 1)));
      const clampedRoom = Math.max(1, Math.min(6, Math.floor(startRoom || 1)));
      this.sim.startNewRun(initialMeta, clampedFloor, clampedRoom);
    }

    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.arena.updateDynamicProps(this.sim.run, 0);

    this.camTargetX = THREE.MathUtils.clamp(this.sim.player.x, -4.2, 4.2);
    this.camTargetZ = THREE.MathUtils.clamp(this.sim.player.z - 2.4, -3.0, 2.0);
    this.applyCameraTransform(0);

    if (initialScreen === 'playing') {
      this.showRoomBanner();
    }

    this.input = new InputManager(
      this.renderer.domElement,
      () => this.screenState === 'playing',
      () => this.screenState === 'title',
      {
        onPauseToggle: () => {
          if (this.screenState === 'playing') {
            this.pause();
          } else if (this.screenState === 'paused') {
            this.resume();
          }
        },
        onMuteToggle: () => {
          this.toggleMute();
        },
        onTitleStart: () => {
          if (this.screenState === 'title') {
            this.startGame();
          }
        },
        onPointerMove: (cx, cy) => {
          this.callbacks.onPointerMove(cx, cy);
        },
      },
    );

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Paint frame 0 synchronously so first frame is never blank on software WebGL
    this.renderer.render(this.scene, this.camera);
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private applyCurrentRoomVisuals(): void {
    const biomeId: BiomeId = this.sim.run.biomeId;
    const cfg = BIOME_CONFIGS[biomeId];

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(cfg.skyHex);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(cfg.fogHex);
      this.scene.fog.near = cfg.fogNear;
      this.scene.fog.far = cfg.fogFar;
    }

    this.hemiLight.color.setHex(cfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.sunLight.color.setHex(cfg.sunHex);
    this.sunLight.intensity = cfg.sunIntensity;
    this.rimLight.color.setHex(cfg.rimHex);
    this.rimLight.intensity = cfg.rimIntensity;

    this.arena.applyBiome(
      biomeId,
      this.sim.run.coverObstacles,
      this.sim.run.roomType === 'shop',
    );
  }

  private showRoomBanner(custom?: string): void {
    if (custom) {
      this.bannerText = custom;
      this.bannerTimer = 2.4;
      return;
    }
    const run = this.sim.run;
    if (run.tutorial) {
      this.bannerText = run.tutorial.title;
      this.bannerTimer = 2.4;
      return;
    }

    const boss = this.sim.enemies.find((e) => e.isBoss);
    if (run.roomType === 'boss' && boss) {
      this.bannerText = `${run.floorIndex}층 보스전 · ${boss.name}`;
      this.bannerTimer = 2.6;
    } else if (run.roomType === 'elite') {
      this.bannerText = `${run.floorIndex}층 정예전 · ${run.squadName ?? '정예 수호자'}`;
      this.bannerTimer = 2.4;
    } else if (run.roomType === 'shop') {
      this.bannerText = `${run.floorIndex}층 방랑 상인의 성소 · 장비 정비`;
      this.bannerTimer = 2.3;
    } else if (run.roomIndex === 1 && run.floorIndex > 1) {
      const biomeName = BIOME_CONFIGS[run.biomeId].name;
      this.bannerText = `${run.floorIndex}층${run.isEndless ? ' (무한 심층)' : ''} 진입 · ${biomeName}`;
      this.bannerTimer = 2.6;
    } else if (run.squadName && run.roomIndex > 1) {
      this.bannerText = `${run.floorIndex}층 ${run.roomIndex}방 · ${run.squadName}`;
      this.bannerTimer = 2.0;
    } else {
      this.bannerText = null;
      this.bannerTimer = 0;
    }
  }

  private syncEnemyRigs(): void {
    const activeIds = new Set<string>();
    for (let i = 0; i < this.sim.enemies.length; i++) {
      const e = this.sim.enemies[i];
      activeIds.add(e.id);
      if (!this.enemyRigs.has(e.id)) {
        const rig = createEnemyRig(e, this.textures.contactShadow);
        this.enemyRigs.set(e.id, rig);
        this.scene.add(rig.root);
      }
    }

    for (const [id, rig] of this.enemyRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.enemyRigs.delete(id);
      }
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (w === this.viewportW && h === this.viewportH) return;

    this.viewportW = w;
    this.viewportH = h;
    const aspect = w / h;

    this.camera.left = (-CAMERA_FRUSTUM_HEIGHT * aspect) / 2;
    this.camera.right = (CAMERA_FRUSTUM_HEIGHT * aspect) / 2;
    this.camera.top = CAMERA_FRUSTUM_HEIGHT / 2;
    this.camera.bottom = -CAMERA_FRUSTUM_HEIGHT / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
  }

  public setMeta(meta: MetaSaveData): void {
    this.sim.meta = meta;
  }

  public startGame(meta?: MetaSaveData, startFloor = 1, startRoom = 1): void {
    if (meta) {
      this.sim.meta = meta;
    }
    this.sim.startNewRun(this.sim.meta, startFloor, startRoom);
    this.vfx.clearAll();
    this.cameraTrauma = 0;
    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.arena.updateDynamicProps(this.sim.run, 0);
    this.camTargetX = this.sim.player.x;
    this.camTargetZ = this.sim.player.z - 1.5;
    this.applyCameraTransform(0);
    this.input.clearHeld();
    this.callbacks.onBoonOffers(null);
    this.setScreenState('playing');
    this.showRoomBanner();
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
  }

  public startTutorial(meta?: MetaSaveData): void {
    if (meta) {
      this.sim.meta = meta;
    }
    this.sim.startTutorial(this.sim.meta);
    this.vfx.clearAll();
    this.cameraTrauma = 0;
    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.arena.updateDynamicProps(this.sim.run, 0);
    this.camTargetX = this.sim.player.x;
    this.camTargetZ = this.sim.player.z - 1.5;
    this.applyCameraTransform(0);
    this.input.clearHeld();
    this.callbacks.onBoonOffers(null);
    this.setScreenState('playing');
    this.showRoomBanner();
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
  }

  public advanceTutorialStage(): void {
    const events = this.sim.advanceTutorialStageManual();
    this.vfx.clearAll();
    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.arena.updateDynamicProps(this.sim.run, this.visualElapsed);
    this.camTargetX = this.sim.player.x;
    this.camTargetZ = this.sim.player.z - 1.5;
    this.applyCameraTransform(0);
    this.renderer.render(this.scene, this.camera);
    this.processSimEvents(events);
    this.showRoomBanner();
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
  }

  public finishRunVictory(): void {
    const events = this.sim.finishRunVictory();
    this.processSimEvents(events);
    this.emitHudSnapshot();
  }

  public continueToEndlessMode(): void {
    const events = this.sim.continueToEndlessMode();
    this.sound.playFloorPortal();
    this.vfx.clearAll();
    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.processSimEvents(events);
    this.input.clearHeld();
    this.setScreenState('playing');
    this.lastFrameTime = performance.now();
    this.emitHudSnapshot();
    this.emitWorldOverlayFrame();
  }

  public openSanctuary(): void {
    this.input.clearHeld();
    this.setScreenState('sanctuary');
  }

  public closeSanctuary(returnTo: 'title' | 'gameover' = 'title'): void {
    this.input.clearHeld();
    this.setScreenState(returnTo);
  }

  public selectBoon(boonId: BoonId): void {
    const events = this.sim.selectBoon(boonId);
    this.sound.playBoonPick();
    this.callbacks.onBoonOffers(null);
    this.processSimEvents(events);
    this.input.clearHeld();
    this.setScreenState('playing');
    this.lastFrameTime = performance.now();
    this.emitHudSnapshot();
  }

  public buyShopItem(itemId: string): void {
    const res = this.sim.buyShopItem(itemId);
    if (res.bought) {
      this.processSimEvents(res.events);
      this.emitHudSnapshot();
    }
  }

  public interactNearest(): void {
    if (this.screenState !== 'playing') return;
    const events = this.sim.interactNearest();
    if (events.length > 0) {
      this.processSimEvents(events);
      this.emitHudSnapshot();
    }
  }

  public enterDoor(index: 0 | 1): void {
    if (this.screenState !== 'playing') return;
    const events = this.sim.enterDoor(index);
    if (events.length > 0) {
      this.processSimEvents(events);
      this.emitHudSnapshot();
    }
  }

  public pause(): void {
    if (this.screenState !== 'playing') return;
    this.input.clearHeld();
    this.setScreenState('paused');
  }

  public resume(): void {
    if (this.screenState !== 'paused') return;
    this.input.clearHeld();
    this.setScreenState('playing');
    this.lastFrameTime = performance.now();
  }

  public restart(meta?: MetaSaveData): void {
    this.startGame(meta ?? this.sim.meta, 1, 1);
  }

  public returnToTitle(): void {
    this.sim.startNewRun(this.sim.meta, 1, 1);
    this.vfx.clearAll();
    this.cameraTrauma = 0;
    this.bannerText = null;
    this.applyCurrentRoomVisuals();
    this.syncEnemyRigs();
    this.syncWorldMeshes();
    this.input.clearHeld();
    this.callbacks.onBoonOffers(null);
    this.setScreenState('title');
    this.emitHudSnapshot();
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.callbacks.onMuteChange(muted);
    return muted;
  }

  private setScreenState(next: GameScreenState): void {
    this.screenState = next;
    this.callbacks.onScreenStateChange(next);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, MAX_DELTA_TIME);

    if (
      this.screenState !== 'paused' &&
      this.screenState !== 'boon_select' &&
      this.screenState !== 'floor_clear_choice'
    ) {
      this.visualElapsed += dt;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
      }
    }

    this.arena.updateDynamicProps(this.sim.run, this.visualElapsed);

    if (this.screenState === 'title' || this.screenState === 'sanctuary') {
      const swayX = Math.sin(this.visualElapsed * 0.45) * 0.65;
      const swayZ = Math.cos(this.visualElapsed * 0.35) * 0.45;
      this.camTargetX = dampScalar(this.camTargetX, swayX, 3.0, dt);
      this.camTargetZ = dampScalar(this.camTargetZ, -0.5 + swayZ, 3.0, dt);
      this.vfx.updateAimIndicator(0, 0, this.sim.player.weaponId, false, this.visualElapsed);
      this.syncWorldMeshes();
      this.applyCameraTransform(dt);
    } else if (this.screenState === 'playing') {
      let hasAim = false;
      if (this.input.hasPointerMoved) {
        this._ndc.set(this.input.pointerNdcX, this.input.pointerNdcY);
        this._raycaster.setFromCamera(this._ndc, this.camera);
        if (this._raycaster.ray.intersectPlane(this._groundPlane, this._aimHit)) {
          hasAim = true;
        }
      }

      const moveAxes = this.input.getMoveAxes();
      const oneShots = this.input.consumeOneShots();

      const events = this.sim.step(dt, {
        moveScreenX: moveAxes.x,
        moveScreenY: moveAxes.y,
        aimWorldX: hasAim ? this._aimHit.x : this.sim.player.aimWorldX,
        aimWorldZ: hasAim ? this._aimHit.z : this.sim.player.aimWorldZ,
        hasAimPoint: hasAim,
        attackPressed: oneShots.attackPressed,
        dashPressed: oneShots.dashPressed,
        shiftDir: oneShots.shiftDir,
        interactPressed: oneShots.interactPressed,
      });

      this.syncEnemyRigs();

      if (events.length > 0) {
        this.processSimEvents(events);
      }

      this.vfx.update(dt);
      this.vfx.syncEnemyTelegraphs(this.sim.enemies);
      this.vfx.syncProjectiles(this.sim.projectiles, this.visualElapsed);
      this.vfx.syncPlayerProjectiles(this.sim.playerProjectiles, this.visualElapsed);
      this.vfx.updateAimIndicator(
        this.sim.player.aimWorldX,
        this.sim.player.aimWorldZ,
        this.sim.player.weaponId,
        true,
        this.visualElapsed,
      );

      const aimOffsetX = THREE.MathUtils.clamp(
        (this.sim.player.aimWorldX - this.sim.player.x) * 0.12,
        -1.2,
        1.2,
      );
      const aimOffsetZ = THREE.MathUtils.clamp(
        (this.sim.player.aimWorldZ - this.sim.player.z) * 0.12,
        -1.0,
        1.0,
      );
      const desiredCamX = THREE.MathUtils.clamp(this.sim.player.x + aimOffsetX, -4.4, 4.4);
      const desiredCamZ = THREE.MathUtils.clamp(this.sim.player.z - 1.4 + aimOffsetZ, -3.2, 1.8);
      this.camTargetX = dampScalar(this.camTargetX, desiredCamX, CAMERA_FOLLOW_DAMP, dt);
      this.camTargetZ = dampScalar(this.camTargetZ, desiredCamZ, CAMERA_FOLLOW_DAMP, dt);

      this.syncWorldMeshes();
      this.applyCameraTransform(dt);

      // Zero-jitter 60Hz world-to-screen projection for enemy HP bars using the exact same camera matrix as render()
      this.emitWorldOverlayFrame();

      this.hudEmitAccum += dt;
      const hasActiveHpTrail =
        this.sim.player.trailHp > this.sim.player.hp + 0.1 ||
        this.sim.enemies.some((e) => e.aiState !== 'dead' && e.trailHp > e.hp + 0.1);
      const hudEmitInterval = hasActiveHpTrail ? 0.028 : 0.05;
      if (events.length > 0 || this.hudEmitAccum >= hudEmitInterval) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }
    } else {
      // Frozen / modal states still keep camera stable
      this.applyCameraTransform(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private processSimEvents(events: SimEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.type) {
        case 'weapon_shift': {
          this.vfx.spawnWeaponShiftBurst(ev.toWeapon, ev.x, ev.z, ev.triggeredShiftStrike);
          this.sound.playWeaponShift(ev.toWeapon, ev.triggeredShiftStrike);
          if (ev.triggeredShiftStrike) {
            const isHammer = ev.toWeapon === 'hammer';
            this.triggerCameraShake(
              isHammer ? 0.36 : ev.toWeapon === 'sword' ? 0.28 : 0.18,
              0,
              0,
              0,
              isHammer ? -0.18 : -0.06,
              isHammer ? 'heavy' : 'sharp',
              isHammer ? 0.014 : 0.008,
            );
          }
          break;
        }
        case 'shift_cooldown_blocked': {
          this.sound.playShiftCooldownBlocked();
          break;
        }
        case 'slash': {
          this.vfx.spawnSlash(
            ev.weaponId,
            ev.step,
            ev.style,
            ev.isShiftStrike,
            ev.x,
            ev.z,
            ev.angle,
            ev.range,
            ev.aoeForwardOffset,
            ev.aoeRadius,
          );
          this.sound.playSlash(ev.weaponId, ev.step, ev.isShiftStrike || Boolean(ev.isDashAttack));
          const swingShake = computeWeaponSwingShake(
            ev.weaponId,
            ev.step,
            ev.style,
            ev.isShiftStrike,
            Boolean(ev.isDashAttack),
          );
          if (swingShake.trauma > 0) {
            this.triggerCameraShake(
              swingShake.trauma,
              Math.sin(ev.angle),
              Math.cos(ev.angle),
              swingShake.directionalKick,
              swingShake.verticalKick,
              swingShake.style,
              swingShake.zoomPunch,
            );
          }
          this.callbacks.onAttackPulse(ev.step);
          break;
        }
        case 'sword_wave_spawn': {
          this.sound.playSwordWave();
          this.triggerCameraShake(
            0.24,
            Math.sin(ev.angle),
            Math.cos(ev.angle),
            0.22,
            -0.08,
            'sharp',
            0.012,
          );
          break;
        }
        case 'dagger_x_burst': {
          this.sound.playDaggerXBurst();
          this.vfx.spawnDaggerXBurst(ev.x, ev.z, ev.angle);
          this.triggerCameraShake(0.24, Math.sin(ev.angle), Math.cos(ev.angle), 0.16, 0, 'sharp', 0.006);
          break;
        }
        case 'hit': {
          const isHeavyHit = ev.isFinisher || ev.isShiftStrike || ev.isCrit;
          this.vfx.spawnHitBurst(
            ev.weaponId,
            ev.hitX,
            ev.hitZ,
            ev.dirX,
            ev.dirZ,
            isHeavyHit,
          );
          this.sound.playHit(ev.weaponId, ev.step, ev.isShiftStrike);

          if (ev.weaponId === 'hammer') {
            this.triggerCameraShake(
              ev.cameraShake * (ev.isCrit ? 1.12 : 1.0),
              ev.dirX,
              ev.dirZ,
              isHeavyHit ? 0.56 : 0.38,
              isHeavyHit ? -0.44 : -0.24,
              'heavy',
              isHeavyHit ? 0.028 : 0.015,
            );
          } else if (ev.weaponId === 'sword') {
            this.triggerCameraShake(
              ev.cameraShake * (ev.isCrit ? 1.12 : 1.0),
              ev.dirX,
              ev.dirZ,
              isHeavyHit ? 0.44 : 0.28,
              isHeavyHit ? -0.14 : -0.06,
              'sharp',
              isHeavyHit ? 0.020 : 0.010,
            );
          } else {
            this.triggerCameraShake(
              ev.cameraShake,
              ev.dirX,
              ev.dirZ,
              isHeavyHit ? 0.22 : 0.11,
              0,
              'sharp',
              isHeavyHit ? 0.008 : 0,
            );
          }

          if (isHeavyHit) {
            const flashColor =
              ev.isCrit
                ? '#fde047'
                : ev.weaponId === 'daggers'
                  ? '#6ee7b7'
                  : ev.weaponId === 'hammer'
                    ? '#fbbf24'
                    : '#7dd3fc';
            this.callbacks.onHitFlash(ev.isCrit ? 0.2 : 0.14, flashColor);
          }

          const projected = this.projectToScreen(ev.hitX, 1.85, ev.hitZ);
          if (projected.visible) {
            this.callbacks.onDamageNumber({
              id: this.dmgSeq++,
              value: ev.damage,
              weaponId: ev.weaponId,
              isFinisher: ev.isFinisher,
              isShiftStrike: ev.isShiftStrike,
              isCrit: ev.isCrit,
              isLightning: ev.isLightning,
              screenX: projected.x + (Math.random() - 0.5) * 26,
              screenY: projected.y - 8,
            });
          }
          break;
        }
        case 'prop_hit': {
          this.vfx.spawnHitBurst(ev.weaponId, ev.x, ev.z, 0, 1, ev.weaponId === 'hammer');
          this.sound.playHit(ev.weaponId, ev.weaponId === 'hammer' ? 3 : 1, false);
          if (ev.weaponId === 'hammer') {
            this.triggerCameraShake(0.46, 0, 0, 0.22, -0.32, 'heavy', 0.016);
          } else if (ev.weaponId === 'sword') {
            this.triggerCameraShake(0.24, 0, 0, 0.16, -0.06, 'sharp', 0.008);
          } else {
            this.triggerCameraShake(0.10, 0, 0, 0.06, 0, 'sharp', 0);
          }
          const projected = this.projectToScreen(ev.x, 1.65, ev.z);
          if (projected.visible) {
            this.callbacks.onDamageNumber({
              id: this.dmgSeq++,
              value: ev.damage,
              weaponId: ev.weaponId,
              isFinisher: ev.weaponId === 'hammer',
              isShiftStrike: false,
              screenX: projected.x,
              screenY: projected.y - 6,
            });
          }
          break;
        }
        case 'prop_destroyed': {
          if (ev.kind === 'cracked_rock') {
            this.sound.playRockBreak();
            this.vfx.spawnRockShatter(ev.x, ev.z, ev.rewardHint);
            this.triggerCameraShake(0.54, 0, 0, 0, -0.38, 'heavy', 0.02);
          }
          break;
        }
        case 'crystal_explosion': {
          this.sound.playCrystalExplosion();
          this.vfx.spawnCrystalExplosion(ev.x, ev.z, ev.radius);
          this.triggerCameraShake(0.68, 0, 0, 0, -0.42, 'heavy', 0.024);
          this.callbacks.onHitFlash(0.2, '#fb923c');
          break;
        }
        case 'rune_switch_triggered': {
          this.sound.playRuneSwitch();
          this.vfx.spawnRuneSwitchPulse(ev.x, ev.z);
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.28);
          this.showRoomBanner('룬 스위치 작동 · 함정 무력화 & 전격 충격!');
          break;
        }
        case 'hazard_trigger': {
          this.sound.playHazardTrigger();
          this.vfx.spawnHazardTrigger(ev.x, ev.z, ev.radius);
          break;
        }
        case 'projectile_deflected': {
          this.sound.playProjectileDeflect();
          this.vfx.spawnParryFlash(ev.x, ev.z);
          this.triggerCameraShake(0.54, 0, 0, 0.28, -0.14, 'sharp', 0.022);
          this.callbacks.onHitFlash(0.18, '#7dd3fc');
          this.showRoomBanner('장검 반사! · 투사체 역반격 (방어 무시)');
          break;
        }
        case 'hanging_rope_cut': {
          this.sound.playRopeSnap();
          this.vfx.spawnHitBurst('sword', ev.x, ev.z, 0, 1, true);
          this.triggerCameraShake(0.28, 0, 0, 0.14, -0.06, 'sharp', 0.008);
          break;
        }
        case 'hanging_structure_crash': {
          this.sound.playStructureCrash();
          this.vfx.spawnStructureCrash(ev.x, ev.z, ev.radius);
          this.triggerCameraShake(0.74, 0, 0, 0, -0.48, 'heavy', 0.026);
          this.callbacks.onHitFlash(0.2, '#38bdf8');
          this.showRoomBanner('매달린 구조물 낙하 강타! · 방어 관통 피해');
          break;
        }
        case 'timed_plate_tick': {
          this.sound.playTimedPlateTick(ev.charge, ev.target);
          this.vfx.spawnHitBurst('daggers', ev.x, ev.z, 0, 1, false);
          break;
        }
        case 'timed_plate_activated': {
          this.sound.playTimedPlateActivate();
          this.vfx.spawnTimedPlateBurst(ev.x, ev.z, ev.radius);
          this.triggerCameraShake(0.38, 0, 0, 0, -0.16, 'sharp', 0.012);
          this.showRoomBanner('시간제 발판 활성화! · 질풍 가속 6초 & +25G');
          break;
        }
        case 'timed_plate_expired': {
          this.sound.playTimedPlateExpire();
          break;
        }
        case 'cracked_floor_broken': {
          this.sound.playCrackedFloorShatter();
          this.vfx.spawnCrackedFloorShatter(ev.x, ev.z, ev.radius);
          this.triggerCameraShake(0.72, 0, 0, 0, -0.46, 'heavy', 0.024);
          this.showRoomBanner('균열 바닥 붕괴! · 적을 함정으로 밀어 넣으세요');
          break;
        }
        case 'pitfall_drop': {
          this.sound.playPitfallDrop();
          this.vfx.spawnHitBurst('hammer', ev.x, ev.z, 0, 1, true);
          this.triggerCameraShake(0.42, 0, 0, 0, -0.26, 'heavy', 0.012);
          break;
        }
        case 'pillar_toppled': {
          this.sound.playPillarTopple();
          this.vfx.spawnPillarTopple(ev.x, ev.z, ev.angle);
          this.triggerCameraShake(0.74, Math.sin(ev.angle), Math.cos(ev.angle), 0.36, -0.44, 'heavy', 0.024);
          this.callbacks.onHitFlash(0.18, '#f59e0b');
          this.showRoomBanner('기둥 붕괴! · 전방 압사 & 엄폐 잔해 생성');
          break;
        }
        case 'armor_shred': {
          this.sound.playArmorShred();
          this.vfx.spawnArmorShred(ev.x, ev.z);
          break;
        }
        case 'enemy_ko': {
          this.vfx.spawnKoBurst(ev.x, ev.z, ev.isBoss);
          this.sound.playEnemyKO(ev.isBoss);
          this.triggerCameraShake(
            ev.isBoss ? 0.88 : 0.34,
            0,
            0,
            0,
            ev.isBoss ? -0.48 : -0.14,
            ev.isBoss ? 'heavy' : 'sharp',
            ev.isBoss ? 0.032 : 0.01,
          );
          this.callbacks.onHitFlash(ev.isBoss ? 0.24 : 0.14, ev.isBoss ? '#fef08a' : '#ffffff');
          break;
        }
        case 'enemy_telegraph': {
          this.sound.playEnemyTelegraph();
          break;
        }
        case 'enemy_attack': {
          this.sound.playEnemyAttack(ev.isAoE);
          if (ev.isAoE && ev.aoeRadius) {
            this.vfx.spawnEnemyAoEBurst(ev.x, ev.z, ev.aoeRadius, 0xef4444);
          }
          break;
        }
        case 'player_hit': {
          this.sound.playPlayerHurt();
          this.triggerCameraShake(0.46, 0, 0, 0.22, -0.22, 'sharp', 0.012);
          const projected = this.projectToScreen(ev.x, 1.95, ev.z);
          if (projected.visible) {
            this.callbacks.onDamageNumber({
              id: this.dmgSeq++,
              value: ev.damage,
              weaponId: this.sim.player.weaponId,
              isFinisher: false,
              isShiftStrike: false,
              isPlayerDamage: true,
              screenX: projected.x,
              screenY: projected.y - 10,
            });
          }
          break;
        }
        case 'death_defiance': {
          this.sound.playDeathDefiance();
          this.vfx.spawnDeathDefianceBurst(ev.x, ev.z);
          this.triggerCameraShake(0.68, 0, 0, 0, -0.34, 'heavy', 0.024);
          this.showRoomBanner('죽음 저항 발동! · 체력 50% 회복');
          break;
        }
        case 'lightning_strike': {
          this.sound.playLightning();
          this.vfx.spawnLightningBolt(ev.x, ev.z);
          break;
        }
        case 'dash_nova': {
          this.vfx.spawnDashNova(ev.x, ev.z, ev.radius);
          break;
        }
        case 'dash_start': {
          this.sound.playDash(ev.wasCancel);
          break;
        }
        case 'dash_afterimage': {
          this.vfx.spawnDashAfterimage(ev.weaponId, ev.x, ev.z, ev.facingAngle);
          break;
        }
        case 'dash_recharged': {
          this.sound.playDashRecharge();
          break;
        }
        case 'room_clear': {
          this.sound.playRewardClaim();
          this.vfx.spawnRewardBurst(ev.x, ev.z, 0x38bdf8);
          this.showRoomBanner('전투 구역 돌파 · 중앙 보상 오브 획득 [F]');
          break;
        }
        case 'reward_claimed': {
          this.sound.playRewardClaim();
          this.vfx.spawnRewardBurst(ev.x, ev.z, 0xfbbf24);
          break;
        }
        case 'boon_offer': {
          this.input.clearHeld();
          this.callbacks.onBoonOffers(ev.offers);
          this.setScreenState('boon_select');
          break;
        }
        case 'doors_unlocked': {
          this.sound.playDoorUnlock();
          const hasPortal = this.sim.run.doors.some((d) => d.isFloorPortal);
          this.showRoomBanner(
            hasPortal
              ? `${this.sim.run.floorIndex + 1}층 차원문 개방 · 다음 층으로 전진하세요`
              : '북쪽 출구 개방 · 다음 방 보상을 선택하세요',
          );
          break;
        }
        case 'room_transition': {
          if (ev.isNewFloor) {
            this.sound.playFloorPortal();
          }
          this.vfx.clearAll();
          this.applyCurrentRoomVisuals();
          this.syncEnemyRigs();
          this.camTargetX = this.sim.player.x;
          this.camTargetZ = this.sim.player.z - 1.5;
          this.showRoomBanner();
          break;
        }
        case 'floor_clear_choice': {
          this.sound.playVictoryFanfare();
          this.input.clearHeld();
          this.callbacks.onFloorClearChoice(ev.floorIndex);
          this.setScreenState('floor_clear_choice');
          break;
        }
        case 'tutorial_stage_clear': {
          this.sound.playRewardClaim();
          this.showRoomBanner(`튜토리얼 ${ev.stage}단계 완료! 다음 훈련으로 이동...`);
          break;
        }
        case 'tutorial_complete': {
          this.sound.playVictoryFanfare();
          this.callbacks.onTutorialComplete();
          this.showRoomBanner('수련 완료! (+15 영혼석 획득) 실전 던전에 도전하세요');
          break;
        }
        case 'shop_purchased': {
          this.sound.playShopBuy();
          this.vfx.spawnRewardBurst(ev.x, ev.z, 0xfbbf24);
          break;
        }
        case 'boss_phase2': {
          this.sound.playBossPhase2();
          this.vfx.spawnBossPhase2Burst(ev.x, ev.z);
          this.triggerCameraShake(0.65, 0, 0, 0, -0.34, 'heavy', 0.022);
          this.syncEnemyRigs();
          const boss = this.sim.enemies.find((e) => e.isBoss);
          this.showRoomBanner(`${boss?.name ?? '보스'} · 2페이즈 각성!`);
          break;
        }
        case 'run_victory': {
          this.sound.playVictoryFanfare();
          this.input.clearHeld();
          this.callbacks.onRunComplete(ev.summary);
          this.setScreenState('gameover');
          break;
        }
        case 'run_defeat': {
          this.sound.playDefeatSting();
          this.input.clearHeld();
          this.callbacks.onRunComplete(ev.summary);
          this.setScreenState('gameover');
          break;
        }
      }
    }
  }

  private syncWorldMeshes(): void {
    this.playerRig.updatePose(this.sim.player, this.visualElapsed);
    for (let i = 0; i < this.sim.enemies.length; i++) {
      const e = this.sim.enemies[i];
      const rig = this.enemyRigs.get(e.id);
      if (rig) {
        rig.updateVisual(e, this.visualElapsed);
      }
    }
  }

  private triggerCameraShake(
    traumaAdd: number,
    dirX: number,
    dirZ: number,
    kickStrength: number,
    verticalKick: number,
    style: CameraShakeStyle,
    zoomPunch = 0,
  ): void {
    this.cameraTrauma = Math.min(1, this.cameraTrauma + traumaAdd * 0.82);
    if (style === 'heavy' || this.cameraTrauma < 0.35) {
      this.cameraShakeStyle = style;
    }

    if (kickStrength > 0) {
      const len = Math.hypot(dirX, dirZ);
      const nx = len > 1e-4 ? dirX / len : 0;
      const nz = len > 1e-4 ? dirZ / len : 0;
      this.camPunchX = THREE.MathUtils.clamp(this.camPunchX + nx * kickStrength * 0.21, -0.38, 0.38);
      this.camPunchZ = THREE.MathUtils.clamp(this.camPunchZ + nz * kickStrength * 0.21, -0.38, 0.38);
      this.camPunchVelX += nx * kickStrength * 2.4;
      this.camPunchVelZ += nz * kickStrength * 2.4;
    }

    if (verticalKick !== 0) {
      this.camPunchY = THREE.MathUtils.clamp(this.camPunchY + verticalKick * 0.22, -0.32, 0.32);
      this.camPunchVelY += verticalKick * 2.6;
    }

    if (zoomPunch > 0) {
      this.camZoomPunch = Math.min(0.018, Math.max(this.camZoomPunch, zoomPunch * 0.5));
    }
  }

  private applyCameraTransform(dt: number): void {
    const isHeavy = this.cameraShakeStyle === 'heavy';
    const decayRate = isHeavy ? 2.6 : 4.0;
    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * decayRate);
      if (this.cameraTrauma === 0) {
        this.cameraShakeStyle = 'sharp';
      }
    }

    // Spring-damper integration for directional recoil & vertical ground-slam punch
    const springK = isHeavy ? 220 : 300;
    const springDamp = isHeavy ? 20 : 26;
    const ax = -springK * this.camPunchX - springDamp * this.camPunchVelX;
    const ay = -springK * this.camPunchY - springDamp * this.camPunchVelY;
    const az = -springK * this.camPunchZ - springDamp * this.camPunchVelZ;
    this.camPunchVelX += ax * dt;
    this.camPunchVelY += ay * dt;
    this.camPunchVelZ += az * dt;
    this.camPunchX += this.camPunchVelX * dt;
    this.camPunchY += this.camPunchVelY * dt;
    this.camPunchZ += this.camPunchVelZ * dt;

    if (
      Math.abs(this.camPunchX) < 1e-4 &&
      Math.abs(this.camPunchY) < 1e-4 &&
      Math.abs(this.camPunchZ) < 1e-4 &&
      Math.abs(this.camPunchVelX) < 1e-3 &&
      Math.abs(this.camPunchVelY) < 1e-3 &&
      Math.abs(this.camPunchVelZ) < 1e-3
    ) {
      this.camPunchX = 0;
      this.camPunchY = 0;
      this.camPunchZ = 0;
      this.camPunchVelX = 0;
      this.camPunchVelY = 0;
      this.camPunchVelZ = 0;
    }

    // Subtle micro-zoom punch on Hammer slams & Longsword wave/parry
    if (this.camZoomPunch > 1e-4) {
      this.camZoomPunch = dampScalar(this.camZoomPunch, 0, isHeavy ? 12 : 16, dt);
      if (this.camZoomPunch < 1e-4) this.camZoomPunch = 0;
    }
    const desiredZoom = 1 + this.camZoomPunch;
    if (Math.abs(this.camera.zoom - desiredZoom) > 1e-4) {
      this.camera.zoom = desiredZoom;
      this.camera.updateProjectionMatrix();
    }

    const maxAmp = isHeavy ? 0.38 : 0.32;
    const shakeMag = this.cameraTrauma * this.cameraTrauma * maxAmp;
    if (shakeMag > 0.001) {
      const freq = isHeavy ? 36 : 64;
      const t = this.visualElapsed * freq;
      this._shakeVec.set(
        Math.sin(t * 1.13) * shakeMag + this.camPunchX,
        Math.cos(t * 1.47) * shakeMag * (isHeavy ? 0.64 : 0.36) + this.camPunchY,
        Math.sin(t * 0.89 + 1.2) * shakeMag + this.camPunchZ,
      );
    } else {
      this._shakeVec.set(this.camPunchX, this.camPunchY, this.camPunchZ);
    }

    this.camera.position.set(
      this.camTargetX + this.camOffsetDir.x + this._shakeVec.x,
      this.camOffsetDir.y + this._shakeVec.y,
      this.camTargetZ + this.camOffsetDir.z + this._shakeVec.z,
    );
    this.camera.lookAt(
      this.camTargetX + this._shakeVec.x * 0.85,
      0.4 + this._shakeVec.y * 0.65,
      this.camTargetZ + this._shakeVec.z * 0.85,
    );
    this.camera.updateMatrixWorld();
  }

  private projectToScreen(
    worldX: number,
    worldY: number,
    worldZ: number,
  ): { x: number; y: number; visible: boolean } {
    this._projVec.set(worldX, worldY, worldZ).project(this.camera);
    const visible =
      this._projVec.z >= -1 &&
      this._projVec.z <= 1 &&
      this._projVec.x >= -1.15 &&
      this._projVec.x <= 1.15 &&
      this._projVec.y >= -1.15 &&
      this._projVec.y <= 1.15;
    return {
      x: ((this._projVec.x + 1) * 0.5) * this.viewportW,
      y: (-(this._projVec.y - 1) * 0.5) * this.viewportH,
      visible,
    };
  }

  /**
   * Emitted EVERY rendered frame right after applyCameraTransform() so floating enemy HP bars
   * move with sub-pixel precision locked to the 3D scene — zero jitter during WASD movement!
   */
  private emitWorldOverlayFrame(): void {
    const enemies: WorldOverlayFrame['enemies'] = [];
    for (let i = 0; i < this.sim.enemies.length; i++) {
      const e = this.sim.enemies[i];
      if (e.isBoss || e.aiState === 'dead') continue;
      const heightOffset = e.isElite ? 2.75 : 2.18;
      const proj = this.projectToScreen(e.x, heightOffset, e.z);
      enemies.push({
        id: e.id,
        x: proj.x,
        y: proj.y,
        visible: proj.visible,
      });
    }
    this.callbacks.onWorldOverlayFrame({ enemies });
  }

  private buildMinimapSnapshot(): MinimapSnapshot {
    const run = this.sim.run;
    const p = this.sim.player;
    const normX = (wx: number) => THREE.MathUtils.clamp((wx + ARENA_HALF_W) / ARENA_WIDTH, 0, 1);
    const normZ = (wz: number) => THREE.MathUtils.clamp((wz + ARENA_HALF_D) / ARENA_DEPTH, 0, 1);

    const entities: MinimapEntity[] = [];

    for (let i = 0; i < run.coverObstacles.length; i++) {
      const obs = run.coverObstacles[i];
      entities.push({ id: `pil-${i}`, x: normX(obs.x), z: normZ(obs.z), kind: 'pillar' });
    }

    for (let i = 0; i < run.floorHazards.length; i++) {
      const haz = run.floorHazards[i];
      const kind =
        haz.phase === 'active'
          ? 'hazard_active'
          : haz.phase === 'warning'
            ? 'hazard_warn'
            : 'hazard_idle';
      entities.push({
        id: haz.id,
        x: normX(haz.x),
        z: normZ(haz.z),
        kind,
        active: haz.phase !== 'disabled',
      });
    }

    for (let i = 0; i < run.stageProps.length; i++) {
      const pr = run.stageProps[i];
      if (!pr.active) continue;
      entities.push({
        id: pr.id,
        x: normX(pr.x),
        z: normZ(pr.z),
        kind: pr.kind,
        active: pr.kind === 'cracked_floor' ? !pr.pitOpen : !pr.triggered,
      });
    }

    if (run.rewardOrb.active && !run.rewardOrb.claimed) {
      entities.push({
        id: 'reward',
        x: normX(run.rewardOrb.x),
        z: normZ(run.rewardOrb.z),
        kind: 'reward',
      });
    }

    if (run.roomType === 'shop') {
      for (const item of run.shopItems) {
        if (item.purchased) continue;
        entities.push({
          id: item.id,
          x: normX(item.x),
          z: normZ(item.z),
          kind: 'shop',
        });
      }
    }

    for (let i = 0; i < this.sim.enemies.length; i++) {
      const e = this.sim.enemies[i];
      if (e.aiState === 'dead') continue;
      entities.push({
        id: e.id,
        x: normX(e.x),
        z: normZ(e.z),
        kind: e.isBoss ? 'boss' : e.isElite ? 'elite' : 'enemy',
      });
    }

    const biomeColorMap: Record<BiomeId, string> = {
      courtyard: '#38bdf8',
      ruins: '#34d399',
      sanctuary_shop: '#fbbf24',
      caldera: '#fb923c',
    };

    return {
      playerX: normX(p.x),
      playerZ: normZ(p.z),
      aimAngle: p.aimAngle,
      biomeAccent: biomeColorMap[run.biomeId] ?? '#38bdf8',
      doors: run.doors.map((d) => ({
        index: d.index,
        x: normX(d.x),
        z: 0.03,
        unlocked: d.unlocked,
        color: d.accentColor,
        isFloorPortal: d.isFloorPortal,
      })),
      entities,
    };
  }

  private computeInteractPrompt(): InteractPromptHud | null {
    const p = this.sim.player;
    const run = this.sim.run;

    // 1. Reward Orb
    if (run.phase === 'reward_ready' && run.rewardOrb.active && !run.rewardOrb.claimed) {
      const dist = Math.hypot(p.x - run.rewardOrb.x, p.z - run.rewardOrb.z);
      const proj = this.projectToScreen(run.rewardOrb.x, 2.35, run.rewardOrb.z);
      if (proj.visible) {
        return {
          kind: 'reward',
          label: run.rewardOrb.label,
          sublabel: dist <= INTERACT_RADIUS ? '[F] 획득' : '가까이 이동하여 획득',
          screenX: Math.round(proj.x),
          screenY: Math.round(proj.y),
          canAfford: dist <= INTERACT_RADIUS,
          targetId: 'reward-orb',
        };
      }
    }

    // 2. Shop Items & Healing Fountain
    if (run.roomType === 'shop') {
      let bestDist = INTERACT_RADIUS + 1.2;
      let bestPrompt: InteractPromptHud | null = null;

      if (!run.fountainUsed) {
        const d = Math.hypot(p.x - SHOP_FOUNTAIN_POS.x, p.z - SHOP_FOUNTAIN_POS.z);
        if (d < bestDist) {
          const proj = this.projectToScreen(SHOP_FOUNTAIN_POS.x, 1.65, SHOP_FOUNTAIN_POS.z);
          if (proj.visible) {
            bestDist = d;
            bestPrompt = {
              kind: 'fountain',
              label: '성소 치유의 샘 (+25 HP)',
              sublabel: d <= INTERACT_RADIUS ? '[F] 무료 회복' : '가까이 이동',
              screenX: Math.round(proj.x),
              screenY: Math.round(proj.y),
              canAfford: true,
              targetId: 'shop-fountain',
            };
          }
        }
      }

      for (const item of run.shopItems) {
        if (item.purchased) continue;
        const d = Math.hypot(p.x - item.x, p.z - item.z);
        if (d < bestDist) {
          const proj = this.projectToScreen(item.x, 2.25, item.z);
          if (proj.visible) {
            bestDist = d;
            const afford = run.gold >= item.cost;
            bestPrompt = {
              kind: 'shop_item',
              label: `${item.name} (${item.cost}G)`,
              sublabel: afford ? `[F] 구매 · ${item.description}` : `골드 부족 (${item.cost}G)`,
              screenX: Math.round(proj.x),
              screenY: Math.round(proj.y),
              canAfford: afford,
              targetId: item.id,
            };
          }
        }
      }

      if (bestPrompt) return bestPrompt;
    }

    // 3. Nearest Unlocked Exit Door
    if (run.phase === 'doors_open') {
      for (const door of run.doors) {
        if (!door.unlocked) continue;
        const d = Math.hypot(p.x - door.x, p.z - door.z);
        if (d <= INTERACT_RADIUS + 0.6) {
          const proj = this.projectToScreen(door.x, 2.6, door.z);
          if (proj.visible) {
            return {
              kind: 'door',
              label: door.isFloorPortal
                ? `${door.nextFloorIndex}층 차원문 · ${door.rewardLabel}`
                : `${door.nextFloorIndex}층 ${door.nextRoomIndex}방 · ${door.rewardLabel}`,
              sublabel: '[F] 이동',
              screenX: Math.round(proj.x),
              screenY: Math.round(proj.y),
              canAfford: true,
              targetId: `door-${door.index}`,
            };
          }
        }
      }
    }

    return null;
  }

  private emitHudSnapshot(): void {
    const p = this.sim.player;
    const run = this.sim.run;
    const weapon = this.sim.getWeaponConfig();
    const stats = this.sim.getComputedStats();
    const biomeCfg = BIOME_CONFIGS[run.biomeId];

    let bossHud: HudSnapshot['boss'] = null;
    const enemiesHud: ProjectedEnemyHud[] = [];
    let enemiesRemaining = 0;

    for (let i = 0; i < this.sim.enemies.length; i++) {
      const e = this.sim.enemies[i];
      if (e.aiState !== 'dead') {
        enemiesRemaining++;
      }

      if (e.isBoss && e.aiState !== 'dead') {
        const phase1Sub =
          e.archetype === 'boss_warden'
            ? '1층 태양 회랑의 파수꾼'
            : e.archetype === 'boss_verdant'
              ? '2층 비취 폐허의 폭풍군주'
              : '황혼 용암 제단의 최종 심판관';
        bossHud = {
          name: e.name,
          subtitle: e.phase === 2 ? '2페이즈 · 폭주 각성' : phase1Sub,
          hp: Math.round(e.hp),
          maxHp: e.maxHp,
          trailHp: Math.round(e.trailHp),
          phase: e.phase,
          defense: Math.round(e.defense),
          magicResist: Math.round(e.magicResist),
          isShredded: e.shredTimer > 0,
          hitFlashing: e.hitFlashTimer > 0,
        };
        continue;
      }

      if (e.aiState === 'dead') continue;
      const heightOffset = e.isElite ? 2.75 : 2.18;
      const proj = this.projectToScreen(e.x, heightOffset, e.z);
      enemiesHud.push({
        id: e.id,
        name: e.name,
        isElite: e.isElite,
        screenX: proj.x,
        screenY: proj.y,
        visible: proj.visible,
        hp: Math.round(e.hp),
        maxHp: e.maxHp,
        trailHp: Math.round(e.trailHp),
        armor: Math.round(e.armor),
        maxArmor: e.maxArmor,
        defense: Math.round(e.defense),
        magicResist: Math.round(e.magicResist),
        isShredded: e.shredTimer > 0,
        hitFlashing: e.hitFlashTimer > 0,
        isWindup: e.aiState === 'windup',
      });
    }

    const doorsHud: ProjectedDoorHud[] = run.doors.map((d) => {
      const proj = this.projectToScreen(d.x, 3.6, d.z);
      const isNear = d.unlocked && Math.hypot(p.x - d.x, p.z - d.z) <= INTERACT_RADIUS + 0.6;
      const safeX = THREE.MathUtils.clamp(proj.x, 170, Math.max(240, this.viewportW - 220));
      const safeY = THREE.MathUtils.clamp(proj.y, 138, Math.max(200, this.viewportH - 140));
      return {
        index: d.index,
        screenX: Math.round(safeX),
        screenY: Math.round(safeY),
        visible: d.unlocked,
        rewardKind: d.rewardKind,
        rewardLabel: d.rewardLabel,
        accentColor: d.accentColor,
        unlocked: d.unlocked,
        isNear,
        isFloorPortal: d.isFloorPortal,
      };
    });

    const effectiveDashRecharge = DASH_RECHARGE_TIME / stats.dashRechargeMultiplier;
    const effectiveShiftCd = WEAPON_SHIFT_COOLDOWN * stats.shiftCooldownMultiplier;

    this.callbacks.onHudUpdate({
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      trailHp: Math.round(p.trailHp),
      hurtFlashing: p.hurtFlashTimer > 0,
      deathDefiancesLeft: run.deathDefiancesLeft,
      maxDeathDefiances: run.maxDeathDefiances,
      dashCharges: p.dashCharges,
      maxDashCharges: p.maxDashCharges,
      dashRechargeProgress:
        p.dashCharges < p.maxDashCharges
          ? Math.min(1, p.dashRechargeTimer / effectiveDashRecharge)
          : 1,
      weaponId: p.weaponId,
      weaponName: weapon.name,
      shiftCooldownProgress:
        p.weaponShiftCooldown > 0
          ? Math.max(0, Math.min(1, 1 - p.weaponShiftCooldown / effectiveShiftCd))
          : 1,
      shiftCooldownRemaining: Math.max(0, p.weaponShiftCooldown),
      speedBuffRemaining: Math.max(0, p.speedBuffTimer),
      shiftChainCount: p.shiftChainCount,
      shiftChainProgress:
        p.shiftChainCount > 0
          ? Math.max(0, Math.min(1, p.shiftChainTimer / SHIFT_CHAIN_WINDOW))
          : 0,
      isShiftAttack: p.isShiftAttack,
      isDashAttack: p.isDashAttack,
      comboStep: p.comboStep,
      comboTimerProgress:
        p.comboStep > 0 ? Math.max(0, Math.min(1, p.comboResetTimer / weapon.comboWindow)) : 0,
      playerState: p.state,
      isInvulnerable: p.invulnerableTimer > 0,
      floorIndex: run.floorIndex,
      isEndless: run.isEndless,
      roomIndex: run.roomIndex,
      totalRooms: run.totalRooms,
      roomNodeTypes: run.roomNodeTypes,
      biomeId: run.biomeId,
      biomeName: run.tutorial ? '수련의 회랑' : biomeCfg.name,
      roomType: run.roomType,
      roomPhase: run.phase,
      squadName: run.squadName,
      waveIndex: run.waveIndex,
      totalWaves: run.totalWaves,
      enemiesRemaining,
      gold: run.gold,
      shardsEarned: run.shardsEarned,
      activeBoons: run.activeBoons,
      boss: bossHud,
      enemies: enemiesHud,
      doors: doorsHud,
      interactPrompt: this.computeInteractPrompt(),
      bannerText: this.bannerText,
      minimap: this.buildMinimapSnapshot(),
      tutorial: run.tutorial
        ? {
            active: run.tutorial.active,
            stage: run.tutorial.stage,
            title: run.tutorial.title,
            subtitle: run.tutorial.subtitle,
            completed: run.tutorial.completed,
            items: run.tutorial.items.map((it) => ({ ...it })),
          }
        : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.input.dispose();
    for (const rig of this.enemyRigs.values()) {
      rig.dispose();
    }
    this.enemyRigs.clear();
    this.vfx.dispose();
    this.envRT.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
