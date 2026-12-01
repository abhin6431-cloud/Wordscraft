import type { FC } from 'react';
import { Code2, Play, Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  bestScore: number;
  muted: boolean;
  onStart: () => void;
  onOpenScript: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: FC<TitleOverlayProps> = ({
  bestScore,
  muted,
  onStart,
  onOpenScript,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none">
      {/* Top Utility Row (Right-aligned mute toggle only — zero website navbar) */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#141923]/80 border border-[#F4EFE6]/15 text-[#F4EFE6] hover:bg-[#1E2634] focus-visible:outline-2 focus-visible:outline-[#FBBF24] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Left-Third Focal Title Lockup over Calm Negative Sky Space */}
      <div className="max-w-xl my-auto">
        <svg
          viewBox="0 0 420 118"
          className="w-full max-w-[400px] h-auto mb-3 drop-shadow-[0_6px_18px_rgba(10,14,20,0.65)]"
          role="img"
          aria-label="Aero Vault"
        >
          {/* Glider Crest Emblem */}
          <g transform="translate(8, 18)">
            <polygon
              points="46,24 6,4 16,24 6,44"
              fill="#F4EFE6"
              stroke="#141923"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <polygon points="30,24 11,12 16,24 11,36" fill="#E07A38" />
            <circle cx="24" cy="24" r="3.5" fill="#14B8A6" />
          </g>
          {/* Bespoke Display Title */}
          <text
            x="72"
            y="54"
            fill="#F4EFE6"
            stroke="#141923"
            strokeWidth="6"
            paintOrder="stroke fill"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="46"
            letterSpacing="2"
          >
            AERO VAULT
          </text>
          <rect x="74" y="68" width="168" height="3" rx="1.5" fill="#FBBF24" />
          <text
            x="74"
            y="94"
            fill="#E7DFD3"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="14.5"
            letterSpacing="0.8"
          >
            SOLAR RUN · VALIDATED COMBO SCORING
          </text>
        </svg>

        <p className="text-[#E7DFD3]/90 text-sm sm:text-base max-w-md mb-6 leading-relaxed">
          Thread through storm interceptors, harvest solar cores, and chain near-miss grazes to climb up to a 5x multiplier.
        </p>

        {bestScore > 0 && (
          <div className="mb-6 flex items-baseline gap-2.5 text-sm text-[#E7DFD3]/85">
            <span className="uppercase tracking-wider text-xs text-[#FBBF24] font-semibold">
              Verified Best
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-lg font-bold text-[#F4EFE6]">
              {bestScore.toLocaleString()}
            </span>
          </div>
        )}

        {/* Primary & Secondary Menu Actions (<= 3 actions total) */}
        <div className="flex flex-wrap items-center gap-3 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] active:scale-[0.98] text-[#141923] font-display font-bold text-base tracking-wide shadow-[0_6px_20px_rgba(224,122,56,0.35)] focus-visible:outline-2 focus-visible:outline-[#F4EFE6] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Flight</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenScript();
            }}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#141923]/85 hover:bg-[#1E2634] border border-[#F4EFE6]/20 text-[#F4EFE6] font-medium text-sm focus-visible:outline-2 focus-visible:outline-[#FBBF24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Code2 className="w-4 h-4 text-[#14B8A6]" />
            <span>Unity C# Script</span>
          </button>
        </div>
      </div>

      {/* Single Flat Borderless Control-Hint Line in Bottom Safe Margin */}
      <div className="text-xs sm:text-sm text-[#F4EFE6]/80 tracking-wide">
        <span>WASD / Arrows Move</span>
        <span className="mx-2 opacity-50" aria-hidden="true">·</span>
        <span>Space Dash</span>
        <span className="mx-2 opacity-50" aria-hidden="true">·</span>
        <span>Graze Hazards for Combo</span>
        <span className="mx-2 opacity-50" aria-hidden="true">·</span>
        <span>Esc / P Pause</span>
      </div>
    </div>
  );
};
