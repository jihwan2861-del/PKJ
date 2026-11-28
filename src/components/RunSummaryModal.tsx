import type { RunSummary } from '../game/types';

interface RunSummaryModalProps {
  summary: RunSummary;
  totalShards: number;
  onRetry: () => void;
  onOpenSanctuary: () => void;
  onTitle: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RunSummaryModal({
  summary,
  totalShards,
  onRetry,
  onOpenSanctuary,
  onTitle,
}: RunSummaryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={summary.victory ? '런 정복 성공' : '런 종료'}
      data-testid="run-summary-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060b14]/88 px-6 select-none"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#101a2c] border-2 border-[#d4af68]/65 shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Top Result Header */}
        <div
          className={`px-7 py-6 border-b ${
            summary.victory
              ? 'bg-[#1a1c28] border-amber-400/50'
              : 'bg-[#1b111c] border-rose-500/45'
          }`}
        >
          <div
            className={`font-hud-mono text-xs font-bold tracking-[0.24em] uppercase ${
              summary.victory ? 'text-amber-300' : 'text-rose-300'
            }`}
          >
            {summary.victory ? 'CALDERA CONQUERED · VICTORY' : 'RETURN TO THE SANCTUARY'}
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-white tracking-wide mt-1">
            {summary.victory ? '황혼 용암 제단 정복' : '성소로 귀환'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {summary.victory
              ? `태양 심판관 솔라리스를 격파하고 ${summary.floorReached}층까지 정복했습니다.`
              : `${summary.floorReached}층${summary.isEndless ? ' (무한 심층)' : ''} ${summary.roomReached}방에서 쓰러졌지만 획득한 영혼석은 성소에 보존됩니다.`}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="p-7">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mb-6">
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">도달 층 / 방</div>
              <div className="font-hud-mono text-xl font-bold text-white tabular-nums mt-0.5">
                {summary.floorReached}층 · {summary.roomReached}/{summary.totalRooms}방
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">소요 시간</div>
              <div className="font-hud-mono text-xl font-bold text-white tabular-nums mt-0.5">
                {formatDuration(summary.elapsedSeconds)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">처치한 적</div>
              <div className="font-hud-mono text-xl font-bold text-white tabular-nums mt-0.5">
                {summary.defeatedCount}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">최대 시프트 체인</div>
              <div className="font-hud-mono text-xl font-bold text-sky-300 tabular-nums mt-0.5">
                ×{summary.maxShiftChain}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">획득 영혼석</div>
              <div className="font-hud-mono text-xl font-bold text-violet-300 tabular-nums mt-0.5">
                +{summary.shardsEarned}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0a1220] border border-slate-700/80">
              <div className="text-[11px] font-semibold text-slate-400">누적 보유 영혼석</div>
              <div className="font-hud-mono text-xl font-bold text-amber-300 tabular-nums mt-0.5">
                {totalShards}
              </div>
            </div>
          </div>

          {summary.boons.length > 0 && (
            <div className="mb-6">
              <div className="text-xs font-bold tracking-wider text-slate-400 uppercase mb-2">
                획득한 축복 ({summary.boons.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {summary.boons.map((b, i) => (
                  <div
                    key={`${b.id}-${i}`}
                    className="px-2.5 py-1 rounded bg-[#0a1220] border text-xs font-semibold text-slate-100"
                    style={{ borderColor: b.accentColor }}
                  >
                    {b.name}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="flex-1 min-w-[150px] px-5 py-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] border-2 border-sky-300/70 text-white font-bold text-sm tracking-wide cursor-pointer"
            >
              새 런 시작
            </button>
            <button
              type="button"
              onClick={onOpenSanctuary}
              className="px-5 py-3 rounded-lg bg-violet-700 hover:bg-violet-600 border border-violet-300/60 text-white font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap"
            >
              성소 강화 ({totalShards})
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-sm cursor-pointer"
            >
              타이틀
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
