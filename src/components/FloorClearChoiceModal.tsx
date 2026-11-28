interface FloorClearChoiceModalProps {
  floorIndex: number;
  shardsEarned: number;
  onFinishVictory: () => void;
  onContinueEndless: () => void;
}

export function FloorClearChoiceModal({
  floorIndex,
  shardsEarned,
  onFinishVictory,
  onContinueEndless,
}: FloorClearChoiceModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3층 정복 완료 선택"
      data-testid="floor-clear-choice-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060b14]/88 px-6 select-none"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#101a2c] border-2 border-amber-400/75 shadow-[0_24px_60px_rgba(0,0,0,0.72)] overflow-hidden">
        <div className="px-7 py-6 bg-[#1a1822] border-b border-amber-400/40">
          <div className="font-hud-mono text-xs font-bold tracking-[0.24em] text-amber-300 uppercase">
            FLOOR {floorIndex} CONQUERED · SOLARIS DEFEATED
          </div>
          <h2 className="font-display text-3xl font-bold text-white tracking-wide mt-1">
            태양 심판관 솔라리스 격파!
          </h2>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            3개 층의 수호자를 모두 제압했습니다. 지금 영혼석을 정산하고 승리로 귀환하거나,
            체력을 회복하고 더 강력한 적이 기다리는 <span className="text-amber-200 font-semibold">4층+ 무한 심층</span>에 도전할 수 있습니다.
          </p>
        </div>

        <div className="p-7 flex flex-col gap-4">
          <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-[#0b1322] border border-slate-700/80 text-xs font-semibold">
            <span className="text-slate-300">현재 런 획득 영혼석</span>
            <span className="font-hud-mono text-base font-bold text-violet-300 tabular-nums">
              +{shardsEarned} 영혼석
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              data-testid="choice-finish-victory"
              onClick={onFinishVictory}
              className="flex flex-col items-start gap-1.5 p-4 rounded-xl bg-[#0e2038] hover:bg-[#132c4d] border-2 border-sky-400/70 text-left transition-colors cursor-pointer"
            >
              <span className="font-hud-mono text-[11px] font-bold text-sky-300 tracking-wider uppercase">
                SAFE VICTORY
              </span>
              <span className="text-base font-bold text-white">승리 귀환</span>
              <span className="text-xs text-slate-300 leading-snug">
                보너스 +45 영혼석을 정산하고 런을 승리로 완료합니다.
              </span>
            </button>

            <button
              type="button"
              data-testid="choice-continue-endless"
              onClick={onContinueEndless}
              className="flex flex-col items-start gap-1.5 p-4 rounded-xl bg-[#271813] hover:bg-[#382119] border-2 border-amber-400/85 text-left transition-colors cursor-pointer"
            >
              <span className="font-hud-mono text-[11px] font-bold text-amber-300 tracking-wider uppercase">
                ENDLESS DEEP · FLOOR {floorIndex + 1}+
              </span>
              <span className="text-base font-bold text-white">4층 무한 심층 도전</span>
              <span className="text-xs text-amber-100/85 leading-snug">
                HP 30% 회복 & +30 영혼석 보너스. 끝없이 강해지는 심층에 도전합니다.
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
