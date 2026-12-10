import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FC } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Hand, Sparkles } from 'lucide-react';
import {
  computeSpotlightLayout,
  type ComputedSpotlightLayout,
  type SpotlightStep,
} from '../game/spotlightTutorial';

interface SpotlightTutorialProps {
  isOpen: boolean;
  steps: SpotlightStep[];
  onComplete: () => void;
  onSkip: () => void;
}

function layoutsMatch(
  a: ComputedSpotlightLayout | null,
  b: ComputedSpotlightLayout | null
): boolean {
  if (!a || !b) return a === b;
  return (
    a.spotlight.top === b.spotlight.top &&
    a.spotlight.left === b.spotlight.left &&
    a.spotlight.width === b.spotlight.width &&
    a.spotlight.height === b.spotlight.height &&
    a.tooltip.top === b.tooltip.top &&
    a.tooltip.left === b.tooltip.left &&
    a.tooltip.width === b.tooltip.width &&
    a.tooltip.placement === b.tooltip.placement
  );
}

export const SpotlightTutorial: FC<SpotlightTutorialProps> = ({
  isOpen,
  steps,
  onComplete,
  onSkip,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [layout, setLayout] = useState<ComputedSpotlightLayout | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const scrolledStepRef = useRef<string | null>(null);

  // Reset to step 0 whenever the tour opens
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setLayout(null);
      completedRef.current = false;
      scrolledStepRef.current = null;
    }
  }, [isOpen, steps]);

  const currentStep = isOpen && stepIndex < steps.length ? steps[stepIndex] : null;
  const isLastStep = stepIndex >= steps.length - 1;

  const advanceStep = useCallback(() => {
    if (completedRef.current) return;
    if (stepIndex + 1 >= steps.length) {
      completedRef.current = true;
      onComplete();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  }, [stepIndex, steps.length, onComplete]);

  const measureTarget = useCallback(() => {
    if (!currentStep || typeof window === 'undefined') {
      setLayout(null);
      return;
    }

    const targetEl = document.querySelector<HTMLElement>(currentStep.targetSelector);
    if (!targetEl) {
      return;
    }

    const rect = targetEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const measuredTooltipHeight = tooltipRef.current?.offsetHeight || 176;

    const nextLayout = computeSpotlightLayout(
      {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      },
      { width: vw, height: vh },
      measuredTooltipHeight,
      currentStep.spotlightPadding ?? 8,
      16
    );

    setLayout((prev) => (layoutsMatch(prev, nextLayout) ? prev : nextLayout));
  }, [currentStep]);

  // Keep cutout pixel-locked to target element via immediate scroll check + rAF loop + ResizeObserver
  useLayoutEffect(() => {
    if (!currentStep || typeof window === 'undefined') return;

    const targetEl = document.querySelector<HTMLElement>(currentStep.targetSelector);
    if (targetEl && scrolledStepRef.current !== currentStep.id) {
      scrolledStepRef.current = currentStep.id;
      const rect = targetEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isGenuinelyOutOfView =
        rect.top < 0 || rect.bottom > vh || rect.left < 0 || rect.right > vw;
      if (isGenuinelyOutOfView) {
        try {
          targetEl.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
        } catch {
          targetEl.scrollIntoView();
        }
      }
    }

    measureTarget();

    let rafId = 0;
    const tick = () => {
      measureTarget();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    const onUpdate = () => measureTarget();
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);
    window.visualViewport?.addEventListener('resize', onUpdate);
    window.visualViewport?.addEventListener('scroll', onUpdate);

    let observer: ResizeObserver | null = null;
    if (targetEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onUpdate);
      observer.observe(targetEl);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
      window.visualViewport?.removeEventListener('resize', onUpdate);
      window.visualViewport?.removeEventListener('scroll', onUpdate);
      observer?.disconnect();
    };
  }, [currentStep, measureTarget]);

  // Action-step (or allowTargetClick info-step) gate: advance/complete when player taps the highlighted element
  useEffect(() => {
    if (!currentStep) return;
    const allowsDirectTargetTap =
      currentStep.interaction === 'action' || Boolean(currentStep.allowTargetClick);
    if (!allowsDirectTargetTap) return;

    const targetEl = document.querySelector<HTMLElement>(currentStep.targetSelector);
    if (!targetEl) return;

    const handleTargetAction = (event: Event) => {
      // If the highlighted target is a container (e.g. a button group), only advance when a button/control inside it is tapped
      const clickedEl = event.target as HTMLElement | null;
      if (
        targetEl.tagName !== 'BUTTON' &&
        targetEl.tagName !== 'A' &&
        targetEl.tagName !== 'INPUT' &&
        targetEl.tagName !== 'TEXTAREA' &&
        clickedEl &&
        !clickedEl.closest('button, a, input, textarea, [role="button"]')
      ) {
        return;
      }

      window.setTimeout(() => {
        advanceStep();
      }, 0);
    };

    const isInput =
      targetEl.tagName === 'INPUT' ||
      targetEl.tagName === 'TEXTAREA' ||
      targetEl.getAttribute('contenteditable') === 'true';

    targetEl.addEventListener('click', handleTargetAction, true);
    if (isInput) {
      targetEl.addEventListener('focus', handleTargetAction, true);
      targetEl.addEventListener('pointerdown', handleTargetAction, true);
    }

    return () => {
      targetEl.removeEventListener('click', handleTargetAction, true);
      if (isInput) {
        targetEl.removeEventListener('focus', handleTargetAction, true);
        targetEl.removeEventListener('pointerdown', handleTargetAction, true);
      }
    };
  }, [currentStep, advanceStep]);

  // Block Escape / keyboard shortcuts from leaking behind the tour
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen]);

  if (!isOpen || !currentStep || !layout || typeof document === 'undefined') return null;

  const { spotlight, tooltip } = layout;
  const spotRight = spotlight.left + spotlight.width;
  const spotBottom = spotlight.top + spotlight.height;
  const shouldBlockInsideCutout =
    currentStep.interaction === 'info' && !currentStep.allowTargetClick;

  const stopBackgroundInteraction = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const overlay = (
    <div
      data-testid="spotlight-tutorial"
      data-step-id={currentStep.id}
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-step-title"
      className="fixed inset-0 z-[60] pointer-events-none"
    >
      {/* 4 Dark Backdrop Shields forming a true interactive cutout (rgba(0,0,0,0.78)) */}
      <div
        aria-hidden="true"
        onClick={stopBackgroundInteraction}
        onPointerDown={stopBackgroundInteraction}
        className="fixed left-0 right-0 top-0 bg-black/78 pointer-events-auto"
        style={{ height: `${spotlight.top}px` }}
      />
      <div
        aria-hidden="true"
        onClick={stopBackgroundInteraction}
        onPointerDown={stopBackgroundInteraction}
        className="fixed left-0 right-0 bottom-0 bg-black/78 pointer-events-auto"
        style={{ top: `${spotBottom}px` }}
      />
      <div
        aria-hidden="true"
        onClick={stopBackgroundInteraction}
        onPointerDown={stopBackgroundInteraction}
        className="fixed left-0 bg-black/78 pointer-events-auto"
        style={{
          top: `${spotlight.top}px`,
          width: `${spotlight.left}px`,
          height: `${spotlight.height}px`,
        }}
      />
      <div
        aria-hidden="true"
        onClick={stopBackgroundInteraction}
        onPointerDown={stopBackgroundInteraction}
        className="fixed right-0 bg-black/78 pointer-events-auto"
        style={{
          top: `${spotlight.top}px`,
          left: `${spotRight}px`,
          height: `${spotlight.height}px`,
        }}
      />

      {/* On pure info steps, block clicks inside the spotlight too so users advance strictly via "Got it" */}
      {shouldBlockInsideCutout && (
        <div
          aria-hidden="true"
          data-testid="spotlight-info-blocker"
          onClick={stopBackgroundInteraction}
          onPointerDown={stopBackgroundInteraction}
          className="fixed pointer-events-auto rounded-xl"
          style={{
            top: `${spotlight.top}px`,
            left: `${spotlight.left}px`,
            width: `${spotlight.width}px`,
            height: `${spotlight.height}px`,
          }}
        />
      )}

      {/* Glowing Emerald/Teal Spotlight Cutout Ring */}
      <div
        aria-hidden="true"
        data-testid="spotlight-cutout"
        className="fixed pointer-events-none rounded-xl border-2 border-[#14B8A6] shadow-[0_0_0_3px_rgba(20,184,166,0.22),0_0_26px_rgba(20,184,166,0.55)]"
        style={{
          top: `${spotlight.top}px`,
          left: `${spotlight.left}px`,
          width: `${spotlight.width}px`,
          height: `${spotlight.height}px`,
        }}
      />

      {/* Mobile-Safe Floating Tooltip Card */}
      <div
        ref={tooltipRef}
        data-testid="spotlight-tooltip"
        className="fixed z-[62] pointer-events-auto rounded-xl bg-[#131C28] border border-[#14B8A6]/45 p-4 text-[#F4EFE6] shadow-[0_20px_50px_rgba(0,0,0,0.78)]"
        style={{
          top: `${tooltip.top}px`,
          left: `${tooltip.left}px`,
          width: `${tooltip.width}px`,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span
            data-testid="spotlight-step-badge"
            className="inline-flex items-center gap-1.5 text-xs font-mono-tabular font-semibold text-[#14B8A6]"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>
              Step {stepIndex + 1} of {steps.length}
            </span>
          </span>

          <div className="flex items-center gap-1" aria-hidden="true">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-4 bg-[#14B8A6]'
                    : idx < stepIndex
                      ? 'w-1.5 bg-[#14B8A6]/50'
                      : 'w-1.5 bg-[#F4EFE6]/20'
                }`}
              />
            ))}
          </div>
        </div>

        <h3
          id="spotlight-step-title"
          className="font-display text-base font-bold text-[#F4EFE6] leading-snug"
        >
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
          {currentStep.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="spotlight-skip-btn"
            onClick={onSkip}
            className="text-xs font-medium text-[#94A3B8] hover:text-[#F4EFE6] underline underline-offset-4 decoration-[#94A3B8]/40 hover:decoration-[#F4EFE6] transition-colors whitespace-nowrap cursor-pointer"
          >
            Skip Tour
          </button>

          {currentStep.interaction === 'info' ? (
            <button
              type="button"
              data-testid="spotlight-next-btn"
              onClick={advanceStep}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#14B8A6] hover:bg-[#2DD4BF] text-[#081214] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Got it</span>
              {!isLastStep && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <span
              data-testid="spotlight-action-hint"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#12332D] border border-[#14B8A6]/45 text-xs font-semibold text-[#99F6E4] whitespace-nowrap"
            >
              <Hand className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
              <span>{currentStep.actionHint || 'Tap the highlighted button'}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
};
