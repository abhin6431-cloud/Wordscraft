import { useState, type FC } from 'react';
import { Check, Copy, ShieldCheck, X } from 'lucide-react';
import {
  MOBILE_PERF_NOTES,
  SECURITY_DATA_FLOW_STEPS,
  UNITY_SCORING_CSHARP,
} from '../game/unityScoringScript';

interface ScriptInspectorModalProps {
  onClose: () => void;
}

type InspectorTab = 'script' | 'security' | 'performance';

export const ScriptInspectorModal: FC<ScriptInspectorModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('script');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(UNITY_SCORING_CSHARP);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored cleanly in restricted contexts
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="script-inspector-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#0B0F17]/80"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-[#141923] border border-[#F4EFE6]/15 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#F4EFE6]/10 bg-[#181F2C]">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#14B8A6] shrink-0" />
            <div className="min-w-0">
              <h2
                id="script-inspector-title"
                className="font-display text-lg font-bold text-[#F4EFE6] truncate"
              >
                PlayerScoringSystem.cs · Unity C# Architecture
              </h2>
              <p className="text-xs text-[#94A3B8] truncate">
                Google Play quality reference · Null-guarded, zero-GC, HMAC-SHA256 verified
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#232C3D] hover:bg-[#2C374C] text-xs font-semibold text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy C# Script</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close script inspector"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tab Controls */}
        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-[#F4EFE6]/10 bg-[#111620]">
          <button
            type="button"
            onClick={() => setActiveTab('script')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'script'
                ? 'bg-[#232C3D] text-[#F4EFE6]'
                : 'text-[#94A3B8] hover:text-[#F4EFE6]'
            }`}
          >
            PlayerScoringSystem.cs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'security'
                ? 'bg-[#232C3D] text-[#F4EFE6]'
                : 'text-[#94A3B8] hover:text-[#F4EFE6]'
            }`}
          >
            Security Data Flow
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'performance'
                ? 'bg-[#232C3D] text-[#F4EFE6]'
                : 'text-[#94A3B8] hover:text-[#F4EFE6]'
            }`}
          >
            Mobile Performance Audit
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'script' && (
            <pre className="text-xs leading-relaxed font-mono text-[#E2E8F0] bg-[#0D1119] border border-[#F4EFE6]/10 rounded-lg p-4 overflow-x-auto select-text">
              <code>{UNITY_SCORING_CSHARP}</code>
            </pre>
          )}

          {activeTab === 'security' && (
            <div className="space-y-4">
              {SECURITY_DATA_FLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="p-4 rounded-lg bg-[#181F2C] border border-[#F4EFE6]/10"
                >
                  <div className="text-xs font-mono text-[#FBBF24] mb-1">
                    Stage {item.step}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#F4EFE6] mb-1.5">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#CBD5E1] leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'performance' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {MOBILE_PERF_NOTES.map((note) => (
                <div
                  key={note.title}
                  className="p-4 rounded-lg bg-[#181F2C] border border-[#F4EFE6]/10"
                >
                  <h3 className="font-display text-base font-bold text-[#14B8A6] mb-1.5">
                    {note.title}
                  </h3>
                  <p className="text-sm text-[#CBD5E1] leading-relaxed">{note.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
