import { useState, type RefObject } from 'react';
import { WEAPON_REGISTRY } from '../game/constants';
import { cycleWeaponId } from '../game/math';
import type { DamageNumberItem, HudSnapshot, RoomType, WeaponId } from '../game/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  damageNumbers: DamageNumberItem[];
  muted: boolean;
  cursorRef: RefObject<HTMLDivElement | null>;
  enemyBarMapRef: RefObject<Map<string, HTMLDivElement>>;
  hitFlashOverlayRef: RefObject<HTMLDivElement | null>;
  attackPulseStep: number;
  onToggleMute: () => void;
  onPause: () => void;
  onInteract: () => void;
  onEnterDoor: (doorIndex: 0 | 1) => void;
  onAdvanceTutorial: () => void;
  onStartDungeonFromTutorial: () => void;
}

const WEAPON_THEME: Record<
  WeaponId,
  {
    border: string;
    activeBg: string;
    passedBg: string;
    text: string;
    reticle: string;
    glow: string;
    bar: string;
    finisherLabel: string;
  }
> = {
  sword: {
    border: '#38bdf8',
    activeBg: 'bg-[#0284c7] border-[#7dd3fc] text-white shadow-[0_0_10px_rgba(56,189,248,0.65)]',
    passedBg: 'bg-[#0c4a6e]/80 border-[#38bdf8]/60 text-sky-200',
    text: 'text-sky-300',
    reticle: '#38bdf8',
    glow: 'rgba(14,165,233,0.65)',
    bar: 'bg-sky-400',
    finisherLabel: 'III 검기',
  },
  daggers: {
    border: '#34d399',
    activeBg: 'bg-[#059669] border-[#6ee7b7] text-white shadow-[0_0_10px_rgba(16,185,129,0.65)]',
    passedBg: 'bg-[#064e3b]/80 border-[#34d399]/60 text-emerald-200',
    text: 'text-emerald-300',
    reticle: '#34d399',
    glow: 'rgba(16,185,129,0.65)',
    bar: 'bg-emerald-400',
    finisherLabel: 'III 관통X',
  },
  hammer: {
    border: '#fbbf24',
    activeBg: 'bg-[#d97706] border-[#fde68a] text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.75)]',
    passedBg: 'bg-[#78350f]/80 border-[#fbbf24]/60 text-amber-200',
    text: 'text-amber-300',
    reticle: '#fbbf24',
    glow: 'rgba(245,158,11,0.72)',
    bar: 'bg-amber-400',
    finisherLabel: 'III 분쇄',
  },
};

function getRoomNodeLabel(type: RoomType, idx: number): string {
  if (type === 'elite') return 'E';
  if (type === 'shop') return 'S';
  if (type === 'boss') return 'B';
  return String(idx + 1);
}

function WeaponIcon({ weaponId, className = 'w-9 h-9' }: { weaponId: WeaponId; className?: string }) {
  if (weaponId === 'daggers') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="hudDaggerGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ecfdf5" />
            <stop offset="50%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
        </defs>
        <polygon points="8,7 19,16 26,24 22,28 14,20" fill="url(#hudDaggerGrad)" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="23" y1="26" x2="29" y2="32" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
        <line x1="20" y1="29" x2="27" y2="22" stroke="#f5b841" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="32,7 26,20 18,28 14,24 21,16" fill="url(#hudDaggerGrad)" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="17" y1="26" x2="11" y2="32" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
        <line x1="13" y1="22" x2="20" y2="29" stroke="#f5b841" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (weaponId === 'hammer') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="hudHammerGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <line x1="8" y1="33" x2="25" y2="16" stroke="#9a6434" strokeWidth="3.8" strokeLinecap="round" />
        <circle cx="7.5" cy="33.5" r="2.4" fill="#f5b841" stroke="#0f172a" strokeWidth="1.1" />
        <polygon points="15,11 26,5 35,14 29,25 18,22" fill="url(#hudHammerGrad)" stroke="#0f172a" strokeWidth="1.6" />
        <polygon points="20,13 26,9 31,14 27,20" fill="#fef08a" opacity="0.72" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hudBlade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0f9ff" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <polygon points="33,6 28,17 17,28 12,23 23,12" fill="url(#hudBlade)" stroke="#0f172a" strokeWidth="1.5" />
      <line x1="29" y1="10" x2="16" y2="23" stroke="#ffffff" strokeWidth="1.4" opacity="0.85" />
      <polygon points="10,19 21,30 18.5,32.5 7.5,21.5" fill="#f5b841" stroke="#0f172a" strokeWidth="1.2" />
      <line x1="12" y1="28" x2="7.5" y2="32.5" stroke="#8b5a34" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="6.5" cy="33.5" r="2.5" fill="#f5b841" stroke="#0f172a" strokeWidth="1" />
    </svg>
  );
}

