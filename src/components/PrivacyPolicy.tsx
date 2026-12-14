import type { FC } from 'react';
import { ArrowLeft, Mail, ShieldCheck, X } from 'lucide-react';

// ============================================================================
// EDITABLE PRIVACY POLICY METADATA
// Update your developer/studio name, contact email, or effective date below.
// ============================================================================
export const PRIVACY_POLICY_APP_TITLE = 'Privacy Policy for WordsCraft (AI CRAFT)';
export const PRIVACY_POLICY_EFFECTIVE_DATE = 'December 14, 2026';
export const PRIVACY_POLICY_DEVELOPER_NAME = 'Abhinav1243';
export const PRIVACY_POLICY_CONTACT_EMAIL = 'abhin6431@gmail.com';

export interface PrivacyPolicySection {
  id: string;
  heading: string;
  body: string;
}

export const PRIVACY_POLICY_SECTIONS: PrivacyPolicySection[] = [
  {
    id: 'overview',
    heading: 'Overview',
    body: 'WordsCraft ("the App", "we", "our", or "us") respects your privacy. You can play our word puzzle game on Android and the web without creating an account or providing personal information.',
  },
  {
    id: 'no-personal-data',
    heading: 'No Personal Data Collected',
    body: 'We do not collect, store, or share personal details such as your name, email address, phone number, contacts, or location.',
  },
  {
    id: 'local-progress',
    heading: 'Local Game Progress (localStorage)',
    body: 'Your unlocked levels, Infinite Mastery progress, and discovered words are stored locally on your own device using standard browser/app storage (localStorage). This data stays on your device and can be erased anytime using the in-app "Reset Progress" button or by clearing your app/browser data.',
  },
  {
    id: 'online-combinations',
    heading: 'Online Word Combinations',
    body: 'If you use features that request new word combinations or definitions over the internet, only the word pair submitted is processed temporarily to return the game result, without linking it to your personal identity.',
  },
  {
    id: 'no-ads-tracking',
    heading: 'No Ads or Tracking',
    body: 'WordsCraft does not display third-party advertisements and does not use advertising SDKs (such as Google AdMob) or advertising IDs to track you.',
  },
  {
    id: 'hosting-distribution',
    heading: 'Hosting & Distribution',
    body: 'Our web version is hosted on Vercel and our Android app is distributed via Google Play. Standard hosting or store infrastructure may process basic technical requests needed to deliver the app, without building personal tracking profiles.',
  },
];

export function isPrivacyRoute(pathname: string): boolean {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '');
  return normalized === '/privacy';
}

const PrivacyPolicyArticle: FC = () => {
  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-[#141923] border border-[#F4EFE6]/10 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <div className="text-[#64748B] uppercase tracking-wider font-semibold text-[10px]">
            Effective Date
          </div>
          <div className="mt-1 text-[#F4EFE6] font-medium">
            {PRIVACY_POLICY_EFFECTIVE_DATE}
          </div>
        </div>
        <div>
          <div className="text-[#64748B] uppercase tracking-wider font-semibold text-[10px]">
            Developer
          </div>
          <div className="mt-1 text-[#F4EFE6] font-medium">
            {PRIVACY_POLICY_DEVELOPER_NAME}
          </div>
        </div>
        <div>
          <div className="text-[#64748B] uppercase tracking-wider font-semibold text-[10px]">
            Contact Email
          </div>
          <a
            href={`mailto:${PRIVACY_POLICY_CONTACT_EMAIL}`}
            className="mt-1 inline-flex items-center gap-1 text-[#14B8A6] hover:text-[#2DD4BF] font-medium break-all transition-colors"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>{PRIVACY_POLICY_CONTACT_EMAIL}</span>
          </a>
        </div>
      </div>

      <div className="space-y-4">
        {PRIVACY_POLICY_SECTIONS.map((section) => (
          <section
            key={section.id}
            className="rounded-xl bg-[#141923]/80 border border-[#F4EFE6]/8 p-4 space-y-1.5"
          >
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4EFE6]">
              {section.heading}
            </h3>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              {section.body}
            </p>
          </section>
        ))}
      </div>

      <p className="text-xs leading-relaxed text-[#94A3B8] pt-1">
        Questions or feedback about this policy? Contact{' '}
        <a
          href={`mailto:${PRIVACY_POLICY_CONTACT_EMAIL}`}
          className="text-[#14B8A6] hover:text-[#2DD4BF] underline underline-offset-2"
        >
          {PRIVACY_POLICY_CONTACT_EMAIL}
        </a>
        .
      </p>
    </div>
  );
};

interface PrivacyPolicyPageProps {
  onBackToGame: () => void;
}

export const PrivacyPolicyPage: FC<PrivacyPolicyPageProps> = ({ onBackToGame }) => {
  return (
    <div
      data-testid="privacy-policy-page"
      className="min-h-[100dvh] w-full bg-[#111620] text-[#F4EFE6] flex flex-col"
    >
      <header className="sticky top-0 z-10 bg-[#141923]/95 backdrop-blur-md border-b border-[#F4EFE6]/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="privacy-back-to-game-btn"
            onClick={onBackToGame}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#14B8A6]/40 text-xs sm:text-sm font-semibold text-[#99F6E4] hover:text-[#F4EFE6] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Game</span>
          </button>

          <span className="font-display text-sm font-bold tracking-wide text-[#94A3B8]">
            WordsCraft · AI CRAFT
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#12332D] border border-[#14B8A6]/40 text-[#14B8A6] shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="space-y-1 min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4EFE6] tracking-tight">
              {PRIVACY_POLICY_APP_TITLE}
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Zero ads · Zero tracking · Local-first progress
            </p>
          </div>
        </div>

        <PrivacyPolicyArticle />
      </main>
    </div>
  );
};

interface PrivacyPolicyModalProps {
  onClose: () => void;
}

export const PrivacyPolicyModal: FC<PrivacyPolicyModalProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      data-testid="privacy-policy-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] rounded-2xl bg-[#181F2C] border border-[#F4EFE6]/15 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#F4EFE6]/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#12332D] border border-[#14B8A6]/40 text-[#14B8A6] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <h2
              id="privacy-modal-title"
              className="font-display text-base sm:text-lg font-bold text-[#F4EFE6] truncate"
            >
              {PRIVACY_POLICY_APP_TITLE}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close Privacy Policy"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F4EFE6] hover:bg-[#232C3D] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
          <PrivacyPolicyArticle />
        </div>

        <div className="px-5 py-3.5 bg-[#141923] border-t border-[#F4EFE6]/10 flex items-center justify-between gap-3 shrink-0">
          <a
            href="/privacy"
            className="text-xs text-[#94A3B8] hover:text-[#14B8A6] underline underline-offset-2 transition-colors"
          >
            Open standalone /privacy page
          </a>
          <button
            type="button"
            data-testid="privacy-modal-close-btn"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#181F2C] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs sm:text-sm font-semibold text-[#F4EFE6] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
