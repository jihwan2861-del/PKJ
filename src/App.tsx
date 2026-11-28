import { useCallback, useEffect, useRef, useState } from 'react';
import { BoonModal } from './components/BoonModal';
import { FloorClearChoiceModal } from './components/FloorClearChoiceModal';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/PauseModal';
import { RunSummaryModal } from './components/RunSummaryModal';
import { SanctuaryModal } from './components/SanctuaryModal';
import { TitleScreen } from './components/TitleScreen';
import {
  BIOME_CONFIGS,
  DASH_MAX_CHARGES,
  PLAYER_MAX_HP,
  WEAPON_REGISTRY,
} from './game/constants';
import { GameEngine } from './game/engine';
import {
  loadMetaSave,
  markTutorialCompleted,
  purchaseMetaUpgrade,
  recordRunCompletion,
  saveMetaSave,
} from './game/meta';
import {
  type BoonId,
  type BoonOffer,
  type DamageNumberItem,
  type GameScreenState,
  type HudSnapshot,
  type MetaSaveData,
  type MetaUpgradeId,
  PlayerState,
  type RunSummary,
  type WorldOverlayFrame,
} from './game/types';

function createInitialHud(): HudSnapshot {
  return {
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    trailHp: PLAYER_MAX_HP,
    hurtFlashing: false,
    deathDefiancesLeft: 0,
    maxDeathDefiances: 0,
    dashCharges: DASH_MAX_CHARGES,
    maxDashCharges: DASH_MAX_CHARGES,
    dashRechargeProgress: 1,
    weaponId: 'sword',
    weaponName: WEAPON_REGISTRY.sword.name,
    shiftCooldownProgress: 1,
    shiftCooldownRemaining: 0,
    speedBuffRemaining: 0,
    shiftChainCount: 0,
    shiftChainProgress: 0,
    isShiftAttack: false,
    isDashAttack: false,
    comboStep: 0,
    comboTimerProgress: 0,
    playerState: PlayerState.Idle,
    isInvulnerable: false,
    floorIndex: 1,
    isEndless: false,
    roomIndex: 1,
    totalRooms: 5,
    roomNodeTypes: ['combat', 'combat', 'elite', 'shop', 'boss'],
    biomeId: 'courtyard',
    biomeName: BIOME_CONFIGS.courtyard.name,
    roomType: 'combat',
    roomPhase: 'fighting',
    squadName: null,
    waveIndex: 0,
    totalWaves: 1,
    enemiesRemaining: 0,
    gold: 0,
    shardsEarned: 0,
    activeBoons: [],
    boss: null,
    enemies: [],
    doors: [],
    interactPrompt: null,
    bannerText: null,
    minimap: {
      playerX: 0.5,
      playerZ: 0.72,
      aimAngle: Math.PI,
      biomeAccent: '#38bdf8',
      doors: [],
      entities: [],
    },
    tutorial: null,
  };
}

