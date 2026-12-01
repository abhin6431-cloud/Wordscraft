import type { FC } from 'react';
import { Code2, Home, Play, RotateCcw } from 'lucide-react';
import type { GamePhase, HudDiscreteSnapshot, RunSnapshot } from '../game/types';

interface StatusModalProps {
  phase: Extract<GamePhase, 'paused' | 'gameover'>;
  hud: HudDiscreteSnapshot;
  runSnapshot: RunSnapshot | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onOpenScript: () => void;
}

export const StatusModal: FC<StatusModalProps> = ({
  phase,
  hud,
  runSnapshot,
  onResume,
  onRestart,
  onReturnTitle,
  onOpenScript,
}) => {
  const isPaused = phase === 'paused';
  const score = isPaused ? hud.score : (runSnapshot?.score ?? hud.score);
  const best = isPaused ? hud.bestScore : (runSnapshot?.bestScore ?? hud.bestScore);
  const maxCombo = isPaused ? hud.comboCount : (runSnapshot?.maxCombo ?? 0);
  const survivalSeconds = isPaused ? hud.survivalSeconds : (runSnapshot?.survivalSeconds ?? 0);
  const isNewBest = !isPaused && Boolean(runSnapshot?.isNewBest);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0B0F17]/70"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-6 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <div className="mb-5">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="status-modal-title"
              className="font-display text-2xl sm:text-3xl font-bold text-[#F4EFE6]"
            >
              {isPaused ? 'Flight Paused' : 'Flight Ended'}
            </h2>
            {isNewBest && (
              <span className="text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
                New Best
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-[#CBD5E1]">
            {isPaused
              ? 'Simulation halted and scoring state locked.'
              : 'Verified run summary persisted with integrity check.'}
          </p>
        </div>

        {/* 2x2 Tabular Stat Grid */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3.5">
            <div className="text-xs text-[#94A3B8]">Score</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4EFE6]">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3.5">
            <div className="text-xs text-[#94A3B8]">Verified Best</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-[#FBBF24]">
              {best.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3.5">
            <div className="text-xs text-[#94A3B8]">
              {isPaused ? 'Current Combo' : 'Max Combo'}
            </div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#14B8A6]">
              {maxCombo}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3.5">
            <div className="text-xs text-[#94A3B8]">Flight Time</div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#F4EFE6]">
              {survivalSeconds}s
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex flex-col gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#141923] font-display font-bold text-base transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume Flight</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#141923] font-display font-bold text-base transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {isPaused ? (
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-[#F4EFE6] text-sm font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenScript}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-[#F4EFE6] text-sm font-medium transition-colors cursor-pointer"
              >
                <Code2 className="w-4 h-4 text-[#14B8A6]" />
                <span>Unity C# Script</span>
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#111620] hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#E7DFD3] text-sm font-medium transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Title Screen</span>
            </button>
          </div>

          {isPaused && (
            <button
              type="button"
              onClick={onOpenScript}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-transparent hover:bg-[#111620] text-[#94A3B8] hover:text-[#F4EFE6] text-xs font-medium transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Inspect Unity C# Scoring Script</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
