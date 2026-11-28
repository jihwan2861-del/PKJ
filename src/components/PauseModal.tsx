interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({ onResume, onRestart, onTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1322]/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-[340px] max-w-[90vw] rounded-xl bg-[#111b2a] border-2 border-[#d4af68]/60 shadow-[0_20px_50px_rgba(0,0,0,0.55)] p-7 text-center">
        <h2
          id="pause-title"
          className="font-display text-2xl font-bold tracking-widest text-slate-100 mb-2"
        >
          PAUSED
        </h2>
        <p className="text-xs text-slate-400 mb-6">
          Esc 또는 P 키로 언제든 전투로 돌아갈 수 있습니다.
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-sm border border-sky-300/60 transition-colors cursor-pointer"
          >
            전투 계속하기
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1e2d44] hover:bg-[#273a57] text-slate-100 font-semibold text-sm border border-slate-600/70 transition-colors cursor-pointer"
          >
            아레나 초기화
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-slate-800/80 text-slate-300 font-medium text-sm border border-slate-700/70 transition-colors cursor-pointer"
          >
            타이틀 화면으로
          </button>
        </div>
      </div>
    </div>
  );
}
