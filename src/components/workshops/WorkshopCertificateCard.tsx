'use client';

import { LaborProgressTracker } from '@/components/motion/MotionPrimitives';
import { motion } from 'framer-motion';
import { SPRING_SHEET, isDismissSwipe } from '@/lib/ui/motionTokens';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Download, Printer, ShieldCheck, X } from 'lucide-react';
import { WorkshopCertificate } from '@/types/workshops';
import {
  DEFAULT_CANVA_TEMPLATE_LAYOUT,
  DEFAULT_WORKSHOP_INSTRUCTORS,
  getVerificationUrl,
} from '@/lib/workshops/workshopService';
import { NafasLogo } from '@/components/brand/NafasLogo';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { TrainerSignatureSvg } from './TrainerSignatures';
import { enqueueBackgroundTask } from '@/lib/perf/backgroundQueue';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';

interface WorkshopCertificateCardProps {
  certificate: WorkshopCertificate | null;
  onClose: () => void;
}

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawSignatureOnCanvas(
  ctx: CanvasRenderingContext2D,
  key: string,
  centerX: number,
  topY: number
) {
  ctx.save();
  ctx.translate(centerX - 105, topY);
  ctx.strokeStyle = '#222238';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (key === 'ahmed_aziz') {
    ctx.moveTo(22, 46);
    ctx.bezierCurveTo(34, 16, 48, 12, 44, 44);
    ctx.bezierCurveTo(41, 56, 56, 30, 68, 26);
    ctx.bezierCurveTo(78, 23, 76, 46, 88, 42);
    ctx.bezierCurveTo(102, 37, 112, 16, 124, 22);
    ctx.bezierCurveTo(133, 27, 118, 52, 134, 45);
    ctx.bezierCurveTo(148, 39, 158, 24, 170, 28);
    ctx.bezierCurveTo(180, 31, 176, 42, 194, 34);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(16, 56);
    ctx.bezierCurveTo(62, 49, 138, 48, 202, 54);
    ctx.stroke();
  } else if (key === 'malak_aziz') {
    ctx.moveTo(28, 42);
    ctx.bezierCurveTo(38, 14, 62, 12, 56, 38);
    ctx.bezierCurveTo(51, 54, 72, 48, 84, 28);
    ctx.bezierCurveTo(94, 12, 108, 18, 98, 40);
    ctx.bezierCurveTo(92, 52, 116, 42, 130, 24);
    ctx.bezierCurveTo(140, 12, 152, 24, 144, 42);
    ctx.bezierCurveTo(139, 52, 162, 40, 178, 26);
    ctx.bezierCurveTo(188, 18, 198, 22, 190, 36);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(22, 52);
    ctx.bezierCurveTo(56, 62, 128, 36, 196, 50);
    ctx.stroke();
  } else {
    ctx.moveTo(30, 44);
    ctx.bezierCurveTo(46, 18, 66, 22, 62, 42);
    ctx.bezierCurveTo(58, 54, 86, 24, 104, 28);
    ctx.bezierCurveTo(118, 32, 112, 46, 132, 36);
    ctx.bezierCurveTo(150, 27, 164, 20, 186, 34);
    ctx.stroke();
  }
  ctx.restore();
}

