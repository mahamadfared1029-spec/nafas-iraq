'use client';

import React, { useState, useEffect } from 'react';
import { useNafas } from '@/lib/store';
import { IRAQ_GOVERNORATES, CATEGORY_INFO } from '@/lib/constants';
import { PollutionCategory, SeverityLevel } from '@/types';
import { nafasReports } from '@/lib/reports/reportService';
import {
  compressImageForAiAnalysis,
  IMAGE_ACCEPT_ATTR,
  MAX_IMAGE_UPLOAD_BYTES,
  validateAndSanitizeImage,
} from '@/lib/security/imageUploadValidator';
import { sanitizeAndTrim, sanitizeTextInput } from '@/lib/security/inputSanitizer';
import { callAiAssist, ReportAiSuggestion } from '@/lib/ai/aiAssistClient';
import { AI_STRINGS, formatAiError } from '@/lib/ai/aiStrings';
import { AiSuggestionCard } from '@/components/ai/AiSuggestionCard';
import { VoiceReportRecorder } from '@/components/ai/VoiceReportRecorder';
import { useDirectionalSlide, useErrorShake } from '@/lib/ui/motionHacks';
import { 
  X, 
  MapPin, 
  Camera, 
  AlertTriangle, 
  ShieldAlert, 
  CheckCircle2, 
  Copy, 
  Navigation,
  Loader2,
  Trash2,
  Check,
  Edit3,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCoords?: { lat: number; lng: number; governorateId: string } | null;
}

