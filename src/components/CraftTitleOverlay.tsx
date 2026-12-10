import type { FC } from 'react';
import {
  ArrowRight,
  Flame,
  HelpCircle,
  Layers,
  Link2,
  Play,
  Rocket,
  Sparkles,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  highestUnlockedLevel?: number;
  wordChainBestStreak: number;
  muted: boolean;
  onSelectPack: (packId: StarterPackId) => void;
  onSelectWordChain: () => void;
  onStart: () => void;
  onOpenLevels?: () => void;
  onToggleMute: () => void;
  onOpenTutorial?: () => void;
  onOpenPrivacyPolicy?: () => void;
}

const PACK_ORDER: StarterPackId[] = ['culinary', 'startup', 'classic'];

const PACK_META: Record<StarterPackId, { badge: string; icon: FC<{ className?: string }> }> = {
  culinary: { badge: '100 Levels', icon: UtensilsCrossed },
  startup: { badge: '100 Levels', icon: Rocket },
  classic: { badge: '100 Levels', icon: Flame },
};

const WORD_CHAIN_PREVIEW = [
  { word: 'Ember', emoji: '🔥' },
  { word: 'River', emoji: '🏞️' },
  { word: 'Rocket', emoji: '🚀' },
];

export const CraftTitleOverlay: FC<CraftTitleOverlayProps> = ({
  selectedSection,
  packId,
  discoveredCount,
  highestUnlockedLevel = 1,
  wordChainBestStreak,
  muted,
  onSelectPack,
  onSelectWordChain,
  onStart,
  onOpenLevels,
  onToggleMute,
  onOpenTutorial,
  onOpenPrivacyPolicy,
}) => {
  const activePack = STARTER_PACKS[packId] ?? STARTER_PACKS[DEFAULT_STARTER_PACK_ID];
  const isWordChain = selectedSection === 'word-chain';

  return (
    <div className="relative w-screen h-[100dvh] overflow-y-auto bg-[#111620] text-[#F4EFE6] flex flex-col justify-between p-4 sm:p-8 gap-4">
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
        {onOpenTutorial && (
          <button
            type="button"
            data-testid="home-help-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenTutorial();
            }}
            aria-label="How to Play"
            title="How to Play"
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#181F2C] border border-[#14B8A6]/35 text-[#99F6E4] hover:bg-[#1E293B] hover:text-[#F4EFE6] focus-visible:outline-2 focus-visible:outline-[#14B8A6] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        )}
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

      {/* Main Focal Content Container */}
      <div className="relative z-10 w-full max-w-3xl my-auto flex flex-col gap-5 py-2">
        {/* Brand Header */}
        <div data-tour="home-brand" className="inline-block max-w-md">
          <svg
            viewBox="0 0 420 116"
            className="w-full max-w-[360px] h-auto mb-2"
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

          <p className="text-[#CBD5E1] text-sm sm:text-base leading-relaxed">
            {isWordChain
              ? 'Take turns linking English words by their final letter against an AI rival without repeating a word.'
              : activePack.description}
          </p>
        </div>

        {/* Step 1: Mode & Level Selector */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#94A3B8] tracking-wide">
            1. Choose Your Mode / Level
          </div>

          <div
            data-tour="home-modes"
            className="grid grid-cols-2 sm:grid-cols-4 gap-3"
            role="group"
            aria-label="Game mode and starter pack"
          >
            {PACK_ORDER.map((id) => {
              const pack = STARTER_PACKS[id];
              const isActive = !isWordChain && pack.id === activePack.id;
              const meta = PACK_META[id];
              const IconComp = meta.icon;

              return (
                <button
                  key={pack.id}
                  type="button"
                  data-testid={`pack-select-${pack.id}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectPack(pack.id)}
                  className={`flex flex-col items-start justify-between gap-2 p-3.5 rounded-xl border text-left transition-all cursor-pointer min-h-[78px] ${
                    isActive
                      ? 'bg-[#1D2838] border-[#E07A38] text-[#F4EFE6] shadow-[0_0_0_1px_rgba(224,122,56,0.45),0_8px_22px_rgba(0,0,0,0.35)]'
                      : 'bg-[#161D2A] border-[#F4EFE6]/12 text-[#CBD5E1] hover:text-[#F4EFE6] hover:bg-[#1C2535] hover:border-[#F4EFE6]/25'
                  }`}
                >
                  <div className="flex items-center justify-between w-full gap-2">
                    <IconComp
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#E07A38]' : 'text-[#94A3B8]'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-mono-tabular ${
                        isActive ? 'text-[#FBBF24]' : 'text-[#64748B]'
                      }`}
                    >
                      {meta.badge}
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm font-semibold leading-tight">
                    {pack.label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              data-testid="pack-select-word-chain"
              aria-pressed={isWordChain}
              onClick={onSelectWordChain}
              className={`flex flex-col items-start justify-between gap-2 p-3.5 rounded-xl border text-left transition-all cursor-pointer min-h-[78px] ${
                isWordChain
                  ? 'bg-[#12332D] border-[#14B8A6] text-[#F4EFE6] shadow-[0_0_0_1px_rgba(20,184,166,0.5),0_8px_22px_rgba(0,0,0,0.35)]'
                  : 'bg-[#161D2A] border-[#14B8A6]/30 text-[#CBD5E1] hover:text-[#F4EFE6] hover:bg-[#14272B] hover:border-[#14B8A6]/60'
              }`}
            >
              <div className="flex items-center justify-between w-full gap-2">
                <Link2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
                <span className="text-[11px] font-mono-tabular text-[#14B8A6]">1v1 Battle</span>
              </div>
              <span className="text-xs sm:text-sm font-semibold leading-tight">Word Chain</span>
            </button>
          </div>

          {/* Starter Preview Strip */}
          {isWordChain ? (
            <div
              data-testid="word-chain-title-preview"
              className="flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1] pt-1"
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
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1] pt-1">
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

        {/* Streak & Progress Summary */}
        <div>
          <div
            data-tour="home-progress"
            className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl bg-[#161D2A] border border-[#F4EFE6]/12 text-sm text-[#E7DFD3]"
          >
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold text-[#14B8A6]">
                {isWordChain ? 'Best Chain Streak' : 'Discovered Elements'}
              </span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span className="font-mono-tabular text-base font-bold text-[#F4EFE6]">
                {isWordChain ? wordChainBestStreak : discoveredCount}
              </span>
            </div>

            {!isWordChain && (
              <>
                <span aria-hidden="true" className="text-[#F4EFE6]/20">
                  |
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-[#FBBF24]">Unlocked Level</span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span className="font-mono-tabular text-base font-bold text-[#F4EFE6]">
                    {highestUnlockedLevel} / 100
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Step 2: Press Start */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#94A3B8] tracking-wide">2. Press Start</div>
          <div className="flex flex-wrap items-center gap-3">
            <div data-tour="home-start" className="inline-flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className={`inline-flex items-center gap-2.5 min-h-[48px] px-6 py-3 rounded-xl active:scale-[0.98] font-display font-bold text-base tracking-wide focus-visible:outline-2 focus-visible:outline-[#F4EFE6] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isWordChain
                    ? 'bg-[#14B8A6] hover:bg-[#2DD4BF] text-[#081214] shadow-[0_6px_22px_rgba(20,184,166,0.3)]'
                    : 'bg-[#E07A38] hover:bg-[#EA8A4B] text-[#111620] shadow-[0_6px_22px_rgba(224,122,56,0.3)]'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isWordChain ? 'Start Word Chain' : 'Start Crafting'}</span>
              </button>

              {!isWordChain && onOpenLevels && (
                <button
                  type="button"
                  data-testid="home-open-levels-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenLevels();
                  }}
                  className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 rounded-xl bg-[#12332D] hover:bg-[#17423B] border border-[#14B8A6]/60 text-[#99F6E4] hover:text-[#F4EFE6] active:scale-[0.98] font-display font-bold text-sm sm:text-base tracking-wide focus-visible:outline-2 focus-visible:outline-[#14B8A6] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-[#FBBF24]" />
                  <span>Play Levels (Lvl {highestUnlockedLevel})</span>
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-2 text-xs text-[#94A3B8] px-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>
                {isWordChain ? 'Powered by Gemini Word Duel' : 'Powered by Gemini Synthesis'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Single Flat Control Hint Line & Quiet Legal Link */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs sm:text-sm text-[#94A3B8] tracking-wide pt-2 border-t border-[#F4EFE6]/10">
        <div>
          {isWordChain ? (
            <>
              <span>Link Words by Final Letter</span>
              <span className="mx-2 opacity-50" aria-hidden="true">
                ·
              </span>
              <span>No Repeated Words</span>
              <span className="mx-2 opacity-50" aria-hidden="true">
                ·
              </span>
              <span>Esc Title Screen</span>
            </>
          ) : (
            <>
              <span>Drag or Tap Two Elements to Combine</span>
              <span className="mx-2 opacity-50" aria-hidden="true">
                ·
              </span>
              <span>Double-Click Token to Duplicate</span>
              <span className="mx-2 opacity-50" aria-hidden="true">
                ·
              </span>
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
