import { useState, type FC } from 'react';
import { Flag, ShieldAlert, X } from 'lucide-react';

interface ReportElementModalProps {
  elementName: string;
  elementEmoji: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

const REPORT_REASONS = [
  'Inappropriate',
  'Offensive',
  'Nonsensical',
  'Other',
] as const;

export const ReportElementModal: FC<ReportElementModalProps> = ({
  elementName,
  elementEmoji,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-element-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0F17]/80"
    >
      <div className="w-full max-w-md rounded-xl bg-[#181F2C] border border-[#F4EFE6]/15 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2A171B] border border-[#EF4444]/35 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4 text-[#FCA5A5]" />
            </div>
            <div className="min-w-0">
              <h2
                id="report-element-title"
                className="font-display text-lg font-bold text-[#F4EFE6] truncate"
              >
                Report / Hide Element
              </h2>
              <p className="text-xs text-[#CBD5E1] truncate">
                {elementEmoji} {elementName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel report"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#94A3B8] hover:text-[#F4EFE6] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#94A3B8] mb-4">
          Hide this discovered element from your workshop and flag it for safety review. Only the
          element label is sent; no personal data is collected.
        </p>

        <div className="grid grid-cols-2 gap-2 mb-5" role="radiogroup" aria-label="Report reason">
          {REPORT_REASONS.map((option) => {
            const active = reason === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setReason(option)}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2A171B] border-[#EF4444]/60 text-[#FECACA]'
                    : 'bg-[#111620] border-[#F4EFE6]/12 text-[#CBD5E1] hover:border-[#F4EFE6]/25'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-xs font-semibold text-[#E7DFD3] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-report-hide"
            onClick={() => onConfirm(reason)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report & Hide Element</span>
          </button>
        </div>
      </div>
    </div>
  );
};
