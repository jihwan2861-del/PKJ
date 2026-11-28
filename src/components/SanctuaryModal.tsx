import { useEffect } from 'react';
import { getMetaUpgradeCost, META_UPGRADE_CONFIGS } from '../game/meta';
import type { MetaSaveData, MetaUpgradeId } from '../game/types';

interface SanctuaryModalProps {
  meta: MetaSaveData;
  onPurchase: (id: MetaUpgradeId) => void;
  onClose: () => void;
}

export function SanctuaryModal({ meta, onPurchase, onClose }: SanctuaryModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="영구 성소 강화"
      data-testid="sanctuary-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#070d18]/86 px-6 py-8 select-none"
    >
      <div className="w-full max-w-3xl rounded-xl bg-[#101a2c] border-2 border-[#d4af68]/60 shadow-[0_20px_50px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 bg-[#0b1322] border-b border-[#d4af68]/35 flex items-center justify-between gap-4">
          <div>
            <div className="font-hud-mono text-[11px] font-bold tracking-[0.22em] text-amber-300 uppercase">
              AETHER SANCTUARY · LOCAL SAVE
            </div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white tracking-wide mt-0.5">
              영구 성소 강화
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] font-semibold text-slate-400">보유 영혼석</div>
              <div
                data-testid="sanctuary-shards"
                className="font-hud-mono text-2xl font-extrabold text-violet-300 tabular-nums leading-tight"
              >
                {meta.shards}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="성소 강화 닫기"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-500/70 text-sm font-bold text-white cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>

        {/* Run Records Bar */}
        <div className="px-6 py-2.5 bg-[#0e1726] border-b border-slate-700/60 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300 font-medium tabular-nums">
          <span>도전 횟수 {meta.runsAttempted}회</span>
          <span aria-hidden="true" className="text-amber-400/70">·</span>
          <span>클리어 {meta.runsCompleted}회</span>
          <span aria-hidden="true" className="text-amber-400/70">·</span>
          <span>최고 도달 {Math.max(1, meta.bestFloorReached)}층</span>
          {meta.bestClearSeconds !== null && (
            <>
              <span aria-hidden="true" className="text-amber-400/70">·</span>
              <span>
                최단 클리어 {Math.floor(meta.bestClearSeconds / 60)}분{' '}
                {Math.round(meta.bestClearSeconds % 60)}초
              </span>
            </>
          )}
        </div>

        {/* 5 Permanent Upgrades */}
        <div className="p-6 flex flex-col gap-3 max-h-[65vh] overflow-y-auto">
          {META_UPGRADE_CONFIGS.map((cfg) => {
            const level = meta.upgrades[cfg.id] ?? 0;
            const isMax = level >= cfg.maxLevel;
            const cost = getMetaUpgradeCost(cfg.id, level);
            const canAfford = !isMax && meta.shards >= cost;

            return (
              <div
                key={cfg.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-[#0b1322] border border-slate-700/80"
              >
                <div className="flex-1">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-base font-bold text-white">{cfg.name}</span>
                    <span className="font-hud-mono text-xs font-bold text-amber-300 tabular-nums">
                      Lv.{level} / {cfg.maxLevel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    {cfg.summary(level)}
                    {!isMax && (
                      <span className="text-sky-300 ml-2">({cfg.nextBonusLabel})</span>
                    )}
                  </div>

                  {/* Level Segments */}
                  <div className="flex items-center gap-1.5 mt-2.5">
                    {Array.from({ length: cfg.maxLevel }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 w-8 rounded-xs ${
                          i < level ? 'bg-amber-400' : 'bg-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onPurchase(cfg.id)}
                  className={`px-4 py-2.5 rounded-lg font-bold text-sm tabular-nums whitespace-nowrap shrink-0 border transition-colors ${
                    isMax
                      ? 'bg-slate-800/80 border-slate-700 text-slate-400 cursor-default'
                      : canAfford
                        ? 'bg-violet-600 hover:bg-violet-500 border-violet-300/70 text-white cursor-pointer'
                        : 'bg-slate-800/70 border-slate-700 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isMax ? '최대 강화' : `강화 · ${cost} 영혼석`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
