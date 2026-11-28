import { useEffect } from 'react';
import type { BoonCategory, BoonId, BoonOffer, BoonRarity } from '../game/types';

interface BoonModalProps {
  offers: BoonOffer[];
  onSelect: (boonId: BoonId) => void;
}

const RARITY_STYLES: Record<BoonRarity, { border: string; text: string; topBar: string }> = {
  common: {
    border: 'border-slate-500/70 hover:border-sky-300',
    text: 'text-slate-300',
    topBar: 'bg-slate-400',
  },
  rare: {
    border: 'border-sky-400/75 hover:border-sky-200',
    text: 'text-sky-300',
    topBar: 'bg-sky-400',
  },
  epic: {
    border: 'border-amber-400/85 hover:border-amber-200',
    text: 'text-amber-300',
    topBar: 'bg-amber-400',
  },
};

function BoonSigil({ category, color }: { category: BoonCategory; color: string }) {
  if (category === 'shift') {
    return (
      <svg viewBox="0 0 48 48" className="w-11 h-11" aria-hidden="true">
        <polygon
          points="24,4 42,24 24,44 6,24"
          fill="none"
          stroke={color}
          strokeWidth="2.5"
        />
        <path
          d="M27 11 L16 25 H24 L21 37 L32 23 H24 Z"
          fill={color}
        />
      </svg>
    );
  }
  if (category === 'mobility') {
    return (
      <svg viewBox="0 0 48 48" className="w-11 h-11" aria-hidden="true">
        <circle cx="24" cy="24" r="18" fill="none" stroke={color} strokeWidth="2.4" strokeDasharray="6 4" />
        <path
          d="M11 28 Q22 14 37 16 Q28 24 34 33 Q22 28 11 28 Z"
          fill={color}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-11 h-11" aria-hidden="true">
      <polygon
        points="24,5 29,19 43,24 29,29 24,43 19,29 5,24 19,19"
        fill={color}
        opacity="0.22"
      />
      <path
        d="M36 10 L21 25 L16 20 L13 23 L18 28 L12 34 L14 36 L20 30 L25 35 L28 32 L23 27 L38 12 Z"
        fill={color}
      />
    </svg>
  );
}

export function BoonModal({ offers, onSelect }: BoonModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Digit1' && offers[0]) {
        e.preventDefault();
        onSelect(offers[0].id);
      } else if (e.code === 'Digit2' && offers[1]) {
        e.preventDefault();
        onSelect(offers[1].id);
      } else if (e.code === 'Digit3' && offers[2]) {
        e.preventDefault();
        onSelect(offers[2].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [offers, onSelect]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="성소의 축복 선택"
      data-testid="boon-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#070d18]/84 px-6 select-none"
    >
      <div className="w-full max-w-4xl flex flex-col items-center">
        <div className="text-center mb-7">
          <div className="font-hud-mono text-xs font-bold tracking-[0.26em] text-amber-300/90 uppercase mb-1.5">
            BLESSING OF THE SHIFT
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-white tracking-wide hud-text-outline">
            성소의 축복 선택
          </h2>
          <p className="text-sm text-slate-300 mt-1.5">
            이번 런 동안 유지되는 축복 하나를 선택하세요 · 숫자 키 1 / 2 / 3 지원
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full">
          {offers.map((offer, idx) => {
            const style = RARITY_STYLES[offer.rarity];
            return (
              <button
                key={offer.id}
                type="button"
                data-testid={`boon-card-${idx}`}
                onClick={() => onSelect(offer.id)}
                className={`group relative flex flex-col text-left rounded-xl bg-[#101a2b] border-2 ${style.border} p-5 shadow-[0_14px_34px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:-translate-y-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300`}
              >
                <div className={`absolute inset-x-0 top-0 h-1 rounded-t-lg ${style.topBar}`} />

                <div className="flex items-start justify-between gap-3 mb-4 pt-1">
                  <div
                    className="w-14 h-14 rounded-lg bg-[#09111f] border flex items-center justify-center shrink-0"
                    style={{ borderColor: offer.accentColor }}
                  >
                    <BoonSigil category={offer.category} color={offer.accentColor} />
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <kbd className="font-hud-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-amber-200">
                      {idx + 1}
                    </kbd>
                    <span className={`text-xs font-bold tracking-wider ${style.text}`}>
                      {offer.rarityLabel}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-1">
                  {offer.categoryLabel}
                </div>
                <div className="text-lg font-bold text-white tracking-wide mb-2.5 group-hover:text-amber-200 transition-colors">
                  {offer.name}
                </div>
                <p className="text-sm text-slate-200/95 leading-relaxed flex-1">
                  {offer.description}
                </p>

                <div className="mt-5 pt-3 border-t border-slate-700/70 flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>축복 받기</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
