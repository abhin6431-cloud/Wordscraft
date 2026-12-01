import { useState, type FC } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/45 text-[#99F6E4] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-xs sm:text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 text-[#14B8A6]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-ios-btn"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/45 text-[#99F6E4] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-xs sm:text-sm min-h-[44px]'
          }`}
        >
          <Download className="w-4 h-4 text-[#14B8A6]" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#070A10]/80 p-4"
          >
            <div className="w-full max-w-sm rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold text-[#F4EFE6]"
                >
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close iOS install instructions"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#111620] hover:bg-[#232C3D] text-[#94A3B8] hover:text-[#F4EFE6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#CBD5E1] list-decimal list-inside mb-4">
                <li>
                  Tap the <strong className="text-[#F4EFE6]">Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong className="text-[#F4EFE6]">Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[40px] rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-xs font-semibold text-[#F4EFE6] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
