import { Language, SeverityLevel } from '@/types';

export interface AiUiStrings {
  poweredByGemini: string;
  analyzePhoto: string;
  analyzingPhoto: string;
  aiSuggestionsHeading: string;
  applySuggestions: string;
  dismiss: string;
  notEnvironmentalWarning: string;
  hazardFlagged: string;
  categoryLabel: string;
  severityLabel: string;
  confidenceLabel: string;
  confidenceHigh: string;
  confidenceMedium: string;
  confidenceLow: string;
  severityLabels: Record<SeverityLevel, string>;
  transcriptLabel: string;
  titlePreviewLabel: string;
  descriptionPreviewLabel: string;
  recordVoice: string;
  stopRecording: string;
  recordingTimer: string;
  micDenied: string;
  recorderUnsupported: string;
  transcribingVoice: string;
  voiceHint: string;
  translate: string;
  showOriginal: string;
  translating: string;
  errNotConfigured: string;
  errAuthRequired: string;
  errQuotaExceeded: string;
  errRateLimited: string;
  errNetwork: string;
  errGeneric: string;
}

export const AI_STRINGS: Record<Language, AiUiStrings> = {
  ar: {
    poweredByGemini: 'مدعوم بـ Gemini',
    analyzePhoto: 'تحليل الصورة بالذكاء الاصطناعي',
    analyzingPhoto: 'جارٍ تحليل الصورة...',
    aiSuggestionsHeading: 'اقتراحات المساعد الذكي (راجعها قبل التطبيق)',
    applySuggestions: 'تطبيق الاقتراحات',
    dismiss: 'تجاهل',
    notEnvironmentalWarning:
      'لم يظهر في الصورة تلوث أو مشكلة بيئية واضحة؛ تأكد من رفع الصورة الصحيحة قبل الإرسال.',
    hazardFlagged: 'تنبيه خطورة محتملة',
    categoryLabel: 'التصنيف المقترح',
    severityLabel: 'الخطورة',
    confidenceLabel: 'الثقة',
    confidenceHigh: 'عالية',
    confidenceMedium: 'متوسطة',
    confidenceLow: 'منخفضة',
    severityLabels: {
      low: 'منخفضة',
      medium: 'متوسطة',
      high: 'عالية',
      critical: 'حرجة',
    },
    transcriptLabel: 'النص المفرّغ من التسجيل:',
    titlePreviewLabel: 'العنوان المقترح:',
    descriptionPreviewLabel: 'الوصف المقترح:',
    recordVoice: 'سجّل بلاغاً صوتياً',
    stopRecording: 'إيقاف التسجيل',
    recordingTimer: 'جارٍ التسجيل',
    micDenied: 'تعذّر الوصول إلى الميكروفون. يرجى منح الإذن من المتصفح ثم المحاولة مجدداً.',
    recorderUnsupported: 'متصفحك الحالي لا يدعم التسجيل الصوتي المباشر.',
    transcribingVoice: 'جارٍ تفريغ الصوت وتنسيق البلاغ...',
    voiceHint: 'تحدث بالعربية أو الكردية أو الإنجليزية (حتى 60 ثانية) ليقوم Gemini بتعبئة مسودة البلاغ.',
    translate: 'ترجمة',
    showOriginal: 'عرض النص الأصلي',
    translating: 'جارٍ الترجمة...',
    errNotConfigured:
      'خدمة المساعد الذكي جاهزة وبانتظار تفعيل دالة ai-assist ومفتاح GEMINI_API_KEY في Supabase.',
    errAuthRequired: 'يرجى تسجيل الدخول بحسابك لاستخدام ميزات الذكاء الاصطناعي.',
    errQuotaExceeded: 'وصلت إلى الحد اليومي المسموح لهذه الميزة. يرجى المحاولة غداً.',
    errRateLimited: 'تم إرسال عدة طلبات بسرعة. يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
    errNetwork: 'تعذّر الاتصال بخدمة الذكاء الاصطناعي. يرجى التحقق من اتصال الإنترنت.',
    errGeneric: 'تعذّر إتمام الطلب الذكي حالياً. يمكنك المتابعة يدوياً.',
  },
  ku: {
    poweredByGemini: 'پشتگیریکراو بە Gemini',
    analyzePhoto: 'شیکردنەوەی وێنە بە زیرەکی دەستکرد',
    analyzingPhoto: 'وێنەکە شیدەکرێتەوە...',
    aiSuggestionsHeading: 'پێشنیارەکانی یاریدەدەری زیرەک (پێش جێبەجێکردن پێداچوونەوەی بکە)',
    applySuggestions: 'جێبەجێکردنی پێشنیارەکان',
    dismiss: 'لابردن',
    notEnvironmentalWarning:
      'لە وێنەکەدا کێشەیەکی ژینگەیی ڕوون دیار نییە؛ تکایە پێش ناردن دڵنیابە لە وێنەی دروست.',
    hazardFlagged: 'ئاگادارکردنەوەی مەترسی ئەگەری',
    categoryLabel: 'پۆلێنکردن',
    severityLabel: 'توندی',
    confidenceLabel: 'دڵنیایی',
    confidenceHigh: 'بەرز',
    confidenceMedium: 'مامناوەند',
    confidenceLow: 'نزم',
    severityLabels: {
      low: 'نزم',
      medium: 'مامناوەند',
      high: 'بەرز',
      critical: 'مەترسیدار',
    },
    transcriptLabel: 'دەقی تۆمارکراو:',
    titlePreviewLabel: 'ناونیشانی پێشنیارکراو:',
    descriptionPreviewLabel: 'وەسفی پێشنیارکراو:',
    recordVoice: 'تۆمارکردنی ڕاپۆرتی دەنگی',
    stopRecording: 'وەستاندنی تۆمارکردن',
    recordingTimer: 'تۆماردەکرێت',
    micDenied: 'نەتوانرا دەست بە مایکرۆفۆن بگات. تکایە مۆڵەتی وێبگەڕەکە بدە و دووبارە هەوڵبدە.',
    recorderUnsupported: 'وێبگەڕەکەت پشتگیری تۆمارکردنی دەنگی ڕاستەوخۆ ناکات.',
    transcribingVoice: 'دەنگەکە دەکرێت بە نووسین و ڕێکدەخرێت...',
    voiceHint:
      'بە عەرەبی یان کوردی یان ئینگلیزی قسە بکە (تا ٦٠ چرکە) تا Gemini ڕەشنووسی ڕاپۆرتەکە ئامادە بکات.',
    translate: 'وەرگێڕان',
    showOriginal: 'پیشاندانی دەقی ڕەسەن',
    translating: 'وەردەگێڕدرێت...',
    errNotConfigured:
      'خزمەتگوزاری زیرەکی دەستکرد ئامادەیە و چاوەڕێی چالاککردنی ai-assist و GEMINI_API_KEY دەکات لە Supabase.',
    errAuthRequired: 'تکایە بچۆ ژوورەوە بە هەژمارەکەت بۆ بەکارهێنانی تایبەتمەندییەکانی زیرەکی دەستکرد.',
    errQuotaExceeded: 'گەیشتیتە سنووری ڕۆژانەی ڕێگەپێدراو. تکایە سبەی هەوڵبدەرەوە.',
    errRateLimited: 'داواکاری زۆر بە خێرایی نێردرا. تکایە خولەکێک چاوەڕوان بە.',
    errNetwork: 'پەیوەندی بە خزمەتگوزاری زیرەکی دەستکردەوە نەکرا. تکایە هێڵی ئینتەرنێت بپشکنە.',
    errGeneric: 'لە ئێستادا نەتوانرا داواکارییەکە جێبەجێ بکرێت. دەتوانیت بە دەستی بەردەوام بیت.',
  },
  en: {
    poweredByGemini: 'Powered by Gemini',
    analyzePhoto: 'Analyze photo with AI',
    analyzingPhoto: 'Analyzing photo...',
    aiSuggestionsHeading: 'AI Suggestions (review before applying)',
    applySuggestions: 'Apply suggestions',
    dismiss: 'Dismiss',
    notEnvironmentalWarning:
      'The photo does not clearly show an environmental issue; please verify the image before submitting.',
    hazardFlagged: 'Potential hazard flagged',
    categoryLabel: 'Suggested category',
    severityLabel: 'Severity',
    confidenceLabel: 'Confidence',
    confidenceHigh: 'High',
    confidenceMedium: 'Medium',
    confidenceLow: 'Low',
    severityLabels: {
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      critical: 'Critical',
    },
    transcriptLabel: 'Voice transcript:',
    titlePreviewLabel: 'Suggested title:',
    descriptionPreviewLabel: 'Suggested description:',
    recordVoice: 'Record voice report',
    stopRecording: 'Stop recording',
    recordingTimer: 'Recording',
    micDenied: 'Microphone access was denied. Allow microphone permission in your browser and retry.',
    recorderUnsupported: 'Audio recording is not supported in this browser.',
    transcribingVoice: 'Transcribing and structuring report...',
    voiceHint: 'Speak in Arabic, Kurdish, or English (up to 60s) to draft a structured report.',
    translate: 'Translate',
    showOriginal: 'Show original',
    translating: 'Translating...',
    errNotConfigured:
      'Gemini AI Assist is ready and awaiting ai-assist deployment and GEMINI_API_KEY in Supabase.',
    errAuthRequired: 'Please sign in to your account to use Gemini AI features.',
    errQuotaExceeded: 'Daily usage limit reached for this AI feature. Please try again tomorrow.',
    errRateLimited: 'Too many requests in a short time. Please wait a minute and retry.',
    errNetwork: 'Could not reach the AI service. Please check your internet connection.',
    errGeneric: 'Could not complete the AI request right now. You can continue manually.',
  },
};

export function formatAiError(
  code: string,
  language: Language,
  serverMessage?: string
): string {
  const s = AI_STRINGS[language] || AI_STRINGS.ar;
  switch (code) {
    case 'NOT_CONFIGURED':
    case 'GEMINI_NOT_CONFIGURED':
      return s.errNotConfigured;
    case 'AUTH_REQUIRED':
      return s.errAuthRequired;
    case 'QUOTA_EXCEEDED':
      return s.errQuotaExceeded;
    case 'RATE_LIMITED':
      return s.errRateLimited;
    case 'NETWORK_ERROR':
      return s.errNetwork;
    default:
      if (language === 'ar' && serverMessage) return serverMessage;
      return s.errGeneric;
  }
}
