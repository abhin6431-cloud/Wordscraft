import { useEffect, useState, type FC } from 'react';
import { Award, ShieldCheck, Tv, X } from 'lucide-react';
import { adMobService, type TestAdRequest } from '../game/adMobService';

export const AdMobOverlayModal: FC = () => {
  const [request, setRequest] = useState<TestAdRequest | null>(() =>
    adMobService.getActiveTestAd()
  );
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    return adMobService.subscribeTestAd((next) => {
      setRequest(next);
      setRemainingSec(next ? next.durationSec : 0);
    });
  }, []);

  useEffect(() => {
    if (!request) return;
    if (remainingSec <= 0) return;

    const timer = window.setInterval(() => {
      setRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [request, remainingSec]);

  // Trap Escape while AdMob overlay is active so underlying views do not react
  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (request.format === 'interstitial' && remainingSec === 0) {
          adMobService.resolveActiveTestAd(true);
        } else if (request.format === 'rewarded') {
          adMobService.resolveActiveTestAd(remainingSec === 0);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [request, remainingSec]);

  if (!request) return null;

  const isRewarded = request.format === 'rewarded';
  const totalSec = Math.max(1, request.durationSec);
  const progress = Math.min(1, Math.max(0, (totalSec - remainingSec) / totalSec));
  const isReady = remainingSec === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admob-overlay-title"
      data-testid="admob-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#070A10]/85"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Top Metadata Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span className="font-semibold text-[#FBBF24]">Test Ad</span>
              <span aria-hidden="true">·</span>
              <span>Google AdMob</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{request.format}</span>
            </div>
            <h2
              id="admob-overlay-title"
              className="mt-1 font-display text-lg font-bold text-[#F4EFE6]"
            >
              {isRewarded
                ? request.rewardLabel || 'Watch to Earn Reward'
                : 'Sponsored Break'}
            </h2>
          </div>

          <button
            type="button"
            data-testid="admob-close-early"
            onClick={() => adMobService.resolveActiveTestAd(isReady)}
            aria-label={isReady ? 'Close ad' : 'Close ad early'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Authentic Test Ad Preview Surface */}
        <div className="rounded-lg bg-[#111620] border border-[#F4EFE6]/10 p-5 mb-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-[#181F2C] border border-[#F4EFE6]/12 flex items-center justify-center shrink-0">
              {isRewarded ? (
                <Award className="w-5 h-5 text-[#FBBF24]" />
              ) : (
                <Tv className="w-5 h-5 text-[#14B8A6]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F4EFE6]">
                Google Mobile Ads Test Creative
              </div>
              <div className="text-xs text-[#94A3B8] font-mono-tabular truncate">
                {request.adUnitId}
              </div>
            </div>
          </div>

          <p className="text-xs text-[#CBD5E1] leading-relaxed mb-4">
            {isRewarded
              ? 'This official Google AdMob test unit verifies rewarded ad completion. Closing before the timer finishes will not grant the reward.'
              : 'This official Google AdMob test unit verifies frequency-capped interstitial transitions.'}
          </p>

          {/* Progress Bar (compositor-only scaleX transform) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A3B8]">
                {isReady
                  ? isRewarded
                    ? 'Reward earned'
                    : 'Ready to close'
                  : isRewarded
                    ? 'Completing rewarded ad...'
                    : 'Interstitial break...'}
              </span>
              <span
                data-testid="admob-countdown"
                className="font-mono-tabular font-semibold text-[#F4EFE6]"
              >
                {isReady ? '0s' : `${remainingSec}s`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#1E2634] overflow-hidden">
              <div
                className="h-full w-full origin-left rounded-full bg-[#14B8A6] transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
          </div>
        </div>

        {/* Consent Footnote */}
        <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8] mb-4">
          <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
          <span>
            Ad request mode:{' '}
            <strong className="text-[#CBD5E1] font-medium">
              {request.consent === 'non-personalized'
                ? 'Non-Personalized'
                : 'Personalized'}
            </strong>
          </span>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5">
          {isRewarded ? (
            <>
              <button
                type="button"
                data-testid="admob-dismiss-btn"
                onClick={() => adMobService.resolveActiveTestAd(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#CBD5E1] transition-colors whitespace-nowrap cursor-pointer"
              >
                Close Early
              </button>
              <button
                type="button"
                data-testid="admob-claim-reward"
                disabled={!isReady}
                onClick={() => adMobService.resolveActiveTestAd(true)}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] disabled:bg-[#232C3D] disabled:text-[#64748B] text-[#111620] font-display font-bold text-sm transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <Award className="w-4 h-4" />
                <span>
                  {isReady ? 'Claim Reward' : `Wait ${remainingSec}s...`}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="admob-close-interstitial"
              disabled={!isReady}
              onClick={() => adMobService.resolveActiveTestAd(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] disabled:bg-[#232C3D] disabled:text-[#64748B] text-[#111620] font-display font-bold text-sm transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <span>{isReady ? 'Close Ad & Continue' : `Continue in ${remainingSec}s...`}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