export default function App() {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const startInTutorial = params?.get('tutorial') === '1';
  const autostart = params?.get('autostart') === '1' || startInTutorial;
  const startFloorParam = Math.max(1, Math.min(20, Number(params?.get('floor') || 1) || 1));
  const startRoomParam = Math.max(1, Math.min(6, Number(params?.get('room') || 1) || 1));

  const [meta, setMeta] = useState<MetaSaveData>(() => loadMetaSave());
  const metaRef = useRef<MetaSaveData>(meta);
  metaRef.current = meta;

  const [screenState, setScreenState] = useState<GameScreenState>(
    autostart ? 'playing' : 'title',
  );
  const [sanctuaryReturnTo, setSanctuaryReturnTo] = useState<'title' | 'gameover'>('title');
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);
  const [damageNumbers, setDamageNumbers] = useState<DamageNumberItem[]>([]);
  const [boonOffers, setBoonOffers] = useState<BoonOffer[] | null>(null);
  const [floorClearFloor, setFloorClearFloor] = useState<number>(3);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState(false);
  const [attackPulseStep, setAttackPulseStep] = useState(0);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const enemyBarMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const hitFlashOverlayRef = useRef<HTMLDivElement | null>(null);
  const hitFlashTimeoutRef = useRef<number>(0);
  const pulseTimeoutRef = useRef<number>(0);

  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  // Mount Three.js WebGLRenderer and scene exactly once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialScreen: GameScreenState = autostart ? 'playing' : 'title';
    document.body.dataset.state = initialScreen;

    const engine = new GameEngine(
      mountEl,
      initialScreen,
      metaRef.current,
      startFloorParam,
      startRoomParam,
      startInTutorial,
      {
        onScreenStateChange: (next) => {
          document.body.dataset.state = next;
          setScreenState(next);
        },
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onWorldOverlayFrame: (frame: WorldOverlayFrame) => {
          // Imperative 60Hz GPU transform update directly on DOM nodes — zero React re-renders, zero jitter!
          const map = enemyBarMapRef.current;
          for (let i = 0; i < frame.enemies.length; i++) {
            const item = frame.enemies[i];
            const el = map.get(item.id);
            if (!el) continue;
            if (item.visible) {
              el.style.visibility = 'visible';
              el.style.transform = `translate3d(${item.x.toFixed(2)}px, ${item.y.toFixed(2)}px, 0) translate(-50%, -100%)`;
            } else {
              el.style.visibility = 'hidden';
            }
          }
        },
        onDamageNumber: (item) => {
          setDamageNumbers((prev) => [...prev.slice(-14), item]);
          window.setTimeout(() => {
            setDamageNumbers((prev) => prev.filter((n) => n.id !== item.id));
          }, 760);
        },
        onMuteChange: (isMuted) => {
          setMuted(isMuted);
        },
        onPointerMove: (clientX, clientY) => {
          if (cursorRef.current) {
            cursorRef.current.style.transform = `translate3d(${clientX}px, ${clientY}px, 0)`;
          }
        },
        onAttackPulse: (step) => {
          setAttackPulseStep(step);
          window.clearTimeout(pulseTimeoutRef.current);
          pulseTimeoutRef.current = window.setTimeout(() => setAttackPulseStep(0), 130);
        },
        onHitFlash: (intensity, colorCss) => {
          const el = hitFlashOverlayRef.current;
          if (!el) return;
          el.style.background = `radial-gradient(circle at 50% 50%, rgba(255,255,255,${(intensity * 0.55).toFixed(3)}) 0%, ${colorCss} 100%)`;
          el.style.opacity = intensity.toFixed(3);
          window.clearTimeout(hitFlashTimeoutRef.current);
          hitFlashTimeoutRef.current = window.setTimeout(() => {
            if (hitFlashOverlayRef.current) {
              hitFlashOverlayRef.current.style.opacity = '0';
            }
          }, 90);
        },
        onBoonOffers: (offers) => {
          setBoonOffers(offers);
        },
        onFloorClearChoice: (floorIndex) => {
          setFloorClearFloor(floorIndex);
        },
        onTutorialComplete: () => {
          const { next: updatedMeta } = markTutorialCompleted(metaRef.current);
          saveMetaSave(updatedMeta);
          setMeta(updatedMeta);
          engineRef.current?.setMeta(updatedMeta);
        },
        onRunComplete: (summary) => {
          setRunSummary(summary);
          const updatedMeta = recordRunCompletion(metaRef.current, summary);
          saveMetaSave(updatedMeta);
          setMeta(updatedMeta);
          engineRef.current?.setMeta(updatedMeta);
        },
      },
    );

    engineRef.current = engine;

    return () => {
      window.clearTimeout(pulseTimeoutRef.current);
      window.clearTimeout(hitFlashTimeoutRef.current);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = useCallback(() => {
    setDamageNumbers([]);
    setRunSummary(null);
    engineRef.current?.startGame(metaRef.current, 1, 1);
  }, []);

  const handleStartTutorial = useCallback(() => {
    setDamageNumbers([]);
    setRunSummary(null);
    engineRef.current?.startTutorial(metaRef.current);
  }, []);

  const handleAdvanceTutorial = useCallback(() => {
    engineRef.current?.advanceTutorialStage();
  }, []);

  const handleFinishVictory = useCallback(() => {
    engineRef.current?.finishRunVictory();
  }, []);

  const handleContinueEndless = useCallback(() => {
    engineRef.current?.continueToEndlessMode();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resume();
  }, []);

  const handleRestart = useCallback(() => {
    setDamageNumbers([]);
    setRunSummary(null);
    engineRef.current?.restart(metaRef.current);
  }, []);

  const handleTitle = useCallback(() => {
    setDamageNumbers([]);
    setRunSummary(null);
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleSelectBoon = useCallback((boonId: BoonId) => {
    engineRef.current?.selectBoon(boonId);
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.interactNearest();
  }, []);

  const handleEnterDoor = useCallback((doorIndex: 0 | 1) => {
    engineRef.current?.enterDoor(doorIndex);
  }, []);

  const handleOpenSanctuaryFromTitle = useCallback(() => {
    setSanctuaryReturnTo('title');
    engineRef.current?.openSanctuary();
  }, []);

  const handleOpenSanctuaryFromSummary = useCallback(() => {
    setSanctuaryReturnTo('gameover');
    engineRef.current?.openSanctuary();
  }, []);

  const handleCloseSanctuary = useCallback(() => {
    engineRef.current?.closeSanctuary(sanctuaryReturnTo);
  }, [sanctuaryReturnTo]);

  const handlePurchaseMeta = useCallback((id: MetaUpgradeId) => {
    const res = purchaseMetaUpgrade(metaRef.current, id);
    if (res.purchased) {
      saveMetaSave(res.next);
      setMeta(res.next);
      engineRef.current?.setMeta(res.next);
    }
  }, []);

  const showHud =
    screenState === 'playing' ||
    screenState === 'paused' ||
    screenState === 'boon_select' ||
    screenState === 'floor_clear_choice';

  return (
    <main className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL Canvas Container — never re-mounted by HUD/Modal state updates */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="w-full h-full"
      />

      {screenState === 'title' && (
        <TitleScreen
          totalShards={meta.shards}
          bestFloorReached={meta.bestFloorReached}
          tutorialCompleted={meta.tutorialCompleted}
          onStart={handleStart}
          onStartTutorial={handleStartTutorial}
          onOpenSanctuary={handleOpenSanctuaryFromTitle}
        />
      )}

      {showHud && (
        <GameHud
          hud={hud}
          damageNumbers={damageNumbers}
          muted={muted}
          cursorRef={cursorRef}
          enemyBarMapRef={enemyBarMapRef}
          hitFlashOverlayRef={hitFlashOverlayRef}
          attackPulseStep={attackPulseStep}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onInteract={handleInteract}
          onEnterDoor={handleEnterDoor}
          onAdvanceTutorial={handleAdvanceTutorial}
          onStartDungeonFromTutorial={handleStart}
        />
      )}

      {screenState === 'boon_select' && boonOffers && (
        <BoonModal offers={boonOffers} onSelect={handleSelectBoon} />
      )}

      {screenState === 'floor_clear_choice' && (
        <FloorClearChoiceModal
          floorIndex={floorClearFloor}
          shardsEarned={hud.shardsEarned}
          onFinishVictory={handleFinishVictory}
          onContinueEndless={handleContinueEndless}
        />
      )}

      {screenState === 'sanctuary' && (
        <SanctuaryModal
          meta={meta}
          onPurchase={handlePurchaseMeta}
          onClose={handleCloseSanctuary}
        />
      )}

      {screenState === 'gameover' && runSummary && (
        <RunSummaryModal
          summary={runSummary}
          totalShards={meta.shards}
          onRetry={handleRestart}
          onOpenSanctuary={handleOpenSanctuaryFromSummary}
          onTitle={handleTitle}
        />
      )}

      {screenState === 'paused' && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleRestart}
          onTitle={handleTitle}
        />
      )}
    </main>
  );
}
