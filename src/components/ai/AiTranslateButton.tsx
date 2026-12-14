'use client';

import React, { useState } from 'react';
import { translateTexts } from '@/lib/ai/aiAssistClient';
import { AI_STRINGS, formatAiError } from '@/lib/ai/aiStrings';
import { useNafas } from '@/lib/store';
import { Languages, Loader2 } from 'lucide-react';

interface AiTranslateButtonProps {
  texts: string[];
  onTranslated: (translations: string[] | null) => void;
}

export const AiTranslateButton: React.FC<AiTranslateButtonProps> = ({
  texts,
  onTranslated,
}) => {
  const { language } = useNafas();
  const s = AI_STRINGS[language] || AI_STRINGS.ar;

  const [loading, setLoading] = useState(false);
  const [showingTranslated, setShowingTranslated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async () => {
    setError(null);

    if (showingTranslated) {
      setShowingTranslated(false);
      onTranslated(null);
      return;
    }

    setLoading(true);
    try {
      const res = await translateTexts(texts, language);
      if (!res.ok) {
        setError(formatAiError(res.code, language, res.message));
        return;
      }
      setShowingTranslated(true);
      onTranslated(res.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading}
        className="px-2.5 py-1 rounded-xl border border-[#62467D]/30 bg-[#62467D]/10 hover:bg-[#62467D]/15 text-[#62467D] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
      >
        {loading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{s.translating}</span>
          </>
        ) : (
          <>
            <Languages className="w-3.5 h-3.5" />
            <span>{showingTranslated ? s.showOriginal : s.translate}</span>
          </>
        )}
      </button>

      {error && (
        <span className="text-[11px] font-bold text-red-700" role="alert">
          {error}
        </span>
      )}
    </div>
  );
};