export const ReportSubmissionModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  initialCoords
}) => {
  const { addReport, t, passport, language } = useNafas();
  const aiStrings = AI_STRINGS[language] || AI_STRINGS.ar;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [governorateId, setGovernorateId] = useState<string>('baghdad');
  const [neighborhood, setNeighborhood] = useState<string>('');
  const [category, setCategory] = useState<PollutionCategory>('garbage');
  const [severity, setSeverity] = useState<SeverityLevel>('medium');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [reportedBy, setReportedBy] = useState<string>(passport.userName);
  
  // Real coordinates state (strictly null until explicitly acquired or chosen)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<'gps' | 'manual_picker' | 'initial_coords' | 'governorate_center_approximate' | null>(null);
  const [accuracyM, setAccuracyM] = useState<number | undefined>(undefined);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState('جارٍ الاتصال...');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [gpsIsError, setGpsIsError] = useState(false);

  // Manual coordinate input fields
  const [manualMode, setManualMode] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [approximateAck, setApproximateAck] = useState(false);

  // Real image upload state (no stock photo fallbacks)
  const [imagePreview, setImagePreview] = useState<string>('');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [imageFileSize, setImageFileSize] = useState<number>(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [isHazardousDetected, setIsHazardousDetected] = useState<boolean>(false);
  const [submittedTracking, setSubmittedTracking] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<ReportAiSuggestion | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const { shakeClassName: formShakeClass, shakeKey: formShakeKey } = useErrorShake(formError);
  const stepSlideClass = useDirectionalSlide(step);

  // Reset or initialize state cleanly whenever the modal opens or initialCoords change
  useEffect(() => {
    if (isOpen) {
      if (initialCoords && typeof initialCoords.lat === 'number' && typeof initialCoords.lng === 'number') {
        const roundedLat = Number(initialCoords.lat.toFixed(6));
        const roundedLng = Number(initialCoords.lng.toFixed(6));
        setCoords({ lat: roundedLat, lng: roundedLng });
        setLocationSource('initial_coords');
        setAccuracyM(undefined); // Clicked on map; do not fabricate GPS accuracy
        setManualLat(String(roundedLat));
        setManualLng(String(roundedLng));
        if (initialCoords.governorateId && initialCoords.governorateId !== 'pending_review') {
          setGovernorateId(initialCoords.governorateId);
        }
      } else {
        // Strict reset: no auto-assignment of Baghdad center
        setCoords(null);
        setLocationSource(null);
        setAccuracyM(undefined);
        setManualLat('');
        setManualLng('');
      }
      setManualMode(false);
      setApproximateAck(false);
      setGpsMessage(null);
      setFormError(null);
      setAiSuggestion(null);
      setAiBusy(false);
      setAiError(null);
      setStep(1);
    }
  }, [isOpen, initialCoords]);

  if (!isOpen) return null;

  // Real-time hazard keywords detection
  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = sanitizeTextInput(e.target.value, 1500, true);
    setDescription(val);
    const hazardKeywords = ['كيميائي', 'سام', 'إطارات', 'طبي', 'حقن', 'أسلاك', 'مستشفى', 'بطاريات', 'غاز', 'حريق'];
    const hasHazard = hazardKeywords.some(k => val.includes(k)) || category === 'burning';
    setIsHazardousDetected(hasHazard);
  };

  const handleCategoryChange = (cat: PollutionCategory) => {
    setCategory(cat);
    const catData = CATEGORY_INFO[cat];
    if (catData?.isHazardTrigger || cat === 'burning') {
      setIsHazardousDetected(true);
    } else {
      const hazardKeywords = ['كيميائي', 'سام', 'إطارات', 'طبي', 'حقن', 'أسلاك', 'مستشفى', 'بطاريات', 'غاز'];
      setIsHazardousDetected(hazardKeywords.some(k => description.includes(k)));
    }
  };

  // Find nearest Iraqi governorate from GPS coordinates
  const findNearestGovernorate = (lat: number, lng: number) => {
    let nearest = IRAQ_GOVERNORATES[0];
    let minDistSq = Infinity;
    const cosLat = Math.cos((lat * Math.PI) / 180);
    for (const gov of IRAQ_GOVERNORATES) {
      const dLat = gov.lat - lat;
      const dLng = (gov.lng - lng) * cosLat;
      const distSq = dLat * dLat + dLng * dLng;
      if (distSq < minDistSq) {
        minDistSq = distSq;
        nearest = gov;
      }
    }
    return nearest;
  };

  // Real device GPS acquisition (2-stage High-Accuracy + Automatic Network Fallback, preserves prior confirmed coords on failure)
  const handleAcquireGPS = async () => {
    setGpsIsError(false);

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setGpsIsError(true);
      setGpsMessage('تحديد الموقع يتطلب اتصالاً آمناً عبر HTTPS. يرجى فتح الموقع عبر رابط HTTPS أو تحديد الموقع يدوياً.');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsIsError(true);
      setGpsMessage('جهازك لا يدعم خاصية تحديد الموقع الجغرافي GPS.');
      return;
    }

    // Optional permission pre-check to guide user if denied
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        if (perm.state === 'denied') {
          setGpsIsError(true);
          setGpsMessage('إذن تحديد الموقع مرفوض في المتصفح. لتفعيله، اضغط على أيقونة القفل في شريط العنوان واسمح بالوصول إلى الموقع ثم أعد المحاولة.');
          return;
        }
      }
    } catch {
      // Ignore unsupported Permissions API implementations
    }

    setGpsLoading(true);
    setGpsStatusText('جارٍ الاتصال...');
    setGpsMessage(null);

    const onSuccess = (position: GeolocationPosition) => {
      const { latitude, longitude, accuracy } = position.coords;
      // Verify coordinates are within Iraqi territorial extent (28.5–38.5°N, 38.0–49.5°E)
      if (latitude < 28.5 || latitude > 38.5 || longitude < 38.0 || longitude > 49.5) {
        // Preserve any previously confirmed coordinates
        setGpsIsError(true);
        setGpsMessage('الموقع المقروء خارج نطاق العراق (قد يكون لديك VPN مفعّل). أوقف الـ VPN وأعد المحاولة أو حدّد الموقع يدوياً.');
        setGpsLoading(false);
        return;
      }

      const roundedLat = Number(latitude.toFixed(6));
      const roundedLng = Number(longitude.toFixed(6));
      const nearestGov = findNearestGovernorate(roundedLat, roundedLng);

      setCoords({ lat: roundedLat, lng: roundedLng });
      setManualLat(String(roundedLat));
      setManualLng(String(roundedLng));
      setAccuracyM(Math.round(accuracy));
      setLocationSource('gps');
      setGovernorateId(nearestGov.id);
      setGpsIsError(false);
      setGpsMessage(`تم التقاط الإحداثيات بنجاح (${nearestGov.nameAr}) بدقة ±${Math.round(accuracy)} متر.`);
      setGpsLoading(false);
    };

    const handleFinalError = (error: GeolocationPositionError) => {
      setGpsLoading(false);
      // Preserve any previously confirmed coordinates on failure
      setGpsIsError(true);
      if (error.code === 1) {
        setGpsMessage('تم رفض إذن الموقع. لتفعيله، اضغط على أيقونة القفل في شريط العنوان واسمح بالوصول للموقع، أو حدّد الموقع يدوياً.');
      } else if (error.code === 2) {
        setGpsMessage('تعذر تحديد الموقع عبر GPS والشبكة حالياً. تأكد من تفعيل خدمة الموقع في جهازك أو حدّد الموقع يدوياً.');
      } else {
        setGpsMessage('انتهت مهلة تحديد الموقع. أعد المحاولة أو حدّد الموقع يدوياً من الخريطة.');
      }
    };

    // Stage 1: High-accuracy GPS
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (error) => {
        // Stage 2: Automatic fallback for TIMEOUT (3) or POSITION_UNAVAILABLE (2), never on PERMISSION_DENIED (1)
        if (error.code === 2 || error.code === 3) {
          setGpsStatusText('جارٍ التحديد عبر الشبكة...');
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            handleFinalError,
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 }
          );
          return;
        }
        handleFinalError(error);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  // Explicit manual coordinate application
  const handleApplyManualCoordinates = () => {
    const parsedLat = parseFloat(manualLat);
    const parsedLng = parseFloat(manualLng);
    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      setGpsMessage('يرجى إدخال أرقام صحيحة لخط العرض وخط الطول.');
      return;
    }
    if (parsedLat < 28.5 || parsedLat > 38.5 || parsedLng < 38.0 || parsedLng > 49.5) {
      setGpsMessage('الإحداثيات المدخلة تقع خارج حدود العراق (خط العرض 29–38، خط الطول 38–49).');
      return;
    }
    setCoords({ lat: Number(parsedLat.toFixed(6)), lng: Number(parsedLng.toFixed(6)) });
    setLocationSource('manual_picker');
    setAccuracyM(undefined); // No fabricated GPS accuracy
    setGpsMessage('تم اعتماد الإحداثيات اليدوية ومراجعتها.');
    setManualMode(false);
  };

  // Explicit approximate governorate center choice
  const handleUseApproximateGovernorateCenter = () => {
    const gov = IRAQ_GOVERNORATES.find(g => g.id === governorateId) || IRAQ_GOVERNORATES[0];
    setCoords({ lat: gov.lat, lng: gov.lng });
    setManualLat(String(gov.lat));
    setManualLng(String(gov.lng));
    setLocationSource('governorate_center_approximate');
    setAccuracyM(undefined);
    setGpsMessage(`تم تعيين مركز ${gov.nameAr} كإحداثي تقريبي مؤقت يلزم إقراره.`);
  };

  // Real device image file upload and validation with client-side EXIF/metadata removal
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImageError(null);
    if (!file) return;

    try {
      const sanitized = await validateAndSanitizeImage(file, {
        maxDimension: 1920,
        quality: 0.88,
      });

      // Revalidate post-conversion file via reportService
      const postValidation = nafasReports.validateImageFile(sanitized.file);
      if (!postValidation.valid) {
        setImageError(postValidation.error || 'ملف الصورة غير صالح بعد تجريد البيانات.');
        setImageFile(null);
        setImageFileName('');
        setImageFileSize(0);
        setImagePreview('');
        e.target.value = '';
        return;
      }

      const cleanFile = sanitized.file;
      setImageFile(cleanFile);
      setImageFileName(cleanFile.name);
      setImageFileSize(cleanFile.size);

      const reader = new FileReader();
      reader.onload = (event) => {
        setImagePreview(event.target?.result as string);
      };
      reader.onerror = () => {
        setImageError('فشلت قراءة ملف الصورة. يرجى المحاولة مجدداً.');
      };
      reader.readAsDataURL(cleanFile);
    } catch (err: any) {
      // Fail-closed: Never fall back to unsanitized original file
      setImageError(
        err?.message ||
          'تعذر معالجة وتجريد بيانات الصورة الحساسة لحماية الخصوصية. تم إيقاف الرفع التزاماً بضوابط الأمان.'
      );
      setImageFile(null);
      setImageFileName('');
      setImageFileSize(0);
      setImagePreview('');
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImagePreview('');
    setImageFileName('');
    setImageFileSize(0);
    setImageFile(null);
    setImageError(null);
    setAiSuggestion(null);
    setAiError(null);
  };

  const handleAnalyzePhoto = async () => {
    if (!imageFile) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const compressed = await compressImageForAiAnalysis(imageFile, {
        maxBytes: MAX_IMAGE_UPLOAD_BYTES,
        maxDimension: 1024,
        quality: 0.84,
      });
      const res = await callAiAssist<ReportAiSuggestion>('report_photo_triage', {
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
        language,
      });
      if (!res.ok) {
        setAiError(formatAiError(res.code, language, res.message));
        return;
      }
      setAiSuggestion(res.data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      setAiError(formatAiError('AI_ERROR', language, msg));
    } finally {
      setAiBusy(false);
    }
  };

  const handleApplyAiSuggestion = (suggestion: ReportAiSuggestion) => {
    handleCategoryChange(suggestion.category);
    setSeverity(suggestion.severity);
    if (suggestion.title) {
      setTitle(sanitizeTextInput(suggestion.title, 140));
    }
    if (suggestion.description) {
      setDescription(sanitizeTextInput(suggestion.description, 1500, true));
    }
    if (suggestion.isHazardous) {
      setIsHazardousDetected(true);
    }
    setAiSuggestion(null);
    setAiError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Strict validation: must have genuine coordinates chosen/confirmed by user
    if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') {
      setFormError('لا يمكن إرسال البلاغ دون تحديد موقع فعلي مؤكد. يرجى التقاط GPS، أو النقر على الخريطة، أو إدخال الإحداثيات يدوياً.');
      return;
    }

    if (coords.lat < 28.5 || coords.lat > 38.5 || coords.lng < 38.0 || coords.lng > 49.5) {
      setFormError('إحداثيات البلاغ تقع خارج النطاق الجغرافي للعراق.');
      return;
    }

    if (locationSource === 'governorate_center_approximate' && !approximateAck) {
      setFormError('عند اختيار مركز المحافظة كإحداثي تقريبي، يجب تأكيد الإقرار المكتوب أدناه.');
      return;
    }

    if (!nafasReports.isConfigured()) {
      setFormError('قاعدة البيانات المركزية (Supabase) غير متصلة. تم تعطيل الإرسال منعاً لفقدان البيانات، ولا يُسمح بالحفظ الوهمي.');
      return;
    }

    const selectedGov = IRAQ_GOVERNORATES.find(g => g.id === governorateId) || IRAQ_GOVERNORATES[0];
    const cleanNeighborhood = sanitizeAndTrim(neighborhood, 120);
    const cleanTitle = sanitizeAndTrim(title, 140);
    const cleanDescription = sanitizeAndTrim(description, 1500, true);

    setSubmitting(true);
    try {
      // Direct call to authoritative server service
      const res = await nafasReports.submitReport({
        title: cleanTitle || `${CATEGORY_INFO[category].labelAr} في ${cleanNeighborhood || selectedGov.nameAr}`,
        description: cleanDescription || 'تم تسجيل البلاغ الميداني مع إحداثيات الموقع وصور الحالة الأولية.',
        category,
        severity,
        governorateId,
        neighborhood: cleanNeighborhood || selectedGov.nameAr,
        lat: coords.lat,
        lng: coords.lng,
        location_source: locationSource || 'manual_picker',
        accuracy_m: accuracyM,
        imageFile: imageFile,
        imageBeforeUrl: imagePreview,
        isAnonymous,
        isHazardous: isHazardousDetected
      });

      if (!res.success || !res.report) {
        setFormError(res.messageAr || 'فشل استلام البلاغ وتوثيقه في الخادم المركزي.');
        setSubmitting(false);
        return;
      }

      // Add to client store only after authoritative server confirmation
      addReport({
        title: res.report.title,
        description: res.report.description,
        category: res.report.category,
        severity: res.report.severity,
        governorateId: res.report.governorateId,
        neighborhood: res.report.neighborhood,
        lat: res.report.lat,
        lng: res.report.lng,
        location_source: res.report.location_source,
        accuracy_m: res.report.accuracy_m,
        source_layer_version: res.report.source_layer_version,
        imageBeforeUrl: res.report.imageBeforeUrl,
        imageBeforeName: imageFileName || undefined,
        imageBeforeSize: imageFileSize || undefined,
        reportedBy: isAnonymous ? 'مواطن مجهول' : reportedBy,
        isAnonymous,
        isHazardous: isHazardousDetected
      });

      setSubmittedTracking(res.report.trackingNumber);
      setStep(3);

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (_) {}
    } catch (err: any) {
      setFormError(err.message || 'حدث خطأ أثناء التواصل مع خادم قاعدة البيانات.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyTrackingToClipboard = () => {
    if (submittedTracking) {
      navigator.clipboard.writeText(submittedTracking);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-nafas-silt/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div 
        className="nafas-dialog-enter relative bg-nafas-ivory w-full max-w-2xl rounded-2xl sm:rounded-3xl shadow-2xl border border-[#6B463B]/20 overflow-hidden text-right font-arabic my-auto"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Top Header */}
        <div className="bg-nafas-sand px-4 py-3 sm:px-6 sm:py-4 border-b border-nafas-reed/10 flex items-center justify-between">
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-nafas-misty/50 text-nafas-silt transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-black text-nafas-silt text-base sm:text-lg">
              {step === 3 ? 'تم تأكيد البلاغ بنجاح' : 'تسجيل بلاغ بيئي ميداني'}
            </span>
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-nafas-blue shrink-0" />
          </div>
        </div>

        {/* Modal Body */}
        <div key={step} className={`p-4 sm:p-6 space-y-4 sm:space-y-5 ${stepSlideClass}`}>
          {step === 3 ? (
            /* Step 3: Success Screen */
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-nafas-misty text-nafas-blue flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-black text-nafas-silt">
                  {t.submitSuccessTitle}
                </h3>
                <p className="text-sm text-nafas-neutral-slate max-w-md mx-auto">
                  {t.submitSuccessMessage}
                </p>
              </div>

              {/* Tracking Code Box */}
              <div className="bg-nafas-sand border-2 border-dashed border-nafas-blue/50 rounded-2xl p-5 max-w-sm mx-auto space-y-2">
                <span className="text-xs text-nafas-neutral-slate font-bold block">
                  رقم التتبع الميداني الخاص بك:
                </span>
                <div className="text-2xl font-mono font-black text-nafas-blue tracking-wider">
                  {submittedTracking}
                </div>
                <button
                  onClick={copyTrackingToClipboard}
                  className="px-3 py-1.5 rounded-lg bg-nafas-silt text-nafas-ivory text-xs font-bold flex items-center gap-1.5 mx-auto hover:bg-nafas-silt/90 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCode ? 'تم النسخ!' : 'نسخ رقم التتبع'}</span>
                </button>
              </div>

              {/* Truthful Status & Safety Notice (Replacing unsupported auto-referral claim) */}
              <div className="bg-amber-50/80 border border-amber-200/80 text-amber-900 p-4 rounded-2xl text-xs max-w-md mx-auto text-right space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-800">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>حالة المتابعة الميدانية:</span>
                </div>
                <p className="text-[11px] leading-relaxed text-amber-900">
                  تم استلام بلاغك بنجاح برقم التتبع ({submittedTracking}) — البلاغ الآن في صندوق مراجعة المشرف، وسيُنشر كدبوس على الخريطة فور التحقق منه واعتماده.
                </p>
                {isHazardousDetected && (
                  <p className="text-[11px] font-bold text-red-700 pt-1 border-t border-amber-200/60">
                    ⚠️ نظراً لاحتواء البلاغ على مواد أو مخلفات قد تكون خطرة، يُمنع اقتراب المتطوعين أو لمسها، ويرجى الاتصال بالدفاع المدني (115) للحالات الطارئة.
                  </p>
                )}
              </div>

              <button
                onClick={onClose}
                className="w-full max-w-xs py-3 rounded-xl bg-nafas-blue hover:bg-nafas-blue text-nafas-ivory font-bold text-sm shadow transition-colors"
              >
                العودة إلى الخريطة التفاعلية
              </button>
            </div>
          ) : (
            /* Steps 1 & 2 Form */
            <form onSubmit={handleSubmit} className="space-y-5">
              
              {/* Category Picker */}
              <div>
                <label className="block text-xs font-bold text-nafas-silt mb-2">
                  1. نوع المشكلة البيئية المرصودة:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(CATEGORY_INFO).map(([catKey, info]) => (
                    <button
                      type="button"
                      key={catKey}
                      onClick={() => handleCategoryChange(catKey as PollutionCategory)}
                      className={`p-2.5 rounded-xl text-xs font-bold text-right border transition-all flex flex-col justify-between ${
                        category === catKey
                          ? 'border-nafas-blue bg-nafas-blue/10 text-nafas-silt ring-2 ring-nafas-blue/20'
                          : 'border-nafas-reed/30 hover:border-nafas-reed/30 text-nafas-neutral-slate'
                      }`}
                    >
                      <span>{info.labelAr}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* CRITICAL SAFETY WARNING BANNER IF HAZARDOUS DETECTED */}
              {isHazardousDetected && (
                <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-950 space-y-2 animate-in fade-in">
                  <div className="flex items-center gap-2 font-black text-sm text-red-700">
                    <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
                    <span>{t.hazardousWarningTitle}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-red-800">
                    {t.hazardousWarningDesc}
                  </p>
                  <div className="text-[11px] font-bold text-red-900 bg-red-100 p-2 rounded-lg">
                    📞 الدفاع المدني العراقي: 115 (اتصال مجاني وفوري)
                  </div>
                </div>
              )}

              {/* Governorate and Neighborhood */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    2. المحافظة:
                  </label>
                  <select
                    value={governorateId}
                    onChange={(e) => setGovernorateId(e.target.value)}
                    className="w-full text-xs font-arabic bg-nafas-sand border border-nafas-reed/15 rounded-xl px-3 py-2.5 text-nafas-silt focus:outline-none focus:ring-2 focus:ring-nafas-blue"
                  >
                    {IRAQ_GOVERNORATES.map(gov => (
                      <option key={gov.id} value={gov.id}>{gov.nameAr}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    الحي / الشارع أو المعلم القريب:
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(sanitizeTextInput(e.target.value, 120))}
                    placeholder="مثال: الكرادة / شارع المسبح"
                    className="w-full text-xs font-arabic bg-nafas-sand border border-nafas-reed/15 rounded-xl px-3 py-2.5 text-nafas-silt focus:outline-none focus:ring-2 focus:ring-nafas-blue"
                  />
                </div>
              </div>

              {/* Geolocation Section: Genuine User Confirmation Required */}
              <div className="bg-nafas-sand/50 p-3.5 sm:p-4 rounded-2xl border border-nafas-reed/20 space-y-2.5 sm:space-y-3 max-w-full overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-xs font-bold text-nafas-silt flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-nafas-blue shrink-0" />
                    <span>موقع المخالفة الميداني:</span>
                  </label>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                    coords 
                      ? (locationSource === 'gps' ? 'bg-emerald-100 text-emerald-800' : locationSource === 'initial_coords' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800')
                      : 'bg-red-100 text-red-800 animate-pulse'
                  }`}>
                    {coords 
                      ? (locationSource === 'gps' ? `GPS دقيق (±${accuracyM || 0}م)` : locationSource === 'initial_coords' ? 'محدد من الخريطة' : locationSource === 'governorate_center_approximate' ? 'مركز تقريبي' : 'إدخال يدوي مراجع')
                      : 'مطلوب التحديد'
                    }
                  </span>
                </div>

                {/* Status Box: fully responsive, wrap text gracefully, allow copy or inspection */}
                <div className={`p-2.5 sm:p-3 rounded-xl border text-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 max-w-full overflow-hidden ${
                  coords ? 'bg-white border-nafas-reed/30 text-nafas-silt' : 'bg-red-50/60 border-red-200 text-red-800'
                }`}>
                  <div className="flex-1 min-w-0">
                    {coords ? (
                      <div className="flex items-center gap-1.5 font-mono text-[11px] sm:text-xs text-nafas-silt truncate" dir="ltr" title={`${coords.lat.toFixed(6)}°N, ${coords.lng.toFixed(6)}°E`}>
                        <span className="font-bold text-nafas-blue shrink-0">📍</span>
                        <span className="truncate">{coords.lat.toFixed(5)}°N, {coords.lng.toFixed(5)}°E</span>
                      </div>
                    ) : (
                      <p className="text-[11px] sm:text-xs leading-snug">
                        لم يتم تحديد موقع البلاغ بعد. اختر إحدى الطرق أدناه لتأكيد الموقع:
                      </p>
                    )}
                  </div>
                  {coords && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setManualMode(!manualMode)}
                        className="text-[11px] text-nafas-blue hover:underline flex items-center gap-1 font-sans font-medium"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>تعديل</span>
                      </button>
                      <span className="text-[11px] font-sans font-bold text-emerald-700 flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-md">
                        <Check className="w-3.5 h-3.5" />
                        <span>مؤكد</span>
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons: Responsive Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAcquireGPS}
                    disabled={gpsLoading}
                    className="w-full px-2.5 py-2 rounded-xl bg-nafas-blue hover:bg-nafas-blue-dark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 text-center"
                  >
                    {gpsLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{gpsStatusText}</span>
                      </>
                    ) : (
                      <>
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                        <span>GPS من جهازي</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setManualMode(!manualMode)}
                    className="w-full px-2.5 py-2 rounded-xl bg-nafas-sand hover:bg-nafas-sand/80 text-nafas-silt border border-nafas-reed/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors text-center"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-nafas-walnut shrink-0" />
                    <span>إدخال إحداثيات</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUseApproximateGovernorateCenter}
                    className="w-full px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium border border-stone-300 transition-colors text-center"
                  >
                    <span>مركز المحافظة</span>
                  </button>
                </div>

                {/* Manual Input Drawer */}
                {manualMode && (
                  <div className="p-3 bg-white rounded-xl border border-nafas-reed/30 space-y-2.5 animate-in fade-in">
                    <p className="text-[11px] text-nafas-neutral-slate">
                      أدخل إحداثيات WGS84 الدقيقة لموقع البلاغ:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-nafas-silt font-bold block mb-1">خط العرض (29.0–38.0):</label>
                        <input
                          type="number"
                          step="0.00001"
                          value={manualLat}
                          onChange={(e) => setManualLat(e.target.value)}
                          placeholder="33.31520"
                          className="w-full max-w-full text-xs font-mono bg-nafas-sand border border-nafas-reed/20 rounded-lg px-2.5 py-2 text-left"
                          dir="ltr"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-nafas-silt font-bold block mb-1">خط الطول (38.0–49.0):</label>
                        <input
                          type="number"
                          step="0.00001"
                          value={manualLng}
                          onChange={(e) => setManualLng(e.target.value)}
                          placeholder="44.36610"
                          className="w-full max-w-full text-xs font-mono bg-nafas-sand border border-nafas-reed/20 rounded-lg px-2.5 py-2 text-left"
                          dir="ltr"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyManualCoordinates}
                      className="w-full py-2 rounded-lg bg-nafas-silt text-nafas-ivory text-xs font-bold hover:bg-nafas-silt/90 transition-colors"
                    >
                      تطبيق ومراجعة الإحداثيات
                    </button>
                  </div>
                )}

                {/* Approximate Center Acknowledgment Checkbox */}
                {locationSource === 'governorate_center_approximate' && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs text-amber-900 animate-in fade-in">
                    <label className="flex items-start gap-2 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={approximateAck}
                        onChange={(e) => setApproximateAck(e.target.checked)}
                        className="mt-0.5 rounded border-amber-300 text-nafas-blue focus:ring-nafas-blue"
                      />
                      <span>
                        أُقرّ بأن هذه الإحداثيات تمثّل مركز المحافظة الإداري فقط وليست موقعاً ميدانياً دقيقاً للمشكلة.
                      </span>
                    </label>
                  </div>
                )}

                {gpsMessage && (
                  <div
                    className={`mt-1 p-2.5 rounded-xl border text-[11px] font-arabic flex flex-wrap items-center justify-between gap-2 ${
                      gpsIsError
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <span className="leading-relaxed">{gpsMessage}</span>
                    {gpsIsError && (
                      <button
                        type="button"
                        onClick={handleAcquireGPS}
                        disabled={gpsLoading}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition-colors shrink-0 disabled:opacity-50"
                      >
                        إعادة المحاولة
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Voice Report & AI Suggestions */}
              <VoiceReportRecorder
                language={language}
                onSuggestion={(suggestion) => {
                  setAiError(null);
                  setAiSuggestion(suggestion);
                }}
              />

              {aiSuggestion && (
                <AiSuggestionCard
                  suggestion={aiSuggestion}
                  language={language}
                  onApply={handleApplyAiSuggestion}
                  onDismiss={() => setAiSuggestion(null)}
                />
              )}

              {/* Title & Description */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    عنوان مختصر للمشكلة:
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(sanitizeTextInput(e.target.value, 140))}
                    placeholder="مثال: تراكم مخلفات بلاستيكية تعيق مجرى النهر"
                    className="w-full text-xs font-arabic bg-nafas-sand border border-nafas-reed/15 rounded-xl px-3 py-2.5 text-nafas-silt focus:outline-none focus:ring-2 focus:ring-nafas-blue"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-nafas-silt mb-1">
                    تفاصيل إضافية ووصف المشكلة:
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={description}
                    onChange={handleDescriptionChange}
                    placeholder="صف حجم التراكم، المخاطر المترتبة، وإذا كان هناك حرق أو روائح منبعثة..."
                    className="w-full text-xs font-arabic bg-nafas-sand border border-nafas-reed/15 rounded-xl px-3 py-2 text-nafas-silt focus:outline-none focus:ring-2 focus:ring-nafas-blue"
                  />
                </div>
              </div>

              {/* Real Photo Upload Area (No Stock Photos) */}
              <div>
                <label className="block text-xs font-bold text-nafas-silt mb-1">
                  صورة ميدانية توثيقية من هاتفك أو جهازك (JPG/PNG/WebP حتى 5MB):
                </label>
                
                {imagePreview ? (
                  <div className="space-y-2.5">
                    <div className="relative rounded-2xl border-2 border-nafas-blue/30 bg-nafas-sand/40 p-3 flex items-center justify-between gap-3">
                      <img
                        src={imagePreview}
                        alt="معاينة الصورة المرفوعة"
                        className="w-24 h-16 object-cover rounded-xl border border-nafas-reed/30 shadow-sm"
                      />
                      <div className="flex-1 text-right text-xs">
                        <p className="font-bold text-nafas-silt truncate max-w-[200px]">{imageFileName || 'صورة_ميدانية.jpg'}</p>
                        <p className="text-[11px] text-nafas-neutral-slate">{(imageFileSize / 1024).toFixed(1)} كيلوبايت · توثيق أصلي</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="p-2 rounded-xl bg-red-100 hover:bg-red-200 text-red-700 transition-colors"
                        title="حذف الصورة"
                        aria-label="حذف الصورة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleAnalyzePhoto}
                        disabled={aiBusy || !imageFile}
                        className="px-3.5 py-2 rounded-xl bg-[#62467D] hover:bg-[#513769] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D]"
                      >
                        {aiBusy ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{aiStrings.analyzingPhoto}</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{aiStrings.analyzePhoto}</span>
                          </>
                        )}
                      </button>

                      {aiError && (
                        <p className="text-xs font-bold text-amber-800" role="alert">
                          {aiError}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-nafas-reed/40 hover:border-nafas-blue/60 rounded-2xl p-5 text-center bg-nafas-sand/40 hover:bg-nafas-sand/70 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors group">
                    <input
                      type="file"
                      accept={IMAGE_ACCEPT_ATTR}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center text-nafas-blue group-hover:scale-105 transition-transform">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-nafas-blue block">اضغط لاختيار صورة أو التقاطها بكاميرا الهاتف</span>
                      <span className="text-[10px] text-nafas-neutral-slate">لا يتم استبدال الصور المفقودة بصور مزيفة</span>
                    </div>
                  </label>
                )}

                {imageError && (
                  <p className="text-xs text-red-600 mt-1.5 font-bold">{imageError}</p>
                )}
              </div>

              {/* Privacy and Anonymous Toggle */}
              <div className="p-3 bg-gray-50 rounded-xl border border-nafas-reed/30 flex items-center justify-between">
                <span className="text-xs text-nafas-neutral-slate font-arabic">
                  {t.anonymousSubmit}
                </span>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 text-nafas-blue rounded border-nafas-reed/40 focus:ring-nafas-blue"
                />
              </div>

              {!nafasReports.isConfigured() && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
                  <p className="font-bold flex items-center gap-1.5 mb-1">
                    <ShieldAlert className="w-4 h-4 text-amber-700" />
                    <span>تنبيه الاتصال بقاعدة البيانات:</span>
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    لم يتم ضبط مفاتيح Supabase السحابية في بيئة التشغيل الحالية. تم إيقاف استقبال البلاغات الحية منعاً لفقدانها، والتزاماً بمعايير الأمان المعتمدة.
                  </p>
                </div>
              )}

              {formError && (
                <div
                  key={formShakeKey}
                  className={`p-3 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-bold ${formShakeClass}`}
                >
                  {formError}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting || !nafasReports.isConfigured()}
                className="w-full py-3.5 rounded-2xl bg-nafas-blue hover:bg-nafas-blue/90 text-nafas-ivory font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ الإرسال والتوثيق في الخادم...</span>
                  </>
                ) : (
                  <span>تأكيد وإرسال البلاغ الميداني</span>
                )}
              </button>

            </form>
          )}
        </div>
      </div>
    </div>
  );
};