export const WorkshopCertificateCard: React.FC<WorkshopCertificateCardProps> = ({
  certificate,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const verifyUrl = certificate ? getVerificationUrl(certificate.verificationCode) : '';

  useEffect(() => {
    if (!verifyUrl) return;
    let active = true;
    QRCode.toDataURL(verifyUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#222238', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  if (!certificate) return null;

  const instructors =
    certificate.instructors && certificate.instructors.length > 0
      ? certificate.instructors
      : DEFAULT_WORKSHOP_INSTRUCTORS;

  const firstInstructor = instructors[0] || DEFAULT_WORKSHOP_INSTRUCTORS[0];
  const secondInstructor = instructors[1] || DEFAULT_WORKSHOP_INSTRUCTORS[1];

  const safeTemplateUrl = isSafeImageSrc(certificate.templateImageUrl)
    ? certificate.templateImageUrl
    : undefined;
  const isCanvaMode = certificate.templateMode === 'canva' && Boolean(safeTemplateUrl);
  const layout = {
    participantName: {
      ...DEFAULT_CANVA_TEMPLATE_LAYOUT.participantName,
      ...(certificate.templateLayout?.participantName || {}),
    },
    workshopTitle: {
      ...DEFAULT_CANVA_TEMPLATE_LAYOUT.workshopTitle,
      ...(certificate.templateLayout?.workshopTitle || {}),
    },
    metaLine: {
      ...DEFAULT_CANVA_TEMPLATE_LAYOUT.metaLine,
      ...(certificate.templateLayout?.metaLine || {}),
    },
    qrBox: {
      ...DEFAULT_CANVA_TEMPLATE_LAYOUT.qrBox,
      ...(certificate.templateLayout?.qrBox || {}),
    },
  };

  const nameFontSizeClass =
    certificate.participantName.length > 36
      ? 'text-xl sm:text-2xl'
      : certificate.participantName.length > 24
      ? 'text-2xl sm:text-3xl'
      : 'text-3xl sm:text-4xl';

  const titleFontSizeClass =
    certificate.workshopTitle.length > 60
      ? 'text-base sm:text-lg'
      : 'text-lg sm:text-2xl';

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await enqueueBackgroundTask(
        async () => {
          const W = 2000;
          const H = 1414;
          const canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const qrImg = qrDataUrl ? await loadImage(qrDataUrl).catch(() => null) : null;

          if (isCanvaMode && safeTemplateUrl) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, W, H);
            const bgImg = await loadImage(safeTemplateUrl, true).catch(() => null);
            if (bgImg) {
              ctx.drawImage(bgImg, 0, 0, W, H);
            }

        const scaleX = W / 1000;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.direction = 'rtl';

        ctx.fillStyle = layout.participantName.color;
        ctx.font = `800 ${Math.round(layout.participantName.fontSizePx * scaleX * 1.4)}px "IBM Plex Sans Arabic", Arial, sans-serif`;
        ctx.fillText(
          certificate.participantName,
          (layout.participantName.xPercent / 100) * W,
          (layout.participantName.yPercent / 100) * H
        );

        ctx.fillStyle = layout.workshopTitle.color;
        ctx.font = `700 ${Math.round(layout.workshopTitle.fontSizePx * scaleX * 1.35)}px "IBM Plex Sans Arabic", Arial, sans-serif`;
        ctx.fillText(
          certificate.workshopTitle,
          (layout.workshopTitle.xPercent / 100) * W,
          (layout.workshopTitle.yPercent / 100) * H
        );

        ctx.fillStyle = layout.metaLine.color;
        ctx.font = `600 ${Math.round(layout.metaLine.fontSizePx * scaleX * 1.35)}px "IBM Plex Sans Arabic", Arial, sans-serif`;
        ctx.fillText(
          `${certificate.issueDate} · ${certificate.durationLabel} · ${certificate.verificationCode}`,
          (layout.metaLine.xPercent / 100) * W,
          (layout.metaLine.yPercent / 100) * H
        );

        if (qrImg) {
          const qrSize = Math.round(layout.qrBox.sizePx * scaleX * 1.5);
          const qx = (layout.qrBox.xPercent / 100) * W - qrSize / 2;
          const qy = (layout.qrBox.yPercent / 100) * H - qrSize / 2;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(qx - 10, qy - 10, qrSize + 20, qrSize + 36);
          ctx.drawImage(qrImg, qx, qy, qrSize, qrSize);
          ctx.fillStyle = '#222238';
          ctx.font = '700 18px monospace';
          ctx.fillText(certificate.verificationCode, qx + qrSize / 2, qy + qrSize + 18);
        }
      } else {
        // Academic Parchment Background
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, '#F7F1E7');
        grad.addColorStop(0.5, '#FFFFFF');
        grad.addColorStop(1, '#F7F1E7');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Double Academic Border (#6B463B Walnut + #C66F50 Copper + #B797D0 Lilac)
        ctx.strokeStyle = '#6B463B';
        ctx.lineWidth = 10;
        ctx.strokeRect(44, 44, W - 88, H - 88);

        ctx.strokeStyle = '#C66F50';
        ctx.lineWidth = 3;
        ctx.strokeRect(64, 64, W - 128, H - 128);

        ctx.strokeStyle = '#B797D0';
        ctx.lineWidth = 2;
        ctx.strokeRect(76, 76, W - 152, H - 152);

        // Top Ribbon Accent
        ctx.fillStyle = '#62467D';
        ctx.fillRect(W / 2 - 220, 76, 440, 12);

        // Header
        ctx.textAlign = 'center';
        ctx.direction = 'rtl';
        ctx.fillStyle = '#62467D';
        ctx.font = '800 32px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText('منصة نَفَس للبيئة الاجتماعية — NAFAS SOCIAL ENVIRONMENT PLATFORM', W / 2, 165);

        ctx.fillStyle = '#6B463B';
        ctx.font = '700 22px monospace';
        ctx.fillText('ACADEMIC TRAINING & DEVELOPMENT UNIT', W / 2, 210);

        ctx.fillStyle = '#222238';
        ctx.font = '900 66px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText('شهادة إتمام ورشة تدريبية', W / 2, 315);

        ctx.fillStyle = '#C66F50';
        ctx.font = '700 24px Georgia, serif';
        ctx.fillText('CERTIFICATE OF COMPLETION', W / 2, 362);

        // Divider
        ctx.strokeStyle = '#C66F50';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 240, 392);
        ctx.lineTo(W / 2 + 240, 392);
        ctx.stroke();

        // Citation Lead
        ctx.fillStyle = '#6B463B';
        ctx.font = '600 30px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText('تشهد منصة نَفَس للبيئة الاجتماعية بأن المشارك / المشاركة:', W / 2, 468);

        // Participant Name (auto-scaled)
        const nameSize = certificate.participantName.length > 32 ? 56 : 70;
        ctx.fillStyle = '#222238';
        ctx.font = `900 ${nameSize}px "IBM Plex Sans Arabic", Arial, sans-serif`;
        ctx.fillText(certificate.participantName, W / 2, 565);

        ctx.strokeStyle = '#B797D0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 340, 610);
        ctx.lineTo(W / 2 + 340, 610);
        ctx.stroke();

        // Completion Statement
        ctx.fillStyle = '#222238';
        ctx.font = '500 29px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText('قد أتمّ بنجاح متطلبات الورشة التدريبية المعتمدة بعنوان:', W / 2, 680);

        const titleSize = certificate.workshopTitle.length > 55 ? 36 : 44;
        ctx.fillStyle = '#62467D';
        ctx.font = `900 ${titleSize}px "IBM Plex Sans Arabic", Arial, sans-serif`;
        ctx.fillText(`«${certificate.workshopTitle}»`, W / 2, 755);

        ctx.fillStyle = '#6B463B';
        ctx.font = '600 26px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText(
          `نظام التدريب: ${certificate.deliveryMode}   ·   المدة: ${certificate.durationLabel}   ·   تاريخ الإصدار: ${certificate.issueDate}`,
          W / 2,
          828
        );

        // Bottom Signature Row
        const sigY = 1040;
        const rightColX = W - 410;
        const centerColX = W / 2;
        const leftColX = 480;

        // Instructor 1 (Right)
        drawSignatureOnCanvas(ctx, firstInstructor.signatureKey, rightColX, sigY - 68);
        ctx.strokeStyle = '#6B463B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rightColX - 150, sigY + 12);
        ctx.lineTo(rightColX + 150, sigY + 12);
        ctx.stroke();
        ctx.fillStyle = '#222238';
        ctx.font = '800 26px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText(firstInstructor.name, rightColX, sigY + 52);
        ctx.fillStyle = '#6B463B';
        ctx.font = '600 21px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText(firstInstructor.role, rightColX, sigY + 86);

        // Instructor 2 (Left-Center)
        drawSignatureOnCanvas(ctx, secondInstructor.signatureKey, leftColX, sigY - 68);
        ctx.strokeStyle = '#6B463B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(leftColX - 150, sigY + 12);
        ctx.lineTo(leftColX + 150, sigY + 12);
        ctx.stroke();
        ctx.fillStyle = '#222238';
        ctx.font = '800 26px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText(secondInstructor.name, leftColX, sigY + 52);
        ctx.fillStyle = '#6B463B';
        ctx.font = '600 21px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText(secondInstructor.role, leftColX, sigY + 86);

        // Center Official Seal
        ctx.save();
        ctx.beginPath();
        ctx.arc(centerColX, sigY + 18, 78, 0, Math.PI * 2);
        ctx.fillStyle = '#F7F1E7';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#62467D';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(centerColX, sigY + 18, 66, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#C66F50';
        ctx.stroke();
        ctx.fillStyle = '#62467D';
        ctx.font = '800 20px "IBM Plex Sans Arabic", Arial, sans-serif';
        ctx.fillText('الختم الأكاديمي', centerColX, sigY + 8);
        ctx.fillText('المعتمد — نَفَس', centerColX, sigY + 36);
        ctx.restore();

        ctx.fillStyle = '#6B463B';
        ctx.font = '600 18px monospace';
        ctx.fillText(`Seal: ${certificate.digitalSealHash}`, centerColX, sigY + 128);

        // QR Code Box (Bottom Left corner)
        if (qrImg) {
          const qrX = 128;
          const qrY = 1090;
          const qrSize = 180;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 52);
          ctx.strokeStyle = '#B797D0';
          ctx.lineWidth = 2;
          ctx.strokeRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 52);
          ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
          ctx.fillStyle = '#222238';
          ctx.font = '700 18px monospace';
          ctx.fillText(certificate.verificationCode, qrX + qrSize / 2, qrY + qrSize + 24);
        }
      }

          const dataUrl = canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.download = `NAFAS-Certificate-${certificate.verificationCode}.png`;
          link.href = dataUrl;
          link.click();
        },
        { id: `cert-png-${certificate.verificationCode}`, priority: 3, maxRetries: 0 }
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#222238]/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 font-arabic"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SHEET}
        drag="x"
        dragConstraints={{ left: -120, right: 120 }}
        dragElastic={0.18}
        dragSnapToOrigin
        onDragEnd={(_, info) => {
          if (isDismissSwipe(info.offset.x, info.velocity.x, true)) {
            onClose();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-[#B797D0]/40 overflow-hidden my-auto"
      >
        {/* Top Action Bar (hidden during print) */}
        <div className="no-print bg-[#222238] text-[#F7F1E7] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#B797D0]" />
            <span className="font-bold text-xs sm:text-sm">
              الشهادة الأكاديمية الموثّقة — {certificate.verificationCode}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#62467D] hover:bg-[#62467D]/90 text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-[0.97] disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'جاري التصدير...' : 'تحميل كصورة PNG عالية الدقة'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#C66F50] hover:bg-[#C66F50]/90 text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-[0.97]"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / حفظ PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center justify-center"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Certificate Sheet */}
        <div className="p-3 sm:p-6 bg-[#F7F1E7]/50">
          {certificate.isRevoked && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-bold text-right">
              تنبيه: هذه الشهادة ملغاة رسمياً بتاريخ {certificate.revokedAt || 'غير محدد'}
              {certificate.revokedReason ? ` — السبب: ${certificate.revokedReason}` : ''}.
            </div>
          )}

          {isCanvaMode ? (
            <div
              id="nafas-certificate-print-area"
              className="nafas-print-certificate-sheet relative w-full aspect-[297/210] rounded-xl overflow-hidden shadow-xl border border-[#6B463B]/30 bg-white select-none"
            >
              <img
                src={safeTemplateUrl}
                alt="قالب الشهادة"
                className="w-full h-full object-cover"
              />
              <div
                style={{
                  left: `${layout.participantName.xPercent}%`,
                  top: `${layout.participantName.yPercent}%`,
                  fontSize: `${layout.participantName.fontSizePx}px`,
                  color: layout.participantName.color,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 font-black text-center whitespace-nowrap max-w-[85%] truncate"
              >
                {certificate.participantName}
              </div>
              <div
                style={{
                  left: `${layout.workshopTitle.xPercent}%`,
                  top: `${layout.workshopTitle.yPercent}%`,
                  fontSize: `${layout.workshopTitle.fontSizePx}px`,
                  color: layout.workshopTitle.color,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 font-bold text-center max-w-[82%] leading-snug"
              >
                {certificate.workshopTitle}
              </div>
              <div
                style={{
                  left: `${layout.metaLine.xPercent}%`,
                  top: `${layout.metaLine.yPercent}%`,
                  fontSize: `${layout.metaLine.fontSizePx}px`,
                  color: layout.metaLine.color,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 font-semibold text-center whitespace-nowrap"
              >
                {certificate.issueDate} · {certificate.durationLabel} · {certificate.verificationCode}
              </div>
              {qrDataUrl && (
                <div
                  style={{
                    left: `${layout.qrBox.xPercent}%`,
                    top: `${layout.qrBox.yPercent}%`,
                    width: `${layout.qrBox.sizePx}px`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 bg-white p-1.5 rounded-lg shadow border border-[#B797D0]/50 text-center"
                >
                  <img src={qrDataUrl} alt="QR Code" className="w-full h-auto" />
                  <div className="text-[9px] font-mono font-bold text-[#222238] mt-0.5 truncate">
                    {certificate.verificationCode}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              id="nafas-certificate-print-area"
              className="nafas-print-certificate-sheet relative w-full aspect-[297/210] rounded-xl overflow-hidden shadow-xl bg-gradient-to-br from-[#F7F1E7] via-white to-[#F7F1E7] p-3 sm:p-6 flex flex-col justify-between text-center border-4 border-[#6B463B]"
              dir="rtl"
            >
              {/* Inner Decorative Copper & Lilac Borders */}
              <div className="absolute inset-2 sm:inset-2.5 border-2 border-[#C66F50]/80 rounded-lg pointer-events-none" />
              <div className="absolute inset-3 sm:inset-4 border border-[#B797D0]/70 rounded-md pointer-events-none" />
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-40 sm:w-52 h-1.5 bg-[#62467D] rounded-b-md pointer-events-none" />

              {/* Subtle Center Watermark */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.045] pointer-events-none">
                <OrchidMotif className="w-56 h-56 sm:w-72 sm:h-72 text-[#62467D]" />
              </div>

              {/* Header */}
              <div className="relative z-10 flex flex-col items-center gap-0.5 pt-1">
                <NafasLogo variant="icon" size="md" />
                <div className="text-[10px] sm:text-xs font-extrabold text-[#62467D] tracking-wide">
                  منصة نَفَس للبيئة الاجتماعية • NAFAS SOCIAL ENVIRONMENT PLATFORM
                </div>
                <div className="text-[8px] sm:text-[10px] font-mono text-[#6B463B] tracking-widest">
                  ACADEMIC TRAINING &amp; DEVELOPMENT UNIT
                </div>
                <h2 className="text-lg sm:text-2xl font-black text-[#222238] mt-0.5">
                  شهادة إتمام ورشة تدريبية
                </h2>
                <div className="text-[9px] sm:text-[11px] font-serif tracking-widest text-[#C66F50] font-bold">
                  CERTIFICATE OF COMPLETION
                </div>
              </div>

              {/* Body */}
              <div className="relative z-10 space-y-1 sm:space-y-1.5 my-auto px-3 sm:px-10">
                <p className="text-[11px] sm:text-sm font-semibold text-[#6B463B]">
                  تشهد منصة نَفَس للبيئة الاجتماعية بأن المشارك / المشاركة:
                </p>
                <div
                  className={`${nameFontSizeClass} font-black text-[#222238] border-b-2 border-[#B797D0]/60 pb-1 px-4 inline-block max-w-full break-words`}
                >
                  {certificate.participantName}
                </div>
                <p className="text-[10px] sm:text-xs text-[#222238]/90">
                  قد أتمّ بنجاح متطلبات الورشة التدريبية المعتمدة بعنوان:
                </p>
                <div className={`${titleFontSizeClass} font-black text-[#62467D] leading-snug`}>
                  «{certificate.workshopTitle}»
                </div>
                <div className="text-[9px] sm:text-xs font-semibold text-[#6B463B] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
                  <span>نظام التدريب: {certificate.deliveryMode}</span>
                  <span>·</span>
                  <span>المدة: {certificate.durationLabel}</span>
                  <span>·</span>
                  <span>تاريخ الإصدار: {certificate.issueDate}</span>
                </div>
              </div>

              {/* Bottom Signature Row + Official Seal + Scannable QR */}
              <div className="relative z-10 grid grid-cols-12 items-end gap-2 pt-1 pb-1.5 px-2 sm:px-5">
                {/* Instructor 1 */}
                <div className="col-span-4 flex flex-col items-center">
                  <TrainerSignatureSvg
                    signatureKey={firstInstructor.signatureKey}
                    className="w-20 sm:w-32 h-8 sm:h-10 -mb-1"
                  />
                  <div className="w-full max-w-[165px] border-t border-[#6B463B]/60 pt-1">
                    <div className="text-[9px] sm:text-xs font-black text-[#222238]">
                      {firstInstructor.name}
                    </div>
                    <div className="text-[8px] sm:text-[10px] text-[#6B463B] font-semibold">
                      {firstInstructor.role}
                    </div>
                  </div>
                </div>

                {/* Center Seal */}
                <div className="col-span-3 flex flex-col items-center justify-center">
                  <div className="w-14 h-14 sm:w-18 sm:h-18 rounded-full border-2 border-[#62467D] bg-[#F7F1E7] flex flex-col items-center justify-center p-1 shadow-inner ring-2 ring-[#C66F50]/40 ring-offset-1">
                    <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#62467D]" />
                    <span className="text-[7px] sm:text-[8px] font-black text-[#62467D] leading-tight mt-0.5">
                      الختم الأكاديمي
                    </span>
                    <span className="text-[6px] sm:text-[7px] font-bold text-[#6B463B]">
                      المعتمد — نَفَس
                    </span>
                  </div>
                  <div className="text-[7px] sm:text-[8px] font-mono text-[#6B463B] mt-0.5 truncate max-w-full">
                    {certificate.digitalSealHash}
                  </div>
                </div>

                {/* Instructor 2 */}
                <div className="col-span-3 flex flex-col items-center">
                  <TrainerSignatureSvg
                    signatureKey={secondInstructor.signatureKey}
                    className="w-20 sm:w-32 h-8 sm:h-10 -mb-1"
                  />
                  <div className="w-full max-w-[165px] border-t border-[#6B463B]/60 pt-1">
                    <div className="text-[9px] sm:text-xs font-black text-[#222238]">
                      {secondInstructor.name}
                    </div>
                    <div className="text-[8px] sm:text-[10px] text-[#6B463B] font-semibold">
                      {secondInstructor.role}
                    </div>
                  </div>
                </div>

                {/* Real Scannable QR Code */}
                <div className="col-span-2 flex flex-col items-center justify-end">
                  <div className="bg-white p-1 rounded-lg border border-[#B797D0]/60 shadow-sm">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code ${certificate.verificationCode}`}
                        className="w-12 h-12 sm:w-16 sm:h-16 block"
                      />
                    ) : (
                      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-stone-100 animate-pulse rounded" />
                    )}
                    <div className="text-[6px] sm:text-[8px] font-mono font-bold text-[#222238] mt-0.5 text-center truncate">
                      {certificate.verificationCode}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        {downloading && (
          <div className="no-print px-4 pb-4">
            <LaborProgressTracker
              active={downloading}
              title="تجهيز الشهادة عالية الدقة (2000×1414)"
              steps={[
                'رسم الإطار الأكاديمي والزخارف والختم الرقمي...',
                'توليد رمز التحقق QR الموثّق محلياً...',
                'تصدير ملف PNG بجودة الطباعة...',
              ]}
              stepIntervalMs={500}
            />
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};
