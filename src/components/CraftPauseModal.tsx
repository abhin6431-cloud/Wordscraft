import type { FC } from 'react';
import { Eye, Home, Link2, Play, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { AdConsentMode } from '../game/adMobService';
import { STARTER_PACKS, type StarterPackId } from '../game/craftEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface CraftPauseModalProps {
  packId: StarterPackId;
  discoveredCount: number;
  recipeCount: number;
  firstCount: number;
  hiddenCount?: number;
  adConsent: AdConsentMode;
  onChangeAdConsent: (mode: AdConsentMode) => void;
  onResume: () => void;
  onClearBoard: () => void;
  onRestoreHidden?: () => void;
  onSwitchPack: (packId: StarterPackId) => void;
  onOpenWordChain?: () => void;
  onResetWorkshop: () => void;
  onReturnTitle: () => void;
  onOpenPrivacyPolicy?: () => void;
}

const PACK_ORDER: StarterPackId[] = ['culinary', 'startup', 'classic'];

export const CraftPauseModal: FC<CraftPauseModalProps> = ({
  packId,
  discoveredCount,
  recipeCount,
  firstCount,
  hiddenCount = 0,
  adConsent,
  onChangeAdConsent,
  onResume,
  onClearBoard,
  onRestoreHidden,
  onSwitchPack,
  onOpenWordChain,
  onResetWorkshop,
  onReturnTitle,
  onOpenPrivacyPolicy,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="craft-pause-title"
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0B0F17]/75"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <h2
          id="craft-pause-title"
          className="font-display text-2xl font-bold text-[#F4EFE6] mb-1"
        >
          Workshop Paused
        </h2>
        <p className="text-sm text-[#94A3B8] mb-5">
          All discovered elements and recipes are saved automatically.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mb-5">
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-xs text-[#94A3B8]">Elements</div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#F4EFE6]">
              {discoveredCount}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-xs text-[#94A3B8]">Recipes</div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#FBBF24]">
              {recipeCount}
            </div>
          </div>
          <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-3">
            <div className="text-xs text-[#94A3B8]">AI Firsts</div>
            <div className="mt-1 font-mono-tabular text-xl font-bold text-[#14B8A6]">
              {firstCount}
            </div>
          </div>
        </div>

        <div className="mb-5">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#94A3B8] mb-2">
            Switch Mode &amp; Starter Pack
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PACK_ORDER.map((id) => {
              const pack = STARTER_PACKS[id];
              const isActive = pack.id === packId;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    onSwitchPack(pack.id);
                    onResume();
                  }}
                  className={`min-h-[40px] px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#232C3D] border-[#E07A38] text-[#F4EFE6]'
                      : 'bg-[#111620] border-[#F4EFE6]/12 text-[#94A3B8] hover:text-[#F4EFE6] hover:bg-[#1E2634]'
                  }`}
                >
                  {pack.label.split(' ')[0]}
                </button>
              );
            })}

            {onOpenWordChain && (
              <button
                type="button"
                data-testid="pause-select-word-chain"
                onClick={onOpenWordChain}
                className="min-h-[40px] px-2 py-1.5 rounded-lg border border-[#14B8A6]/40 bg-[#111620] hover:bg-[#12332D] text-xs font-semibold text-[#99F6E4] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                <span>Word Chain</span>
              </button>
            )}
          </div>
        </div>

        {/* Google AdMob Privacy Preferences */}
        <div className="mb-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>AdMob Privacy Preferences</span>
            </div>
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                data-testid="pause-privacy-policy-btn"
                onClick={onOpenPrivacyPolicy}
                className="text-xs font-medium text-[#14B8A6] hover:text-[#2DD4BF] underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Privacy Policy
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#111620] border border-[#F4EFE6]/10">
            <button
              type="button"
              data-testid="ad-consent-personalized"
              aria-pressed={adConsent === 'personalized'}
              onClick={() => onChangeAdConsent('personalized')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                adConsent === 'personalized'
                  ? 'bg-[#232C3D] text-[#F4EFE6]'
                  : 'text-[#94A3B8] hover:text-[#F4EFE6]'
              }`}
            >
              Personalized
            </button>
            <button
              type="button"
              data-testid="ad-consent-non-personalized"
              aria-pressed={adConsent === 'non-personalized'}
              onClick={() => onChangeAdConsent('non-personalized')}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                adConsent === 'non-personalized'
                  ? 'bg-[#232C3D] text-[#F4EFE6]'
                  : 'text-[#94A3B8] hover:text-[#F4EFE6]'
              }`}
            >
              Non-Personalized
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] font-display font-bold text-base transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Crafting</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClearBoard();
                onResume();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-[#F4EFE6] text-sm font-medium transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear Table</span>
            </button>

            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#111620] hover:bg-[#1E2634] border border-[#F4EFE6]/15 text-[#E7DFD3] text-sm font-medium transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Title Screen</span>
            </button>
          </div>

          <PWAInstallButton compact />

          {hiddenCount > 0 && onRestoreHidden && (
            <button
              type="button"
              onClick={onRestoreHidden}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#111620] hover:bg-[#1E2634] border border-[#F4EFE6]/12 text-[#CBD5E1] text-xs font-medium transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                Restore {hiddenCount} Hidden {hiddenCount === 1 ? 'Element' : 'Elements'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetWorkshop}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-transparent hover:bg-[#111620] text-[#94A3B8] hover:text-[#FCA5A5] text-xs font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Discoveries</span>
          </button>
        </div>
      </div>
    </div>
  );
};
