import type { FC, RefObject } from 'react';
import { Pause, RotateCcw, Volume2, VolumeX, Zap } from 'lucide-react';
import type { HudDiscreteSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudDiscreteSnapshot;
  muted: boolean;
  comboBarRef: RefObject<HTMLDivElement | null>;
  dashBarRef: RefObject<HTMLDivElement | null>;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onMobileDash: () => void;
}

export const HudOverlay: FC<HudOverlayProps> = ({
  hud,
  muted,
  comboBarRef,
  dashBarRef,
  onToggleMute,
  onPause,
  onRestart,
  onMobileDash,
}) => {
  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Peripheral Critical Low-Hull Vignette */}
      {hud.lowHullWarning && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none shadow-[inset_0_0_95px_rgba(220,38,38,0.42)]"
        />
      )}

      {/* Top Perimeter Clusters (>=85% center viewport stays completely open) */}
      <div className="flex items-start justify-between gap-2 p-3 sm:p-6">
        {/* Top-Left: Score & Combo Multiplier */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-baseline gap-2 sm:gap-3 flex-wrap">
            <div className="flex flex-col">
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-[#F7DBA7]">
                Score
              </span>
              <span
                data-testid="hud-score"
                className="font-mono-tabular text-2xl sm:text-4xl font-bold text-[#F4EFE6] hud-stroke leading-none"
              >
                {hud.score.toLocaleString()}
              </span>
            </div>

            {hud.multiplier > 1 || hud.comboCount > 0 ? (
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#141923]/80 border border-[#FBBF24]/45">
                {/* 1:1 Silhouette Match with In-World Solar Orb */}
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                  <polygon
                    points="12,2 22,12 12,22 2,12"
                    fill="#FBBF24"
                    stroke="#141923"
                    strokeWidth="2"
                  />
                  <polygon points="12,7 17,12 12,17 7,12" fill="#FEF3C7" />
                </svg>
                <span className="font-mono-tabular text-sm sm:text-base font-bold text-[#FBBF24]">
                  x{hud.multiplier}
                </span>
                <span className="text-[11px] sm:text-xs text-[#E7DFD3]/80 font-mono-tabular">
                  {hud.comboCount} {hud.comboCount === 1 ? 'hit' : 'hits'}
                </span>
              </div>
            ) : null}
          </div>

          {/* Slim Ref-Driven Combo Decay Bar */}
          <div className="w-28 sm:w-36 h-1.5 rounded-full bg-[#141923]/75 overflow-hidden border border-[#F4EFE6]/10">
            <div
              ref={comboBarRef}
              className="w-full h-full bg-[#FBBF24] origin-left"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>

          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[#E7DFD3]/80">
            <span>Best {hud.bestScore.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{hud.survivalSeconds}s</span>
          </div>
        </div>

        {/* Top-Right: Utility Buttons + Aegis Hull Sockets (stacked cleanly on mobile so nothing clips) */}
        <div className="flex flex-col-reverse sm:flex-row items-end sm:items-center gap-2 sm:gap-3 shrink-0">
          {/* 3 Custom SVG Vitality Sockets (1:1 with Aegis Pickup) */}
          <div
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-[#141923]/75 border border-[#F4EFE6]/15"
            aria-label={`Hull integrity ${hud.hull} of ${hud.maxHull}`}
          >
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#E7DFD3]/80 mr-0.5">
              Hull
            </span>
            {Array.from({ length: hud.maxHull }).map((_, idx) => {
              const isFull = idx < hud.hull;
              const isLow = isFull && hud.lowHullWarning;
              return (
                <svg
                  key={idx}
                  viewBox="0 0 24 24"
                  className="w-4 h-4 sm:w-5 sm:h-5"
                  aria-hidden="true"
                >
                  <polygon
                    points="12,2 21,7 21,17 12,22 3,17 3,7"
                    fill={isFull ? (isLow ? '#EF4444' : '#14B8A6') : 'rgba(20,25,35,0.6)'}
                    stroke={isFull ? '#141923' : 'rgba(244,239,230,0.3)'}
                    strokeWidth="2"
                  />
                  {isFull && (
                    <polygon
                      points="12,6 17,9 17,15 12,18 7,15 7,9"
                      fill={isLow ? '#FCA5A5' : '#CCFBF1'}
                    />
                  )}
                </svg>
              );
            })}
          </div>

          {/* Utility Square Icon Buttons */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              title="Mute (M)"
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#141923]/80 hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart flight (R)"
              title="Restart (R)"
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#141923]/80 hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause game (P or Escape)"
              title="Pause (P / Esc)"
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#141923]/80 hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-Left Compact Dash Meter + Touch Dash Action */}
      <div className="fixed bottom-4 left-3 sm:bottom-6 sm:left-6 flex items-center gap-3">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onMobileDash();
          }}
          aria-label="Trigger Aero Dash (Space)"
          className="pointer-events-auto inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#141923]/80 hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-xs font-semibold text-[#F4EFE6] cursor-pointer"
        >
          <Zap
            className={`w-3.5 h-3.5 ${hud.dashReady ? 'text-[#14B8A6]' : 'text-[#94A3B8]'}`}
          />
          <span className="uppercase tracking-wider">Dash</span>
          <span className="text-[#94A3B8] hidden sm:inline">[Space]</span>
        </button>
        <div className="w-24 h-2 rounded-full bg-[#141923]/80 border border-[#F4EFE6]/15 overflow-hidden">
          <div
            ref={dashBarRef}
            className={`w-full h-full origin-left ${hud.dashReady ? 'bg-[#14B8A6]' : 'bg-[#64748B]'}`}
            style={{ transform: 'scaleX(1)' }}
          />
        </div>
      </div>
    </div>
  );
};
