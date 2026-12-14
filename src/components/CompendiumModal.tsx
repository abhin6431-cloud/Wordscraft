import type { FC } from 'react';
import { BookOpen, Flag, X } from 'lucide-react';
import { isStarterElement, normalizeElementId, type CraftRecipe } from '../game/craftEngine';

interface CompendiumModalProps {
  recipes: CraftRecipe[];
  hiddenElementIds?: string[];
  onReportElement?: (elementName: string, elementEmoji: string) => void;
  onClose: () => void;
}

export const CompendiumModal: FC<CompendiumModalProps> = ({
  recipes,
  hiddenElementIds = [],
  onReportElement,
  onClose,
}) => {
  const hiddenSet = new Set(hiddenElementIds.map(normalizeElementId));
  const visibleRecipes = recipes.filter(
    (recipe) => !hiddenSet.has(normalizeElementId(recipe.resultName))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compendium-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0B0F17]/80"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-xl bg-[#141923] border border-[#F4EFE6]/15 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#F4EFE6]/10 bg-[#181F2C]">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#FBBF24]" />
            <div>
              <h2 id="compendium-title" className="font-display text-lg font-bold text-[#F4EFE6]">
                Recipe Compendium
              </h2>
              <p className="text-xs text-[#94A3B8]">
                <span className="font-mono-tabular">{visibleRecipes.length}</span> discovered synthesis{' '}
                {visibleRecipes.length === 1 ? 'formula' : 'formulas'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close recipe compendium"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#111620] hover:bg-[#232C3D] border border-[#F4EFE6]/15 text-[#F4EFE6] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {visibleRecipes.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#94A3B8]">
              Combine any two elements on the workbench to record your first recipe.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleRecipes.map((recipe) => (
                <div
                  key={recipe.pairKey}
                  className="p-3.5 rounded-lg bg-[#181F2C] border border-[#F4EFE6]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 flex-wrap text-sm font-medium text-[#F4EFE6]">
                    <span className="text-[#CBD5E1]">{recipe.first}</span>
                    <span className="text-[#94A3B8]">+</span>
                    <span className="text-[#CBD5E1]">{recipe.second}</span>
                    <span className="text-[#E07A38] font-bold">=</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#FBBF24]">
                      <span>{recipe.resultEmoji}</span>
                      <span>{recipe.resultName}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <div className="text-xs text-[#94A3B8] sm:text-right">{recipe.lore}</div>
                    {onReportElement && !isStarterElement(recipe.resultName) && (
                      <button
                        type="button"
                        onClick={() => onReportElement(recipe.resultName, recipe.resultEmoji)}
                        aria-label={`Report or hide ${recipe.resultName}`}
                        title="Report/Hide Element"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[#111620] hover:bg-[#2A171B] border border-[#F4EFE6]/12 text-[#94A3B8] hover:text-[#FCA5A5] shrink-0 transition-colors cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