export function GameHud({
  hud,
  damageNumbers,
  muted,
  cursorRef,
  enemyBarMapRef,
  hitFlashOverlayRef,
  attackPulseStep,
  onToggleMute,
  onPause,
  onInteract,
  onEnterDoor,
  onAdvanceTutorial,
  onStartDungeonFromTutorial,
}: GameHudProps) {
  const [showControlsHelp, setShowControlsHelp] = useState(false);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpTrailPct = Math.max(
    hpPct,
    Math.min(100, (hud.trailHp / Math.max(1, hud.maxHp)) * 100),
  );
  const activeWeapon = WEAPON_REGISTRY[hud.weaponId];
  const prevWeapon = WEAPON_REGISTRY[cycleWeaponId(hud.weaponId, -1)];
  const nextWeapon = WEAPON_REGISTRY[cycleWeaponId(hud.weaponId, 1)];
  const theme = WEAPON_THEME[hud.weaponId];
  const lowHp = hpPct <= 28;

  const minimapHeader = hud.tutorial?.active
    ? `튜토리얼 ${hud.tutorial.stage}/3`
    : hud.isEndless
      ? `${hud.floorIndex}층 심층 · ${hud.roomIndex}/${hud.totalRooms}`
      : `${hud.floorIndex}층 · ${hud.roomIndex}/${hud.totalRooms}방`;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* 0. SUBTLE HURT / LOW-HP EDGE VIGNETTE & IMPERATIVE IMPACT HIT FLASH */}
      <div
        ref={hitFlashOverlayRef}
        data-testid="hit-flash-overlay"
        className="fixed inset-0 pointer-events-none transition-opacity duration-100 opacity-0"
      />
      {(hud.hurtFlashing || lowHp) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            boxShadow: hud.hurtFlashing
              ? 'inset 0 0 110px rgba(225, 29, 72, 0.55)'
              : 'inset 0 0 85px rgba(190, 18, 60, 0.30)',
          }}
        />
      )}

      {/* 1. WORLD-PROJECTED TWIN NORTH DOOR SIGNPOSTS */}
      {hud.doors.map((door) => {
        if (!door.visible) return null;
        return (
          <div
            key={`door-badge-${door.index}`}
            data-testid={`door-badge-${door.index}`}
            className="absolute -translate-x-1/2 -translate-y-full"
            style={{
              left: `${door.screenX}px`,
              top: `${door.screenY}px`,
            }}
          >
            <button
              type="button"
              onClick={() => onEnterDoor(door.index)}
              className="pointer-events-auto flex flex-col items-center px-3 py-1.5 rounded-lg bg-[#0d1626]/92 border-2 shadow-[0_6px_18px_rgba(0,0,0,0.5)] cursor-pointer hover:scale-105 transition-transform"
              style={{ borderColor: door.accentColor }}
            >
              <span className="text-[10px] font-hud-mono font-bold text-amber-200 tracking-wider leading-none">
                {door.isNear ? '[F] 진입' : door.isFloorPortal ? '다음 층 차원문' : '출구 개방'}
              </span>
              <span className="text-xs font-bold text-white whitespace-nowrap mt-0.5">
                {door.rewardLabel}
              </span>
            </button>
          </div>
        );
      })}

      {/* 2. ZERO-JITTER 60Hz WORLD-PROJECTED ENEMY & ELITE HEALTH + ARMOR BARS */}
      {hud.enemies.map((e) => {
        const pct = Math.max(0, Math.min(100, (e.hp / Math.max(1, e.maxHp)) * 100));
        const trailPct = Math.max(
          pct,
          Math.min(100, (e.trailHp / Math.max(1, e.maxHp)) * 100),
        );
        const armorPct =
          e.maxArmor > 0 ? Math.max(0, Math.min(100, (e.armor / e.maxArmor) * 100)) : 0;

        return (
          <div
            key={e.id}
            ref={(el) => {
              const map = enemyBarMapRef.current;
              if (!map) return;
              if (el) {
                map.set(e.id, el);
              } else {
                map.delete(e.id);
              }
            }}
            data-testid={`enemy-hp-${e.id}`}
            data-hp={e.hp}
            data-trail-hp={e.trailHp}
            className="absolute top-0 left-0 will-change-transform"
            style={{
              transform: `translate3d(${e.screenX.toFixed(2)}px, ${e.screenY.toFixed(2)}px, 0) translate(-50%, -100%)`,
              visibility: e.visible ? 'visible' : 'hidden',
            }}
          >
            <div className="flex flex-col items-center gap-0.5">
              {e.isElite && (
                <span className="text-[10px] font-bold text-amber-300 hud-text-outline whitespace-nowrap">
                  ★ {e.name}
                </span>
              )}
              {e.isWindup && (
                <span className="text-[10px] font-hud-mono font-extrabold text-amber-300 hud-text-outline leading-none">
                  !
                </span>
              )}
              <div
                className={`${e.isElite ? 'w-[104px]' : 'w-[68px]'} h-2.5 rounded-xs p-[1.5px] bg-[#141d2b]/92 border transition-transform duration-75 ${
                  e.hitFlashing
                    ? 'border-white scale-105 shadow-[0_0_10px_rgba(255,255,255,0.85)]'
                    : e.isElite
                      ? 'border-amber-400/80 shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                      : 'border-slate-500/70 shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                }`}
              >
                <div className="relative w-full h-full bg-slate-950/85 overflow-hidden">
                  {/* Delayed HP damage trail (ghost afterimage) */}
                  <div
                    data-testid={`enemy-hp-trail-${e.id}`}
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#f59e0b] via-[#fde047] to-[#fef9c3]"
                    style={{ width: `${trailPct}%` }}
                  />
                  {/* Instant actual HP fill */}
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      e.hitFlashing
                        ? 'bg-white'
                        : 'bg-gradient-to-r from-[#dc2626] to-[#f97316]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              {e.armor > 0 && (
                <div
                  className={`${e.isElite ? 'w-[104px]' : 'w-[68px]'} h-1.5 rounded-xs bg-slate-950/90 border border-amber-300/60 overflow-hidden`}
                >
                  <div className="h-full bg-amber-400" style={{ width: `${armorPct}%` }} />
                </div>
              )}
              {(e.isShredded || e.isElite || e.defense >= 18) && (
                <span
                  className={`font-hud-mono text-[9px] font-bold px-1 rounded leading-tight tabular-nums whitespace-nowrap ${
                    e.isShredded
                      ? 'bg-amber-950/90 text-amber-300 border border-amber-400/70'
                      : 'bg-slate-950/82 text-slate-300'
                  }`}
                >
                  {e.isShredded
                    ? `파쇄 방${Math.round(e.defense * 0.75)}·마${Math.round(e.magicResist * 0.75)}`
                    : `방${e.defense}·마${e.magicResist}`}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {/* 3. CLICKABLE WORLD-PROJECTED [F] INTERACT PROMPT */}
      {hud.interactPrompt && (
        <div
          className="absolute -translate-x-1/2 -translate-y-full z-20"
          style={{
            left: `${hud.interactPrompt.screenX}px`,
            top: `${hud.interactPrompt.screenY}px`,
          }}
        >
          <button
            type="button"
            data-testid="interact-prompt-btn"
            onClick={onInteract}
            className={`pointer-events-auto flex flex-col items-center px-3.5 py-2 rounded-lg bg-[#0d1626]/95 border-2 shadow-[0_8px_22px_rgba(0,0,0,0.55)] cursor-pointer transition-transform hover:scale-105 ${
              hud.interactPrompt.canAfford === false
                ? 'border-rose-500/70'
                : 'border-amber-300/90'
            }`}
          >
            <span className="text-xs font-bold text-white whitespace-nowrap">
              {hud.interactPrompt.label}
            </span>
            {hud.interactPrompt.sublabel && (
              <span
                className={`text-[11px] font-semibold whitespace-nowrap mt-0.5 ${
                  hud.interactPrompt.canAfford === false ? 'text-rose-300' : 'text-amber-300'
                }`}
              >
                {hud.interactPrompt.sublabel}
              </span>
            )}
          </button>
        </div>
      )}

      {/* 4. FLOATING DAMAGE NUMBERS */}
      {damageNumbers.map((item) => {
        const dmgTheme = WEAPON_THEME[item.weaponId];
        return (
          <div
            key={item.id}
            className="absolute animate-dmg-pop flex flex-col items-center leading-none"
            style={{
              left: `${item.screenX}px`,
              top: `${item.screenY}px`,
            }}
          >
            {item.isShiftStrike && !item.isPlayerDamage && (
              <span
                className="font-hud-mono text-[10px] font-extrabold tracking-widest uppercase px-1 rounded bg-[#0f172a]/90 border mb-0.5"
                style={{ color: dmgTheme.reticle, borderColor: dmgTheme.border }}
              >
                {item.isLightning ? 'BOLT' : 'SHIFT'}
              </span>
            )}
            <span
              className={`font-hud-mono font-extrabold tabular-nums ${
                item.isPlayerDamage
                  ? 'text-[24px] text-rose-400'
                  : item.isCrit
                    ? 'text-[31px] text-amber-300'
                    : item.isShiftStrike
                      ? 'text-[29px] text-white'
                      : item.isFinisher
                        ? 'text-[26px] text-[#fef08a]'
                        : 'text-[21px] text-[#f8fafc]'
              }`}
              style={{
                textShadow: item.isPlayerDamage
                  ? '0 2px 0 #450a0a, 0 0 10px rgba(244,63,94,0.75)'
                  : item.isCrit
                    ? '0 2px 0 #78350f, 0 0 14px rgba(251,191,36,0.8)'
                    : `0 2px 0 #0f172a, 0 0 8px ${dmgTheme.glow}`,
              }}
            >
              {item.isPlayerDamage ? `-${item.value}` : item.value}
              {item.isCrit ? '!' : ''}
            </span>
          </div>
        );
      })}

      {/* 5. TOP-CENTER: BOSS HEALTH BAR OR MULTI-FLOOR ROOM PROGRESS TRACK */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {hud.boss ? (
          <div
            data-testid="boss-hp-bar"
            className="w-[440px] sm:w-[560px] px-4 py-2.5 rounded-xl bg-[#111622]/94 border-2 border-amber-400/75 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center justify-between gap-3 mb-1.5">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-display text-sm sm:text-base font-bold text-amber-200 tracking-wide whitespace-nowrap shrink-0">
                  {hud.boss.name}
                </span>
                <span className="text-[11px] font-semibold text-orange-300 whitespace-nowrap truncate">
                  {hud.boss.subtitle}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  data-testid="boss-resist-badge"
                  className={`font-hud-mono text-[10px] font-bold px-1.5 py-0.5 rounded border tabular-nums whitespace-nowrap ${
                    hud.boss.isShredded
                      ? 'bg-amber-950/90 border-amber-400 text-amber-300'
                      : 'bg-slate-900/90 border-slate-600/80 text-slate-200'
                  }`}
                >
                  {hud.boss.isShredded
                    ? `파쇄! 방 ${Math.round(hud.boss.defense * 0.75)} · 마 ${Math.round(hud.boss.magicResist * 0.75)}`
                    : `방 ${hud.boss.defense} · 마 ${hud.boss.magicResist}`}
                </span>
                <span className="font-hud-mono text-xs font-bold text-white tabular-nums whitespace-nowrap">
                  {hud.boss.hp} / {hud.boss.maxHp}
                </span>
              </div>
            </div>
            <div
              className={`relative h-3.5 w-full rounded-xs bg-[#090d14] border overflow-hidden transition-transform duration-75 ${
                hud.boss.hitFlashing
                  ? 'border-white scale-[1.01] shadow-[0_0_12px_rgba(255,255,255,0.75)]'
                  : 'border-amber-500/50'
              }`}
            >
              {/* Boss delayed HP damage trail (ghost afterimage) */}
              <div
                data-testid="boss-hp-trail"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#fbbf24] via-[#fef08a] to-[#ffffff]"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (Math.max(hud.boss.hp, hud.boss.trailHp) / Math.max(1, hud.boss.maxHp)) * 100),
                  )}%`,
                }}
              />
              {/* Boss instant actual HP fill */}
              <div
                className={`relative h-full transition-[width] duration-75 ${
                  hud.boss.hitFlashing
                    ? 'bg-white'
                    : hud.boss.phase === 2
                      ? 'bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#facc15]'
                      : 'bg-gradient-to-r from-[#b91c1c] via-[#ea580c] to-[#f59e0b]'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))}%` }}
              />
              <div className="absolute inset-y-0 left-1/2 w-[2px] bg-white/80" />
            </div>
          </div>
        ) : hud.tutorial?.active ? (
          <div
            data-testid="tutorial-header-bar"
            className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#111b2a]/92 border border-sky-400/60 shadow-[0_6px_20px_rgba(12,20,34,0.45)]"
          >
            <span className="font-hud-mono text-xs font-extrabold text-sky-300 tracking-wider">
              TRAINING {hud.tutorial.stage} / 3
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-xs font-bold text-white">
              {hud.tutorial.title.replace(/^튜토리얼 \d\/3 · /, '')}
            </span>
          </div>
        ) : (
          <div
            data-testid="room-progress-bar"
            data-floor={hud.floorIndex}
            data-room={hud.roomIndex}
            data-biome={hud.biomeId}
            className="flex flex-col items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111b2a]/90 border border-[#d4af68]/50 shadow-[0_6px_20px_rgba(12,20,34,0.4)]"
          >
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide">
              <span className="font-hud-mono text-sky-300 tabular-nums">
                {hud.floorIndex}층{hud.isEndless ? ' 심층' : ''}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-amber-200">{hud.biomeName}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-hud-mono text-white tabular-nums">
                {hud.roomIndex} / {hud.totalRooms}방
              </span>
              {hud.roomType !== 'shop' && hud.roomPhase === 'fighting' && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-rose-300 tabular-nums">적 {hud.enemiesRemaining}</span>
                </>
              )}
              {hud.roomType === 'shop' && (
                <>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className="text-amber-300">상점 휴식</span>
                </>
              )}
            </div>

            {/* Dynamic Floor Room Node Track */}
            <div className="flex items-center gap-1">
              {hud.roomNodeTypes.map((nodeType, idx) => {
                const roomNum = idx + 1;
                const isDone = roomNum < hud.roomIndex;
                const isCurrent = roomNum === hud.roomIndex;
                return (
                  <div key={roomNum} className="flex items-center gap-1">
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center font-hud-mono text-[10px] font-bold border ${
                        isCurrent
                          ? 'bg-amber-400 border-amber-200 text-slate-950'
                          : isDone
                            ? 'bg-sky-700/85 border-sky-400/70 text-sky-100'
                            : 'bg-[#0a1220] border-slate-700 text-slate-500'
                      }`}
                    >
                      {getRoomNodeLabel(nodeType, idx)}
                    </div>
                    {idx < hud.roomNodeTypes.length - 1 && (
                      <div className={`w-2.5 h-0.5 ${isDone ? 'bg-sky-400/80' : 'bg-slate-700'}`} />
                    )}
                  </div>
                );
              })}
            </div>

            {hud.squadName && hud.roomPhase === 'fighting' && (
              <div className="text-[10px] font-semibold text-slate-300 tracking-wide leading-none">
                적 편성: <span className="text-amber-200">{hud.squadName}</span>
              </div>
            )}
          </div>
        )}

        {/* Transient Room / Phase Announcement Banner */}
        {hud.bannerText && !hud.tutorial?.active && (
          <div className="px-4 py-1.5 rounded-lg bg-[#0c1422]/92 border border-amber-300/60 text-xs sm:text-sm font-bold text-amber-100 tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
            {hud.bannerText}
          </div>
        )}
      </div>

      {/* 6. TOP-LEFT CLUSTER: PLAYER HP, DEATH DEFIANCE, DASH CHARGES, RESOURCES & TUTORIAL CHECKLIST */}
      <div className="absolute top-4 left-5 flex flex-col gap-2">
        <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#111b2a]/90 border border-[#d4af68]/50 shadow-[0_6px_20px_rgba(12,20,34,0.35)]">
          <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0" aria-hidden="true">
            <path
              d="M14 2.5 L24 7.2 V14.6 C24 20.4 19.6 24.4 14 26.2 C8.4 24.4 4 20.4 4 14.6 V7.2 Z"
              fill="#1e293b"
              stroke="#e6c072"
              strokeWidth="2"
            />
            <path
              d="M14 6.5 L20.4 9.5 V14.5 C20.4 18.4 17.6 21.1 14 22.5 C10.4 21.1 7.6 18.4 7.6 14.5 V9.5 Z"
              fill="#e11d48"
            />
            <path d="M14 8.2 L18.5 10.4 V13.5 H14 Z" fill="#fda4af" opacity="0.55" />
          </svg>

          <div className="flex flex-col gap-1 min-w-[186px]">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-[0.14em] text-amber-200/90 uppercase">
                  HP
                </span>
                {hud.maxDeathDefiances > 0 && (
                  <div className="flex items-center gap-1" title="죽음 저항">
                    {Array.from({ length: hud.maxDeathDefiances }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`inline-block w-2.5 h-2.5 rotate-45 border ${
                          idx < hud.deathDefiancesLeft
                            ? 'bg-amber-400 border-amber-100'
                            : 'bg-slate-800 border-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
              <span
                data-testid="player-hp-value"
                className="font-hud-mono text-sm font-bold text-white leading-none tabular-nums"
              >
                {hud.hp} <span className="text-slate-400 font-medium">/ {hud.maxHp}</span>
              </span>
            </div>

            <div
              className={`relative h-3.5 w-full rounded-xs bg-[#090f19] border overflow-hidden transition-transform duration-75 ${
                hud.hurtFlashing
                  ? 'border-white scale-[1.02] shadow-[0_0_10px_rgba(255,255,255,0.75)]'
                  : 'border-slate-600/70'
              }`}
            >
              {/* Player delayed HP damage trail (ghost afterimage) */}
              <div
                data-testid="player-hp-trail"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#f59e0b] via-[#fde68a] to-[#ffffff]"
                style={{ width: `${hpTrailPct}%` }}
              />
              {/* Player instant actual HP fill */}
              <div
                className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
                  hud.hurtFlashing
                    ? 'bg-white'
                    : 'bg-gradient-to-r from-[#be123c] via-[#e11d48] to-[#fb7185]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
              <div className="absolute inset-x-0 top-0 h-[40%] bg-white/15" />
            </div>
          </div>
        </div>

        {/* Dash Charges + Timed Plate Gale Speed Buff */}
        <div className="flex items-center gap-2 pl-0.5 flex-wrap">
          <span className="text-[10px] font-bold tracking-[0.12em] text-slate-900 uppercase bg-amber-100/92 border border-amber-500/40 px-1.5 py-0.5 rounded shadow-sm">
            DASH
          </span>
          <div className="flex items-center gap-1.5" data-testid="dash-charges" data-charges={hud.dashCharges}>
            {Array.from({ length: hud.maxDashCharges }).map((_, idx) => {
              const isFull = idx < hud.dashCharges;
              const isRecharging = idx === hud.dashCharges;
              const fillPct = isFull
                ? 100
                : isRecharging
                  ? Math.round(hud.dashRechargeProgress * 100)
                  : 0;

              return (
                <div
                  key={idx}
                  className={`relative w-[62px] h-3.5 rounded-xs overflow-hidden border ${
                    isFull
                      ? 'bg-[#0b192c]/92 border-[#7dd3fc]'
                      : 'bg-[#0f172a]/80 border-slate-500/60'
                  }`}
                >
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      isFull ? 'bg-gradient-to-r from-[#0284c7] to-[#38bdf8]' : 'bg-[#38bdf8]/45'
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          {hud.speedBuffRemaining > 0.05 && (
            <span
              data-testid="speed-buff-badge"
              className="font-hud-mono text-[10px] font-extrabold text-emerald-200 bg-emerald-950/92 border border-emerald-400/80 px-2 py-0.5 rounded tabular-nums shadow-sm"
            >
              질풍 가속 {hud.speedBuffRemaining.toFixed(1)}s
            </span>
          )}
        </div>

        {/* Run Resources (hidden in tutorial to keep focus clean) */}
        {!hud.tutorial?.active && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#111b2a]/88 border border-slate-700/80 text-xs font-bold tabular-nums w-fit">
            <span data-testid="hud-gold" className="text-amber-300">
              골드 {hud.gold}G
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span data-testid="hud-shards" className="text-violet-300">
              영혼석 +{hud.shardsEarned}
            </span>
          </div>
        )}

        {/* Active Boons Strip */}
        {!hud.tutorial?.active && hud.activeBoons.length > 0 && (
          <div className="flex flex-col gap-1 mt-1 max-w-[220px]" data-testid="active-boons-strip">
            {hud.activeBoons.map((b, idx) => (
              <div
                key={`${b.id}-${idx}`}
                className="flex items-center gap-2 px-2.5 py-1 rounded bg-[#0e1726]/88 border-l-2 text-[11px] font-semibold text-slate-100"
                style={{ borderLeftColor: b.accentColor }}
              >
                <span className="truncate">{b.name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Interactive 3-Stage Tutorial Checklist Card */}
        {hud.tutorial?.active && (
          <div
            data-testid="tutorial-checklist"
            className="pointer-events-auto mt-1 w-[288px] p-3.5 rounded-xl bg-[#0d1626]/92 border border-sky-400/65 shadow-[0_10px_28px_rgba(8,14,26,0.55)]"
          >
            <div className="text-xs font-bold text-sky-300">{hud.tutorial.title}</div>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              {hud.tutorial.subtitle}
            </p>

            <div className="flex flex-col gap-1.5 mt-3">
              {hud.tutorial.items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                    item.done
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'
                      : 'bg-[#09111f] border-slate-700/80 text-slate-100'
                  }`}
                >
                  <span className="font-hud-mono font-bold mt-0.5 shrink-0">
                    {item.done ? '✓' : '○'}
                  </span>
                  <span className={item.done ? 'line-through opacity-85' : 'font-medium'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 mt-3.5">
              {hud.tutorial.completed ? (
                <button
                  type="button"
                  data-testid="tutorial-enter-dungeon-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStartDungeonFromTutorial();
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] border border-sky-300/80 text-white text-xs font-bold cursor-pointer"
                >
                  수련 완료! 실전 던전 입장 →
                </button>
              ) : (
                <>
                  {hud.tutorial.stage < 3 && (
                    <button
                      type="button"
                      data-testid="tutorial-next-stage-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onAdvanceTutorial();
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-[11px] font-bold cursor-pointer"
                    >
                      다음 단계
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="tutorial-skip-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onStartDungeonFromTutorial();
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0284c7]/90 hover:bg-[#0369a1] border border-sky-300/60 text-white text-[11px] font-bold cursor-pointer"
                  >
                    실전 바로 입장
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 7. TOP-RIGHT CLUSTER: LIVE TACTICAL MINIMAP + COMPACT UTILITY ROW */}
      <div className="absolute top-4 right-5 flex flex-col items-end gap-2">
        <Minimap minimap={hud.minimap} headerLabel={minimapHeader} />

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="조작법 보기"
            title="조작법 보기"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowControlsHelp((prev) => !prev);
            }}
            className={`w-8 h-8 rounded-lg border text-xs font-hud-mono font-bold flex items-center justify-center transition-colors cursor-pointer ${
              showControlsHelp
                ? 'bg-sky-700 border-sky-300 text-white'
                : 'bg-[#111b2a]/90 hover:bg-[#1e2d44] border-[#d4af68]/45 text-amber-200'
            }`}
          >
            ?
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? '소리 켜기 (M)' : '음소거 (M)'}
            title={muted ? '소리 켜기 (M)' : '음소거 (M)'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 rounded-lg bg-[#111b2a]/90 hover:bg-[#1e2d44] border border-[#d4af68]/45 text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="일시정지 (Esc)"
            title="일시정지 (Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 rounded-lg bg-[#111b2a]/90 hover:bg-[#1e2d44] border border-[#d4af68]/45 text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>

        {/* Collapsible Controls Reference */}
        {showControlsHelp && (
          <div className="px-3 py-2.5 rounded-lg bg-[#0d1626]/94 border border-[#d4af68]/50 shadow-[0_8px_22px_rgba(8,14,26,0.5)] text-[11px] text-slate-100">
            <div className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1 items-center">
              <kbd className="font-hud-mono font-bold text-sky-300 text-right">WASD</kbd>
              <span className="text-slate-200 whitespace-nowrap">이동</span>
              <kbd className="font-hud-mono font-bold text-sky-300 text-right">좌클릭</kbd>
              <span className="text-slate-200 whitespace-nowrap">3단 공격 (III 특수기)</span>
              <kbd className="font-hud-mono font-bold text-sky-300 text-right">우클릭 / Space</kbd>
              <span className="text-slate-200 whitespace-nowrap">회피 대시 (+ 좌클릭 대시 공격)</span>
              <kbd className="font-hud-mono font-bold text-amber-300 text-right">Q / E</kbd>
              <span className="text-slate-200 whitespace-nowrap">무기 전환 · 시프트 캔슬</span>
              <kbd className="font-hud-mono font-bold text-emerald-300 text-right">F</kbd>
              <span className="text-slate-200 whitespace-nowrap">보상 · 상점 · 출구</span>
            </div>
          </div>
        )}
      </div>

      {/* 8. BOTTOM-CENTER CLUSTER: 3-SLOT WEAPON SHIFT BAR + COMBO INDICATOR */}
      <div
        className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-end gap-2.5"
        data-testid="weapon-bar"
        data-weapon={hud.weaponId}
        data-shift-chain={hud.shiftChainCount}
      >
        <div
          data-testid="shift-slot-q"
          className={`relative overflow-hidden flex flex-col items-center gap-1 px-2.5 py-2 rounded-lg bg-[#111b2a]/84 border shadow-[0_6px_16px_rgba(10,18,32,0.34)] transition-opacity duration-150 ${
            hud.shiftCooldownRemaining > 0.04
              ? 'border-slate-700/80 opacity-80'
              : 'border-slate-500/65 opacity-95'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <kbd className="font-hud-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 border border-slate-500/60 text-amber-200 leading-none">
              Q
            </kbd>
            <WeaponIcon weaponId={prevWeapon.id} className="w-6 h-6" />
          </div>
          <span className="text-[10px] font-semibold text-slate-300 whitespace-nowrap leading-none">
            {prevWeapon.shortName}
          </span>
          {hud.shiftCooldownRemaining > 0.04 && (
            <>
              <div
                className="absolute inset-x-0 bottom-0 bg-[#070d18]/78 pointer-events-none"
                style={{ height: `${Math.round((1 - hud.shiftCooldownProgress) * 100)}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span
                  data-testid="shift-cooldown-text"
                  className="font-hud-mono text-xs font-extrabold text-amber-300 tabular-nums px-1.5 py-0.5 rounded bg-[#09111f]/90 border border-amber-400/50"
                >
                  {hud.shiftCooldownRemaining.toFixed(1)}s
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-1 bg-slate-800">
                <div
                  className="h-full bg-amber-300"
                  style={{ width: `${Math.round(hud.shiftCooldownProgress * 100)}%` }}
                />
              </div>
            </>
          )}
        </div>

        <div className="relative flex flex-col items-center">
          {hud.shiftChainCount > 0 && (
            <div
              data-testid="shift-chain-badge"
              className="mb-1.5 flex items-center gap-2 px-3 py-0.5 rounded bg-[#0f172a]/92 border shadow-[0_4px_14px_rgba(0,0,0,0.4)]"
              style={{ borderColor: theme.border }}
            >
              <span className={`font-hud-mono text-[11px] font-extrabold tracking-wider ${theme.text}`}>
                SHIFT CHAIN ×{hud.shiftChainCount}
              </span>
              <div className="w-14 h-1.5 rounded-xs bg-slate-800 overflow-hidden">
                <div
                  className={`h-full ${theme.bar}`}
                  style={{ width: `${Math.round(hud.shiftChainProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div
            className="flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-[#111b2a]/92 border-2 shadow-[0_8px_24px_rgba(10,18,32,0.45)] transition-colors duration-150"
            style={{ borderColor: theme.border }}
          >
            <div
              className={`w-12 h-12 rounded-lg bg-[#0a1322] border flex items-center justify-center transition-transform duration-100 ${
                attackPulseStep > 0 ? 'scale-105' : 'scale-100'
              }`}
              style={{ borderColor: theme.border }}
            >
              <WeaponIcon weaponId={hud.weaponId} className="w-9 h-9" />
            </div>

            <div className="flex flex-col gap-1.5 min-w-[188px]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span
                    data-testid="active-weapon-name"
                    className="text-xs font-bold text-white tracking-wide whitespace-nowrap"
                  >
                    {activeWeapon.name}
                  </span>
                  <span className={`text-[10px] font-semibold ${theme.text} whitespace-nowrap`}>
                    {activeWeapon.roleLabel}
                  </span>
                </div>
                <span
                  data-testid="combo-step"
                  data-step={hud.comboStep}
                  className={`font-hud-mono text-[11px] font-bold ${theme.text} whitespace-nowrap`}
                >
                  {hud.isShiftAttack
                    ? 'SHIFT!'
                    : hud.isDashAttack
                      ? 'DASH!'
                      : hud.comboStep > 0
                        ? `${hud.comboStep} / 3`
                        : 'READY'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {([1, 2, 3] as const).map((step) => {
                  const isCurrent = hud.comboStep === step;
                  const isPassed = hud.comboStep > step;
                  const isFinisher = step === 3;
                  return (
                    <div
                      key={step}
                      className={`flex items-center justify-center h-6 rounded border font-hud-mono text-[11px] font-bold transition-all duration-100 whitespace-nowrap ${
                        isFinisher ? 'px-2 min-w-[66px]' : 'w-11'
                      } ${
                        isCurrent
                          ? `${theme.activeBg} scale-105`
                          : isPassed
                            ? theme.passedBg
                            : 'bg-[#0a1322] border-slate-700 text-slate-500'
                      }`}
                    >
                      {step === 1 ? 'I' : step === 2 ? 'II' : theme.finisherLabel}
                    </div>
                  );
                })}
              </div>

              <div className="w-full h-1 rounded-xs bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${theme.bar}`}
                  style={{ width: `${Math.round(hud.comboTimerProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          data-testid="shift-slot-e"
          className={`relative overflow-hidden flex flex-col items-center gap-1 px-2.5 py-2 rounded-lg bg-[#111b2a]/84 border shadow-[0_6px_16px_rgba(10,18,32,0.34)] transition-opacity duration-150 ${
            hud.shiftCooldownRemaining > 0.04
              ? 'border-slate-700/80 opacity-80'
              : 'border-slate-500/65 opacity-95'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <WeaponIcon weaponId={nextWeapon.id} className="w-6 h-6" />
            <kbd className="font-hud-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 border border-slate-500/60 text-amber-200 leading-none">
              E
            </kbd>
          </div>
          <span className="text-[10px] font-semibold text-slate-300 whitespace-nowrap leading-none">
            {nextWeapon.shortName}
          </span>
          {hud.shiftCooldownRemaining > 0.04 && (
            <>
              <div
                className="absolute inset-x-0 bottom-0 bg-[#070d18]/78 pointer-events-none"
                style={{ height: `${Math.round((1 - hud.shiftCooldownProgress) * 100)}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="font-hud-mono text-xs font-extrabold text-amber-300 tabular-nums px-1.5 py-0.5 rounded bg-[#09111f]/90 border border-amber-400/50">
                  {hud.shiftCooldownRemaining.toFixed(1)}s
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-1 bg-slate-800">
                <div
                  className="h-full bg-amber-300"
                  style={{ width: `${Math.round(hud.shiftCooldownProgress * 100)}%` }}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* 9. AIM CURSOR RETICLE */}
      <div
        ref={cursorRef}
        data-testid="aim-cursor"
        className="fixed top-0 left-0 z-30 pointer-events-none"
        style={{
          transform: 'translate3d(50vw, 50vh, 0)',
          marginLeft: '-16px',
          marginTop: '-16px',
        }}
      >
        <svg
          viewBox="0 0 32 32"
          className={`w-8 h-8 transition-transform duration-75 ${
            attackPulseStep > 0 ? 'scale-125' : 'scale-100'
          }`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="9.5" fill="none" stroke="#0f172a" strokeWidth="3" opacity="0.65" />
          <circle cx="16" cy="16" r="9.5" fill="none" stroke={theme.reticle} strokeWidth="1.7" />
          <line x1="16" y1="2" x2="16" y2="7" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
          <line x1="16" y1="2" x2="16" y2="7" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="16" y1="25" x2="16" y2="30" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
          <line x1="16" y1="25" x2="16" y2="30" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="2" y1="16" x2="7" y2="16" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
          <line x1="2" y1="16" x2="7" y2="16" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="25" y1="16" x2="30" y2="16" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
          <line x1="25" y1="16" x2="30" y2="16" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.2" fill={theme.reticle} stroke="#0f172a" strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
}
