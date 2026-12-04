import type { FC } from 'react';
import { ArrowRight, Link2, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  DEFAULT_STARTER_PACK_ID,
  STARTER_PACKS,
  type StarterPackId,
} from '../game/craftEngine';
import { PWAInstallButton } from './PWAInstallButton';

export type TitleSectionId = StarterPackId | 'word-chain';

interface CraftTitleOverlayProps {
  selectedSection: TitleSectionId;
  packId: StarterPackId;
  discoveredCount: number;
  wordChainBestStreak: number;
  muted: boolean;
  onSelectPack: (packId: StarterPackId) => void;
  onSelectWordChain: () => void;
  onStart: () => void;
  onToggleMute: () => void;
  onOpenPrivacyPolicy?: () => void;
}

const PACK_ORDER: StarterPackId[] = ['culinary', 'startup', 'classic'];

const WORD_CHAIN_PREVIEW = [
  { word: 'Ember', emoji: '🔥' },
  { word: 'River', emoji: '🏞️' },
  { word: 'Rocket', emoji: '🚀' },
];

export const CraftTitleOverlay: FC<CraftTitleOverlayProps> = ({
  selectedSection,
  packId,
  discoveredCount,
  wordChainBestStreak,
  muted,
  onSelectPack,
  onSelectWordChain,
  onStart,
  onToggleMute,
  onOpenPrivacyPolicy,
}) => {
  const activePack = STARTER_PACKS[packId] ?? STARTER_PACKS[DEFAULT_STARTER_PACK_ID];
  const isWordChain = selectedSection === 'word-chain';

  return (
    <div className="relative w-screen h-screen overflow-y-auto bg-[#111620] text-[#F4EFE6] flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle Astrolabe & Element Backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        className="fixed inset-0 w-full h-full pointer-events-none opacity-40"
      >
        <defs>
          <radialGradient id="craftGlow" cx="72%" cy="44%" r="48%">
            <stop
              offset="0%"
              stopColor={isWordChain ? '#14B8A6' : '#E07A38'}
              stopOpacity="0.28"
            />
            <stop
              offset="55%"
              stopColor={isWordChain ? '#FBBF24' : '#14B8A6'}
              stopOpacity="0.1"
            />
            <stop offset="100%" stopColor="#111620" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#craftGlow)" />
        <g transform="translate(860, 380)" fill="none" stroke="#F4EFE6" strokeOpacity="0.14">
          <circle r="260" strokeWidth="1.2" />
          <circle r="195" strokeWidth="1" strokeDasharray="6 8" />
          <circle
            r="128"
            strokeWidth="1.5"
            stroke={isWordChain ? '#14B8A6' : '#E07A38'}
            strokeOpacity="0.38"
          />
          <polygon points="0,-220 190,110 -190,110" strokeWidth="1" />
          <polygon points="0,220 190,-110 -190,-110" strokeWidth="1" />
        </g>
      </svg>

      {/* Top-Right Utility Controls */}
      <div className="relative z-10 flex items-center justify-end gap-2.5">
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
          className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#181F2C] border border-[#F4EFE6]/15 text-[#F4EFE6] hover:bg-[#232C3D] focus-visible:outline-2 focus-visible:outline-[#FBBF24] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Left-Third Focal Title Lockup */}
      <div className="relative z-10 max-w-2xl my-auto py-4">
        <svg
          viewBox="0 0 420 116"
          className="w-full max-w-[390px] h-auto mb-3"
          role="img"
          aria-label={isWordChain ? 'AI Craft Word Chain' : 'AI Craft'}
        >
          <g transform="translate(8, 16)">
            <rect
              x="8"
              y="8"
              width="36"
              height="36"
              rx="6"
              transform="rotate(45 26 26)"
              fill="#181F2C"
              stroke={isWordChain ? '#14B8A6' : '#E07A38'}
              strokeWidth="3.5"
            />
            <circle cx="26" cy="26" r="7" fill={isWordChain ? '#FBBF24' : '#14B8A6'} />
          </g>
          <text
            x="76"
            y="54"
            fill="#F4EFE6"
            fontFamily="Outfit, sans-serif"
            fontWeight="800"
            fontSize="48"
            letterSpacing="1.5"
          >
            AI CRAFT
          </text>
          <rect
            x="78"
            y="68"
            width="150"
            height="3"
            rx="1.5"
            fill={isWordChain ? '#14B8A6' : '#E07A38'}
          />
          <text
            x="78"
            y="94"
            fill="#CBD5E1"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="14"
            letterSpacing="0.8"
          >
            {isWordChain ? 'AI WORD-LINKING DUEL' : activePack.subtitle}
          </text>
        </svg>

        <p className="text-[#CBD5E1] text-sm sm:text-base max-w-md mb-4 leading-relaxed">
          {isWordChain
            ? 'Take turns linking English words by their final letter against an AI opponent without repeating a word.'
            : activePack.description}
        </p>

        {/* Mode & Starter Pack Selector */}
        <div className="mb-5">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#94A3B8] mb-2">
            Game Mode &amp; Starter Pack
          </div>
          <div
            className="inline-flex flex-wrap gap-2"
            role="group"
            aria-label="Game mode and starter pack"
          >
            {PACK_ORDER.map((id) => {
              const pack = STARTER_PACKS[id];
              const isActive = !isWordChain && pack.id === activePack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  data-testid={`pack-select-${pack.id}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectPack(pack.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#232C3D] border-[#E07A38] text-[#F4EFE6]'
                      : 'bg-[#181F2C] border-[#F4EFE6]/15 text-[#94A3B8] hover:text-[#F4EFE6] hover:bg-[#1E2634]'
                  }`}
                >
                  {pack.label}
                </button>
              );
            })}

            <button
              type="button"
              data-testid="pack-select-word-chain"
              aria-pressed={isWordChain}
              onClick={onSelectWordChain}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isWordChain
                  ? 'bg-[#12332D] border-[#14B8A6] text-[#F4EFE6]'
                  : 'bg-[#181F2C] border-[#14B8A6]/35 text-[#CBD5E1] hover:text-[#F4EFE6] hover:bg-[#162B2B]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Word Chain</span>
            </button>
          </div>

          {isWordChain ? (
            <div
              data-testid="word-chain-title-preview"
              className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1]"
            >
              {WORD_CHAIN_PREVIEW.map((item, idx) => (
                <div key={item.word} className="inline-flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181F2C] border border-[#F4EFE6]/10">
                    <span aria-hidden="true">{item.emoji}</span>
                    <span>
                      <span className="text-[#14B8A6] font-semibold">{item.word.slice(0, 1)}</span>
                      {item.word.slice(1, -1)}
                      <span className="text-[#FBBF24] font-semibold">{item.word.slice(-1)}</span>
                    </span>
                  </span>
                  {idx < WORD_CHAIN_PREVIEW.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1]">
              {activePack.elements.map((el) => (
                <span
                  key={el.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181F2C] border border-[#F4EFE6]/10"
                >
                  <span aria-hidden="true">{el.emoji}</span>
                  <span>{el.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mb-5 flex items-baseline gap-2.5 text-sm text-[#E7DFD3]/85">
          <span className="uppercase tracking-wider text-xs text-[#14B8A6] font-semibold">
            {isWordChain ? 'Best Chain Streak' : 'Discovered Elements'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-lg font-bold text-[#F4EFE6]">
            {isWordChain ? wordChainBestStreak : discoveredCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className={`inline-flex items-center gap-2.5 px-6 py-3 rounded-lg active:scale-[0.98] font-display font-bold text-base tracking-wide focus-visible:outline-2 focus-visible:outline-[#F4EFE6] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isWordChain
                ? 'bg-[#14B8A6] hover:bg-[#2DD4BF] text-[#081214] shadow-[0_6px_22px_rgba(20,184,166,0.3)]'
                : 'bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] shadow-[0_6px_22px_rgba(224,122,56,0.3)]'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isWordChain ? 'Start Word Chain' : 'Start Crafting'}</span>
          </button>

          <div className="inline-flex items-center gap-2 text-xs text-[#94A3B8] px-2">
            <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>{isWordChain ? 'Powered by Gemini Word Duel' : 'Powered by Gemini Synthesis'}</span>
          </div>
        </div>
      </div>

      {/* Single Flat Control Hint Line & Quiet Legal Link */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs sm:text-sm text-[#94A3B8] tracking-wide">
        <div>
          {isWordChain ? (
            <>
              <span>Link Words by Final Letter</span>
              <span className="mx-2 opacity-50" aria-hidden="true">·</span>
              <span>No Repeated Words</span>
              <span className="mx-2 opacity-50" aria-hidden="true">·</span>
              <span>Esc Title Screen</span>
            </>
          ) : (
            <>
              <span>Drag or Tap Two Elements to Combine</span>
              <span className="mx-2 opacity-50" aria-hidden="true">·</span>
              <span>Double-Click Token to Duplicate</span>
              <span className="mx-2 opacity-50" aria-hidden="true">·</span>
              <span>Esc Pause</span>
            </>
          )}
        </div>

        {onOpenPrivacyPolicy ? (
          <button
            type="button"
            data-testid="title-privacy-policy-btn"
            onClick={onOpenPrivacyPolicy}
            className="text-xs text-[#94A3B8] hover:text-[#F4EFE6] underline underline-offset-4 decoration-[#94A3B8]/40 hover:decoration-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Privacy Policy
          </button>
        ) : (
          <a
            href="/privacy.html"
            className="text-xs text-[#94A3B8] hover:text-[#F4EFE6] underline underline-offset-4 decoration-[#94A3B8]/40 hover:decoration-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
          >
            Privacy Policy
          </a>
        )}
      </div>
    </div>
  );
};

