interface TitleScreenProps {
  totalShards: number;
  bestFloorReached: number;
  tutorialCompleted: boolean;
  onStart: () => void;
  onStartTutorial: () => void;
  onOpenSanctuary: () => void;
}

export function TitleScreen({
  totalShards,
  bestFloorReached,
  tutorialCompleted,
  onStart,
  onStartTutorial,
  onOpenSanctuary,
}: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(14, 24, 38, 0.78) 0%, rgba(14, 24, 38, 0.42) 48%, rgba(14, 24, 38, 0.05) 100%)',
      }}
    >
      {/* Main Left-Third Lockup leaving live 3D arena & hero unobstructed on right */}
      <div className="flex-1 flex items-center px-10 md:px-16">
        <div className="max-w-xl pointer-events-auto">
          <svg
            viewBox="0 0 420 156"
            className="w-[340px] md:w-[410px] h-auto mb-5 drop-shadow-[0_6px_18px_rgba(10,18,32,0.55)]"
            role="img"
            aria-label="WEAPON SHIFT"
          >
            <defs>
              <linearGradient id="bladeGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e0f2fe" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
              <linearGradient id="goldRim" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#f6d379" />
                <stop offset="50%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#fde68a" />
              </linearGradient>
            </defs>

            <path
              d="M 16 112 Q 112 18 258 26"
              fill="none"
              stroke="url(#bladeGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.9"
            />
            <path
              d="M 32 122 Q 124 34 268 38"
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.7"
            />
            <polygon
              points="18,12 40,20 12,48 4,38"
              fill="url(#goldRim)"
              stroke="#0f172a"
              strokeWidth="2"
            />
            <polygon
              points="36,16 58,28 24,52 16,42"
              fill="url(#bladeGrad)"
              stroke="#0f172a"
              strokeWidth="1.5"
            />

            <text
              x="16"
              y="88"
              fill="#f8fafc"
              stroke="#0f172a"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Cinzel, Georgia, serif"
              fontWeight="800"
              fontSize="44"
              letterSpacing="3"
            >
              WEAPON
            </text>
            <text
              x="18"
              y="136"
              fill="#7dd3fc"
              stroke="#0f172a"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Cinzel, Georgia, serif"
              fontWeight="800"
              fontSize="44"
              letterSpacing="5"
            >
              SHIFT
            </text>

            <rect x="18" y="146" width="164" height="3" rx="1.5" fill="url(#goldRim)" />
          </svg>

          <p className="text-slate-100/92 text-base leading-relaxed mb-7 max-w-md hud-text-outline">
            장검 검기 · 쌍단검 관통 X자 베기 · 대형 해머 충격 파쇄로 스테이지 기믹을 돌파하며, 3개 층 보스와 무한 심층에 도전하세요.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="group relative inline-flex items-center gap-3 px-7 py-3.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] active:translate-y-0.5 text-white font-bold text-base tracking-wide border-2 border-[#7dd3fc]/70 shadow-[0_8px_24px_rgba(2,132,199,0.45)] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>던전 런 시작</span>
              <svg
                viewBox="0 0 20 20"
                className="w-5 h-5 fill-current transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              >
                <path d="M6.5 4.2a1 1 0 0 1 1.54-.84l7.6 5.05a1 1 0 0 1 0 1.68l-7.6 5.05A1 1 0 0 1 6.5 14.3V4.2Z" />
              </svg>
            </button>

            <button
              type="button"
              data-testid="start-tutorial-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartTutorial();
              }}
              className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-lg font-bold text-sm tracking-wide border shadow-[0_6px_18px_rgba(10,18,32,0.4)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tutorialCompleted
                  ? 'bg-[#122238]/90 hover:bg-[#1a304d] text-sky-200 border-sky-400/50'
                  : 'bg-emerald-700/92 hover:bg-emerald-600 text-white border-emerald-300/75'
              }`}
            >
              <span>튜토리얼 수련</span>
              {!tutorialCompleted && (
                <span className="font-hud-mono text-xs text-emerald-100">+15 영혼석</span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-sanctuary-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSanctuary();
              }}
              className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-lg bg-[#141e33]/92 hover:bg-[#1e2d48] text-amber-200 font-bold text-sm tracking-wide border border-[#d4af68]/65 shadow-[0_6px_18px_rgba(10,18,32,0.4)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>성소 강화</span>
              <span className="font-hud-mono text-violet-300 tabular-nums">
                {totalShards} 영혼석
              </span>
            </button>
          </div>

          {bestFloorReached > 0 && (
            <div className="mt-4 text-xs font-medium text-slate-300 hud-text-outline tabular-nums">
              최고 기록 · {bestFloorReached}층 도달
            </div>
          )}
        </div>
      </div>

      {/* Bottom Safe-Margin Single-Line Borderless Control Hint */}
      <div className="px-10 md:px-16 pb-7 flex items-center justify-between text-xs md:text-sm text-slate-100/90 hud-text-outline">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium">
          <span>WASD 이동</span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>좌클릭 3단 공격</span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>우클릭 / Space 회피 대시</span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>Q / E 무기 전환</span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>F 상호작용</span>
        </div>
      </div>
    </div>
  );
}
