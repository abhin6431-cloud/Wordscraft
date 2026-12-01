import { useEffect, useRef, type FC } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { adMobService, type AdConsentMode } from '../game/adMobService';

interface AdMobBannerProps {
  isOnline: boolean;
  consent?: AdConsentMode;
  onOpenAdPreferences?: () => void;
}

export const AdMobBanner: FC<AdMobBannerProps> = ({
  isOnline,
  consent,
  onOpenAdPreferences,
}) => {
  const pushedAdSenseRef = useRef(false);
  const config = adMobService.getConfig();
  const displayMode = adMobService.getBannerDisplayMode();
  const activeConsent = consent ?? adMobService.getConsent();

  useEffect(() => {
    if (!isOnline) {
      if (displayMode === 'native') {
        void adMobService.hideBanner();
      }
      return;
    }

    if (displayMode === 'native') {
      void adMobService.showBanner();
      return () => {
        void adMobService.hideBanner();
      };
    }

    if (displayMode === 'adsense' && !pushedAdSenseRef.current) {
      pushedAdSenseRef.current = true;
      try {
        const win = window as unknown as { adsbygoogle?: unknown[] };
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.push({});
      } catch {
        // AdSense push errors must not interrupt gameplay
      }
    }

    return undefined;
  }, [displayMode, isOnline]);

  if (!isOnline) {
    return null;
  }

  // Native AdMob SDK renders directly in native container; reserve safe bottom height
  if (displayMode === 'native') {
    return (
      <div
        data-testid="admob-banner-native-spacer"
        aria-label="Advertisement area"
        className="shrink-0 h-[50px] sm:h-[52px] w-full bg-[#141923] border-t border-[#F4EFE6]/10"
      />
    );
  }

  // Live Google AdSense web banner when configured with live client + slot
  if (displayMode === 'adsense') {
    return (
      <aside
        data-testid="admob-banner"
        aria-label="Advertisement"
        className="shrink-0 h-[52px] w-full bg-[#141923] border-t border-[#F4EFE6]/10 flex items-center justify-center px-3 overflow-hidden"
      >
        <ins
          className="adsbygoogle block w-full max-w-[728px] h-[50px]"
          data-ad-client={config.adSenseClientId}
          data-ad-slot={config.adSenseBannerSlot}
          data-ad-format="horizontal"
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  const unitSuffix = config.bannerAdUnitId.split('/').pop() ?? '9509785707';
  const bannerLabel = config.testMode
    ? 'Google AdMob Test Banner'
    : 'Google AdMob Banner';

  return (
    <aside
      data-testid="admob-banner"
      aria-label={bannerLabel}
      className="shrink-0 h-[50px] sm:h-[52px] w-full bg-[#141923] border-t border-[#F4EFE6]/10 px-3 sm:px-4 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-[11px] font-semibold text-[#FBBF24] whitespace-nowrap shrink-0">
          Ad
        </span>
        <span aria-hidden="true" className="text-[#475569] text-xs">
          ·
        </span>
        <div className="flex items-center gap-2 min-w-0 text-xs text-[#CBD5E1] truncate">
          <span className="font-medium text-[#F4EFE6] truncate">
            {bannerLabel}
          </span>
          <span aria-hidden="true" className="hidden md:inline text-[#475569]">
            ·
          </span>
          <span className="hidden md:inline font-mono-tabular text-[11px] text-[#94A3B8] whitespace-nowrap">
            Unit …/{unitSuffix}
          </span>
          <span aria-hidden="true" className="hidden lg:inline text-[#475569]">
            ·
          </span>
          <span className="hidden lg:inline text-[11px] text-[#94A3B8] whitespace-nowrap">
            {activeConsent === 'non-personalized' ? 'Non-Personalized' : 'Personalized'}
          </span>
        </div>
      </div>

      {onOpenAdPreferences && (
        <button
          type="button"
          onClick={onOpenAdPreferences}
          aria-label="Manage AdMob privacy preferences"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/12 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3 h-3 text-[#94A3B8]" />
          <span className="hidden sm:inline">Ad Privacy</span>
          <span className="sm:hidden">Privacy</span>
        </button>
      )}
    </aside>
  );
};
