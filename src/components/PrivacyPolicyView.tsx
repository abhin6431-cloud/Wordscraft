import { useEffect, type FC } from 'react';
import { ArrowLeft, ExternalLink, ShieldCheck, X } from 'lucide-react';
import type { AdConsentMode } from '../game/adMobService';
import {
  PRIVACY_POLICY_META,
  PRIVACY_POLICY_SECTIONS,
} from '../game/privacyPolicy';

interface PrivacyPolicyViewProps {
  mode: 'page' | 'modal';
  adConsent: AdConsentMode;
  onChangeAdConsent: (mode: AdConsentMode) => void;
  onClose: () => void;
}

export const PrivacyPolicyView: FC<PrivacyPolicyViewProps> = ({
  mode,
  adConsent,
  onChangeAdConsent,
  onClose,
}) => {
  useEffect(() => {
    if (mode !== 'modal') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [mode, onClose]);

  const content = (
    <article className="w-full max-w-3xl mx-auto text-[#F4EFE6]">
      {/* Header */}
      <header className="flex items-start justify-between gap-4 pb-6 border-b border-[#F4EFE6]/10">
        <div className="min-w-0">
          {mode === 'page' && (
            <button
              type="button"
              onClick={onClose}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to AI Craft &amp; Word Chain</span>
            </button>
          )}
          <h1
            id="privacy-policy-title"
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4EFE6] text-balance"
          >
            Privacy Policy
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
            <span>{PRIVACY_POLICY_META.appName}</span>
            <span aria-hidden="true">·</span>
            <span>Effective {PRIVACY_POLICY_META.effectiveDate}</span>
            <span aria-hidden="true">·</span>
            <a
              href={PRIVACY_POLICY_META.standalonePath}
              className="inline-flex items-center gap-1 text-[#14B8A6] hover:text-[#2DD4BF] underline underline-offset-2"
            >
              <span>Direct Policy URL</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {mode === 'modal' && (
          <button
            type="button"
            data-testid="privacy-policy-close"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#CBD5E1] hover:text-[#F4EFE6] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </header>

      {/* Interactive AdMob Consent Control */}
      <section
        aria-label="AdMob Privacy Preferences"
        className="mt-6 rounded-xl bg-[#181F2C] border border-[#F4EFE6]/12 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4EFE6]">
            <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span>Your Google AdMob Ad Preference</span>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
            Choose whether ads served in this app may be personalized or strictly non-personalized. Saved locally on your device.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#111620] border border-[#F4EFE6]/10 shrink-0">
          <button
            type="button"
            data-testid="policy-consent-personalized"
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
            data-testid="policy-consent-non-personalized"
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
      </section>

      {/* Policy Sections */}
      <div className="mt-8 space-y-7">
        {PRIVACY_POLICY_SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[#F4EFE6]">
              {section.heading}
            </h2>
            {section.paragraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className="text-sm text-[#CBD5E1] leading-relaxed"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="space-y-2 pl-5 list-disc text-sm text-[#CBD5E1] leading-relaxed marker:text-[#14B8A6]">
                {section.bullets.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Footer Contact & Return */}
      <footer className="mt-10 pt-6 border-t border-[#F4EFE6]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#94A3B8]">
        <div>
          <span>Questions or data inquiries: </span>
          <a
            href={`mailto:${PRIVACY_POLICY_META.contactEmail}`}
            className="text-[#F4EFE6] underline underline-offset-2 hover:text-[#14B8A6]"
          >
            {PRIVACY_POLICY_META.contactEmail}
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] font-display font-bold text-xs tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <span>{mode === 'page' ? 'Play AI Craft & Word Chain' : 'Done'}</span>
        </button>
      </footer>
    </article>
  );

  if (mode === 'page') {
    return (
      <main
        data-testid="privacy-policy-page"
        className="min-h-screen w-full bg-[#111620] text-[#F4EFE6] px-5 py-8 sm:px-8 sm:py-12"
      >
        {content}
      </main>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      data-testid="privacy-policy-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0B0F17]/80"
    >
      <div className="w-full max-w-3xl max-h-[88dvh] overflow-y-auto rounded-xl bg-[#141923] border border-[#F4EFE6]/15 p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {content}
      </div>
    </div>
  );
};
