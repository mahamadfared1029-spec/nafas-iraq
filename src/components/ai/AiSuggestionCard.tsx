'use client';

import React from 'react';
import { CATEGORY_INFO } from '@/lib/constants';
import { ReportAiSuggestion } from '@/lib/ai/aiAssistClient';
import { AI_STRINGS } from '@/lib/ai/aiStrings';
import { Language } from '@/types';
import { AlertTriangle, Check, ShieldAlert, Sparkles, X } from 'lucide-react';

interface AiSuggestionCardProps {
  suggestion: ReportAiSuggestion;
  language: Language;
  onApply: (suggestion: ReportAiSuggestion) => void;
  onDismiss: () => void;
}

export const AiSuggestionCard: React.FC<AiSuggestionCardProps> = ({
  suggestion,
  language,
  onApply,
  onDismiss,
}) => {
  const s = AI_STRINGS[language] || AI_STRINGS.ar;
  const catInfo = CATEGORY_INFO[suggestion.category];
  const categoryLabel = catInfo
    ? language === 'ku'
      ? catInfo.labelKu
      : language === 'en'
      ? catInfo.labelEn
      : catInfo.labelAr
    : suggestion.category;

  const confidenceLabel =
    suggestion.confidence === 'high'
      ? s.confidenceHigh
      : suggestion.confidence === 'medium'
      ? s.confidenceMedium
      : s.confidenceLow;

  const severityLabel = s.severityLabels[suggestion.severity] || suggestion.severity;

  return (
    <div
      className="rounded-2xl border border-[#62467D]/30 bg-nafas-sand p-4 space-y-3 text-xs shadow-sm"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-black text-[#62467D]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{s.aiSuggestionsHeading}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1 rounded-lg text-nafas-neutral-slate hover:text-nafas-silt hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
          aria-label={s.dismiss}
          title={s.dismiss}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {suggestion.isEnvironmentalIssue === false && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{s.notEnvironmentalWarning}</span>
        </div>
      )}

      {suggestion.isHazardous && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 font-bold flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>
            {s.hazardFlagged}
            {suggestion.hazardNote ? `: ${suggestion.hazardNote}` : ''}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <span className="px-2.5 py-1 rounded-full bg-white border border-nafas-reed/25 text-nafas-silt font-bold">
          {s.categoryLabel}: {categoryLabel}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white border border-nafas-reed/25 text-nafas-silt font-bold">
          {s.severityLabel}: {severityLabel}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#62467D]/10 border border-[#62467D]/25 text-[#62467D] font-bold">
          {s.confidenceLabel}: {confidenceLabel}
        </span>
      </div>

      {suggestion.transcript && (
        <div className="p-2.5 rounded-xl bg-white/80 border border-nafas-reed/20 space-y-1">
          <span className="font-bold text-nafas-neutral-slate block">{s.transcriptLabel}</span>
          <p className="text-nafas-silt leading-relaxed">{suggestion.transcript}</p>
        </div>
      )}

      <div className="p-3 rounded-xl bg-white border border-nafas-reed/20 space-y-1.5">
        <div>
          <span className="font-bold text-nafas-neutral-slate">{s.titlePreviewLabel} </span>
          <span className="font-bold text-nafas-silt">{suggestion.title}</span>
        </div>
        <div>
          <span className="font-bold text-nafas-neutral-slate block">
            {s.descriptionPreviewLabel}
          </span>
          <p className="text-nafas-silt leading-relaxed">{suggestion.description}</p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onDismiss}
          className="px-3 py-1.5 rounded-xl border border-nafas-reed/30 bg-white hover:bg-gray-50 text-nafas-silt font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
        >
          {s.dismiss}
        </button>
        <button
          type="button"
          onClick={() => onApply(suggestion)}
          className="px-3.5 py-1.5 rounded-xl bg-[#62467D] hover:bg-[#513769] text-white font-bold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D] focus-visible:ring-offset-1"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{s.applySuggestions}</span>
        </button>
      </div>
    </div>
  );
};
