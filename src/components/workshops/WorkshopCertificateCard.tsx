'use client';

import { LaborProgressTracker } from '@/components/motion/MotionPrimitives';
import { motion } from 'framer-motion';
import { SPRING_SHEET, isDismissSwipe } from '@/lib/ui/motionTokens';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Download, Printer, X } from 'lucide-react';
import { WorkshopCertificate, WorkshopInstructor } from '@/types/workshops';
import {
  DEFAULT_CANVA_TEMPLATE_LAYOUT,
  DEFAULT_WORKSHOP_INSTRUCTORS,
  getVerificationUrl,
} from '@/lib/workshops/workshopService';
import { TrainerSignatureSvg } from './TrainerSignatures';
import { enqueueBackgroundTask } from '@/lib/perf/backgroundQueue';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';

interface WorkshopCertificateCardProps {
  certificate: WorkshopCertificate | null;
  onClose: () => void;
}

const FOREST_GREEN = '#113830';
const ANTIQUE_GOLD = '#B6934C';
const IVORY_PARCHMENT = '#FAF8F2';

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text || '');
}

function getEnglishInstructorMeta(inst: WorkshopInstructor, index: number): {
  name: string;
  role: string;
  signatureKey: string;
} {
  if (inst.signatureKey === 'ahmed_aziz' || inst.name.includes('أحمد')) {
    return {
      name: 'Ahmed Safaa Al-Din Aziz',
      role: 'Certified Trainer & Lecturer',
      signatureKey: 'ahmed_aziz',
    };
  }
  if (inst.signatureKey === 'malak_aziz' || inst.name.includes('ملك')) {
    return {
      name: 'Malak Haider Aziz',
      role: 'Certified Trainer & Lecturer',
      signatureKey: 'malak_aziz',
    };
  }
  return {
    name: hasArabicScript(inst.name) ? inst.name : inst.name.trim(),
    role: hasArabicScript(inst.role) ? 'Certified Trainer & Lecturer' : inst.role || 'Certified Trainer',
    signatureKey: inst.signatureKey || (index === 0 ? 'ahmed_aziz' : 'malak_aziz'),
  };
}

function getEnglishWorkshopTitle(rawTitle: string): string {
  const clean = (rawTitle || '').trim();
  if (!clean) return 'ENVIRONMENTAL MONITORING & SUSTAINABILITY WORKSHOP';
  if (!hasArabicScript(clean)) {
    return clean.toUpperCase();
  }
  if (clean.includes('بيئة العراق')) {
    return 'IRAQ ENVIRONMENT & FIELD MONITORING WORKSHOP';
  }
  if (clean.includes('تشجير') || clean.includes('نبات')) {
    return 'ECOLOGICAL RESTORATION & BOTANICAL CARE WORKSHOP';
  }
  return 'ACCREDITED ENVIRONMENTAL TRAINING WORKSHOP';
}

function getEnglishDurationLabel(rawDuration: string): string {
  const clean = (rawDuration || '').trim();
  if (!hasArabicScript(clean)) return clean || '2 Training Hours';
  const numMatch = clean.match(/\d+/);
  if (numMatch) {
    return `${numMatch[0]} Training Hours`;
  }
  return '2 Training Hours';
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
  ctx.strokeStyle = FOREST_GREEN;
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

function drawBotanicalWatermark(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.strokeStyle = FOREST_GREEN;
  ctx.fillStyle = FOREST_GREEN;
  ctx.translate(W / 2, H / 2 - 20);
  ctx.lineWidth = 4;

  // Central stem
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.quadraticCurveTo(-12, 40, 0, -240);
  ctx.stroke();

  // Minimal symmetric botanical leaves
  const leaves = [
    { y: 120, angle: -0.65, scale: 1.0 },
    { y: 65, angle: 0.65, scale: 0.95 },
    { y: -25, angle: -0.58, scale: 0.85 },
    { y: -85, angle: 0.58, scale: 0.8 },
    { y: -170, angle: -0.42, scale: 0.65 },
  ];
  for (const lf of leaves) {
    ctx.save();
    ctx.translate(0, lf.y);
    ctx.rotate(lf.angle);
    ctx.scale(lf.scale, lf.scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(45, -40, 120, -35, 165, -80);
    ctx.bezierCurveTo(110, -10, 55, 15, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawTopEmblemCanvas(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  // Dark forest green circle
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fillStyle = FOREST_GREEN;
  ctx.fill();

  // Inner antique gold ring
  ctx.beginPath();
  ctx.arc(cx, cy, 37, 0, Math.PI * 2);
  ctx.strokeStyle = ANTIQUE_GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Minimal gold botanical stem inside emblem
  ctx.strokeStyle = ANTIQUE_GOLD;
  ctx.fillStyle = ANTIQUE_GOLD;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 16);
  ctx.lineTo(cx, cy - 12);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy + 4);
  ctx.bezierCurveTo(cx - 18, cy - 2, cx - 20, cy - 18, cx - 4, cy - 16);
  ctx.bezierCurveTo(cx - 2, cy - 8, cx - 1, cy - 2, cx, cy + 4);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy + 2);
  ctx.bezierCurveTo(cx + 18, cy - 4, cx + 20, cy - 18, cx + 4, cy - 16);
  ctx.bezierCurveTo(cx + 2, cy - 8, cx + 1, cy - 2, cx, cy + 2);
  ctx.fill();

  ctx.restore();
}

function drawCornerBracket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number
) {
  const len = 34;
  ctx.save();
  ctx.strokeStyle = ANTIQUE_GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + dx * len, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, y + dy * len);
  ctx.stroke();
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
      width: 240,
      margin: 1,
      color: { dark: FOREST_GREEN, light: IVORY_PARCHMENT },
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

  const rawInstructors =
    certificate.instructors && certificate.instructors.length > 0
      ? certificate.instructors
      : DEFAULT_WORKSHOP_INSTRUCTORS;

  const firstInstructor = getEnglishInstructorMeta(
    rawInstructors[0] || DEFAULT_WORKSHOP_INSTRUCTORS[0],
    0
  );
  const secondInstructor = getEnglishInstructorMeta(
    rawInstructors[1] || DEFAULT_WORKSHOP_INSTRUCTORS[1],
    1
  );

  const workshopTitleEn = getEnglishWorkshopTitle(certificate.workshopTitle);
  const durationEn = getEnglishDurationLabel(certificate.durationLabel);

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
      ? 'text-xl sm:text-3xl'
      : certificate.participantName.length > 24
      ? 'text-2xl sm:text-4xl'
      : 'text-3xl sm:text-5xl';

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await enqueueBackgroundTask(
        async () => {
          if (typeof document !== 'undefined' && document.fonts?.ready) {
            await document.fonts.ready;
          }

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
            ctx.direction = hasArabicScript(certificate.participantName) ? 'rtl' : 'ltr';

            ctx.fillStyle = layout.participantName.color;
            ctx.font = `italic 600 ${Math.round(layout.participantName.fontSizePx * scaleX * 1.45)}px "Cormorant Garamond", "Amiri", Georgia, serif`;
            ctx.fillText(
              certificate.participantName,
              (layout.participantName.xPercent / 100) * W,
              (layout.participantName.yPercent / 100) * H
            );

            ctx.fillStyle = layout.workshopTitle.color;
            ctx.font = `700 ${Math.round(layout.workshopTitle.fontSizePx * scaleX * 1.35)}px "Plus Jakarta Sans", "IBM Plex Sans Arabic", sans-serif`;
            ctx.fillText(
              certificate.workshopTitle,
              (layout.workshopTitle.xPercent / 100) * W,
              (layout.workshopTitle.yPercent / 100) * H
            );

            ctx.fillStyle = layout.metaLine.color;
            ctx.font = `600 ${Math.round(layout.metaLine.fontSizePx * scaleX * 1.35)}px "Plus Jakarta Sans", monospace`;
            ctx.fillText(
              `${certificate.issueDate} · ${durationEn} · ${certificate.verificationCode}`,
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
              ctx.fillStyle = FOREST_GREEN;
              ctx.font = '700 18px monospace';
              ctx.fillText(certificate.verificationCode, qx + qrSize / 2, qy + qrSize + 18);
            }
          } else {
            // 1. Calm Soft Ivory / Parchment Background
            ctx.fillStyle = IVORY_PARCHMENT;
            ctx.fillRect(0, 0, W, H);

            // 2. Outer Forest Green Frame + Inner Antique Gold Double Hairline Borders
            ctx.strokeStyle = FOREST_GREEN;
            ctx.lineWidth = 14;
            ctx.strokeRect(36, 36, W - 72, H - 72);

            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(62, 62, W - 124, H - 124);

            ctx.lineWidth = 1.25;
            ctx.strokeRect(74, 74, W - 148, H - 148);

            // Minimalist L-Shaped Corner Brackets
            drawCornerBracket(ctx, 90, 90, 1, 1);
            drawCornerBracket(ctx, W - 90, 90, -1, 1);
            drawCornerBracket(ctx, 90, H - 90, 1, -1);
            drawCornerBracket(ctx, W - 90, H - 90, -1, -1);

            // 3. Subtle Botanical Leaf Watermark (6% opacity)
            drawBotanicalWatermark(ctx, W, H);

            // 4. Top Minimal Circular Forest-Green & Gold Emblem
            drawTopEmblemCanvas(ctx, W / 2, 160);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.direction = 'ltr';

            // Platform caption
            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText('NAFAS ENVIRONMENTAL PLATFORM', W / 2, 232);

            // Main Serif Heading
            ctx.fillStyle = FOREST_GREEN;
            ctx.font = '700 66px "Cormorant Garamond", Georgia, serif';
            ctx.fillText('CERTIFICATE OF COMPLETION', W / 2, 300);

            // Workshop Subtitle Framed Between Thin Antique Gold Horizontal Lines
            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(W / 2 - 430, 355);
            ctx.lineTo(W / 2 + 430, 355);
            ctx.stroke();

            ctx.fillStyle = FOREST_GREEN;
            const subFontSize = workshopTitleEn.length > 48 ? 20 : 24;
            ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
            ctx.fillText(workshopTitleEn, W / 2, 388);

            ctx.beginPath();
            ctx.moveTo(W / 2 - 430, 421);
            ctx.lineTo(W / 2 + 430, 421);
            ctx.stroke();

            // Presenter Line (Italic Serif)
            ctx.fillStyle = 'rgba(17, 56, 48, 0.8)';
            ctx.font = 'italic 400 32px "Cormorant Garamond", Georgia, serif';
            ctx.fillText('This certificate is proudly presented to', W / 2, 495);

            // Recipient Name (Refined Italic Serif + Thin Gold Underline)
            ctx.direction = hasArabicScript(certificate.participantName) ? 'rtl' : 'ltr';
            const recSize = certificate.participantName.length > 30 ? 68 : 86;
            ctx.fillStyle = FOREST_GREEN;
            ctx.font = `italic 600 ${recSize}px "Cormorant Garamond", "Amiri", Georgia, serif`;
            ctx.fillText(certificate.participantName, W / 2, 588);

            ctx.direction = 'ltr';
            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(W / 2 - 390, 646);
            ctx.lineTo(W / 2 + 390, 646);
            ctx.stroke();

            // Clean 2-Line Formal English Recognition Paragraph
            ctx.fillStyle = 'rgba(17, 56, 48, 0.88)';
            ctx.font = '400 25px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(
              `In recognition of successfully completing the accredited training program (${durationEn})`,
              W / 2,
              710
            );
            ctx.fillText(
              'and demonstrating practical proficiency in environmental field assessment with NAFAS Iraq.',
              W / 2,
              750
            );

            // Muted-Gold Skills / Topics Strip
            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(
              'ENVIRONMENTAL IMPACT   ·   SUSTAINABILITY   ·   FIELD MONITORING   ·   NAFAS IRAQ',
              W / 2,
              818
            );

            // Delicate Horizontal Divider with Diamond Accent (• ◆ •)
            ctx.strokeStyle = 'rgba(182, 147, 76, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(W / 2 - 360, 868);
            ctx.lineTo(W / 2 - 26, 868);
            ctx.moveTo(W / 2 + 26, 868);
            ctx.lineTo(W / 2 + 360, 868);
            ctx.stroke();

            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '600 20px Georgia, serif';
            ctx.fillText('◆', W / 2, 869);

            // Bottom Footer Row: Left (Ahmed + Official Seal), Center (QR + ID/Date), Right (Malak)
            const sigLineY = 1135;
            const leftSigX = 330;
            const sealX = 635;
            const qrCenterX = W / 2;
            const rightSigX = W - 360;

            // Left: Ahmed Signature
            drawSignatureOnCanvas(ctx, firstInstructor.signatureKey, leftSigX, 1025);
            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(leftSigX - 155, sigLineY);
            ctx.lineTo(leftSigX + 155, sigLineY);
            ctx.stroke();

            ctx.fillStyle = FOREST_GREEN;
            ctx.font = '700 24px "Plus Jakarta Sans", "Amiri", sans-serif';
            ctx.fillText(firstInstructor.name, leftSigX, sigLineY + 34);
            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(firstInstructor.role, leftSigX, sigLineY + 64);

            // Official Dark-Green & Antique-Gold NAFAS Seal (paired left-center)
            const sealY = 1105;
            ctx.beginPath();
            ctx.arc(sealX, sealY, 68, 0, Math.PI * 2);
            ctx.fillStyle = FOREST_GREEN;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sealX, sealY, 60, 0, Math.PI * 2);
            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 2.2;
            ctx.stroke();

            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
            ctx.fillText('NAFAS PLATFORM', sealX, sealY - 22);
            ctx.fillStyle = IVORY_PARCHMENT;
            ctx.font = '700 17px "Cormorant Garamond", serif';
            ctx.fillText('OFFICIAL', sealX, sealY);
            ctx.fillText('VERIFIED SEAL', sealX, sealY + 20);

            // Center: QR Code inside Antique Gold Frame + Certificate ID & Issue Date
            if (qrImg) {
              const qrSize = 152;
              const qrX = qrCenterX - qrSize / 2;
              const qrY = 985;
              ctx.fillStyle = IVORY_PARCHMENT;
              ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
              ctx.strokeStyle = ANTIQUE_GOLD;
              ctx.lineWidth = 2;
              ctx.strokeRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
              ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

              ctx.fillStyle = FOREST_GREEN;
              ctx.font = '700 19px monospace';
              ctx.fillText(certificate.verificationCode, qrCenterX, qrY + qrSize + 36);
              ctx.fillStyle = ANTIQUE_GOLD;
              ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
              ctx.fillText(`Issued: ${certificate.issueDate}`, qrCenterX, qrY + qrSize + 64);
            }

            // Right: Malak Signature
            drawSignatureOnCanvas(ctx, secondInstructor.signatureKey, rightSigX, 1025);
            ctx.strokeStyle = ANTIQUE_GOLD;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(rightSigX - 155, sigLineY);
            ctx.lineTo(rightSigX + 155, sigLineY);
            ctx.stroke();

            ctx.fillStyle = FOREST_GREEN;
            ctx.font = '700 24px "Plus Jakarta Sans", "Amiri", sans-serif';
            ctx.fillText(secondInstructor.name, rightSigX, sigLineY + 34);
            ctx.fillStyle = ANTIQUE_GOLD;
            ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(secondInstructor.role, rightSigX, sigLineY + 64);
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
      className="fixed inset-0 z-50 overflow-y-auto bg-[#113830]/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 font-arabic"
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
        className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-[#B6934C]/40 overflow-hidden my-auto"
      >
        {/* Top Action Bar (hidden during print) */}
        <div className="no-print bg-[#113830] text-[#FAF8F2] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#B6934C]" />
            <span className="font-bold text-xs sm:text-sm">
              الشهادة الأكاديمية الموثّقة — {certificate.verificationCode}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#B6934C] hover:bg-[#a38240] text-[#113830] text-xs font-black flex items-center gap-1.5 transition-all active:scale-[0.97] disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'جاري التصدير...' : 'تحميل كصورة PNG عالية الدقة'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-[0.97]"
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
        <div className="p-3 sm:p-6 bg-[#FAF8F2]/80">
          {certificate.isRevoked && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-bold text-right">
              تنبيه: هذه الشهادة ملغاة رسمياً بتاريخ {certificate.revokedAt || 'غير محدد'}
              {certificate.revokedReason ? ` — السبب: ${certificate.revokedReason}` : ''}.
            </div>
          )}

          {isCanvaMode ? (
            <div
              id="nafas-certificate-print-area"
              className="nafas-print-certificate-sheet relative w-full aspect-[297/210] rounded-xl overflow-hidden shadow-xl border border-[#113830]/30 bg-white select-none"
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
                className="font-cert-serif italic absolute -translate-x-1/2 -translate-y-1/2 font-semibold text-center whitespace-nowrap max-w-[85%] truncate"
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
                className="font-cert-sans absolute -translate-x-1/2 -translate-y-1/2 font-bold text-center max-w-[82%] leading-snug"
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
                className="font-cert-sans absolute -translate-x-1/2 -translate-y-1/2 font-semibold text-center whitespace-nowrap"
              >
                {certificate.issueDate} · {durationEn} · {certificate.verificationCode}
              </div>
              {qrDataUrl && (
                <div
                  style={{
                    left: `${layout.qrBox.xPercent}%`,
                    top: `${layout.qrBox.yPercent}%`,
                    width: `${layout.qrBox.sizePx}px`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 bg-white p-1.5 rounded-lg shadow border border-[#B6934C]/60 text-center"
                >
                  <img src={qrDataUrl} alt="QR Code" className="w-full h-auto" />
                  <div className="text-[9px] font-mono font-bold text-[#113830] mt-0.5 truncate">
                    {certificate.verificationCode}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              id="nafas-certificate-print-area"
              className="nafas-print-certificate-sheet relative w-full aspect-[297/210] overflow-hidden shadow-xl bg-[#FAF8F2] p-4 sm:p-7 flex flex-col justify-between text-center border-[5px] border-[#113830] font-cert-sans text-[#113830]"
              dir="ltr"
            >
              {/* Inner Decorative Antique Gold Double Hairline Borders */}
              <div className="absolute inset-2 sm:inset-2.5 border border-[#B6934C]/75 pointer-events-none" />
              <div className="absolute inset-3 sm:inset-3.5 border border-[#B6934C]/40 pointer-events-none" />

              {/* Crisp Minimalist L-Shaped Corner Brackets */}
              <div className="absolute top-4 left-4 w-4 h-4 sm:w-5 sm:h-5 border-t-2 border-l-2 border-[#B6934C] pointer-events-none" />
              <div className="absolute top-4 right-4 w-4 h-4 sm:w-5 sm:h-5 border-t-2 border-r-2 border-[#B6934C] pointer-events-none" />
              <div className="absolute bottom-4 left-4 w-4 h-4 sm:w-5 sm:h-5 border-b-2 border-l-2 border-[#B6934C] pointer-events-none" />
              <div className="absolute bottom-4 right-4 w-4 h-4 sm:w-5 sm:h-5 border-b-2 border-r-2 border-[#B6934C] pointer-events-none" />

              {/* Ultra-Light Botanical Leaf/Stem Vector Watermark (6% opacity) */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.06] pointer-events-none">
                <svg viewBox="0 0 220 260" className="w-52 h-60 sm:w-68 sm:h-80 text-[#113830]" aria-hidden="true">
                  <path d="M110 245 Q104 130 110 20" stroke="currentColor" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                  <path d="M110 185 C72 172 54 140 62 118 C88 128 106 154 110 185 Z" fill="currentColor" />
                  <path d="M110 158 C148 145 166 113 158 91 C132 101 114 127 110 158 Z" fill="currentColor" />
                  <path d="M110 112 C78 100 64 74 70 55 C94 64 106 86 110 112 Z" fill="currentColor" />
                  <path d="M110 86 C142 74 156 48 150 29 C126 38 114 60 110 86 Z" fill="currentColor" />
                </svg>
              </div>

              {/* Header */}
              <div className="relative z-10 flex flex-col items-center gap-1 pt-0.5">
                {/* Circular Dark-Green & Antique-Gold NAFAS Minimal Emblem */}
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#113830] border-2 border-[#B6934C] flex items-center justify-center shadow-sm">
                  <svg viewBox="0 0 32 32" className="w-5 h-5 sm:w-6 sm:h-6 text-[#B6934C]" aria-hidden="true">
                    <path d="M16 25 V9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    <path d="M16 18 C9 16 7 9 13 9 C15 11 16 14 16 18 Z" fill="currentColor" />
                    <path d="M16 17 C23 15 25 8 19 8 C17 10 16 13 16 17 Z" fill="currentColor" />
                  </svg>
                </div>

                <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-[0.26em] text-[#B6934C] mt-0.5">
                  NAFAS ENVIRONMENTAL PLATFORM
                </div>

                <h2 className="font-cert-serif text-lg sm:text-3xl font-bold uppercase tracking-[0.2em] text-[#113830]">
                  CERTIFICATE OF COMPLETION
                </h2>

                {/* Workshop Subtitle Framed Between Thin Antique-Gold Horizontal Lines */}
                <div className="w-full max-w-xl mx-auto border-y border-[#B6934C]/70 py-1 my-0.5 px-3">
                  <div className="text-[9px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[#113830] truncate">
                    {workshopTitleEn}
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="relative z-10 space-y-1 sm:space-y-2 my-auto px-4 sm:px-14">
                <p className="font-cert-serif italic text-xs sm:text-base text-[#113830]/80">
                  This certificate is proudly presented to
                </p>

                <div
                  className={`font-cert-serif italic font-semibold ${nameFontSizeClass} text-[#113830] border-b border-[#B6934C]/85 pb-1 px-6 inline-block max-w-full break-words leading-tight`}
                  dir={hasArabicScript(certificate.participantName) ? 'rtl' : 'ltr'}
                >
                  {certificate.participantName}
                </div>

                <p className="text-[9px] sm:text-xs text-[#113830]/85 max-w-2xl mx-auto leading-relaxed">
                  In recognition of successfully completing the accredited training program ({durationEn})
                  and demonstrating practical proficiency in environmental field assessment with NAFAS Iraq.
                </p>

                <div className="text-[7px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] text-[#B6934C] pt-0.5">
                  ENVIRONMENTAL IMPACT · SUSTAINABILITY · FIELD MONITORING · NAFAS IRAQ
                </div>

                {/* Delicate Divider with Diamond Accent */}
                <div className="flex items-center justify-center gap-2 max-w-md mx-auto pt-0.5">
                  <div className="flex-1 h-px bg-[#B6934C]/55" />
                  <span className="text-[9px] sm:text-xs text-[#B6934C]">◆</span>
                  <div className="flex-1 h-px bg-[#B6934C]/55" />
                </div>
              </div>

              {/* Bottom Footer Row (Preserving Ahmed & Malak Signatures + Seal + QR) */}
              <div className="relative z-10 grid grid-cols-12 items-end gap-2 pt-1 pb-1 px-2 sm:px-6">
                {/* Left: Ahmed Signature + Circular Official Seal */}
                <div className="col-span-5 flex items-end justify-center gap-2 sm:gap-4">
                  <div className="flex flex-col items-center">
                    <TrainerSignatureSvg
                      signatureKey={firstInstructor.signatureKey}
                      strokeColor="#113830"
                      className="w-20 sm:w-28 h-8 sm:h-10 -mb-1"
                    />
                    <div className="w-full min-w-[115px] sm:min-w-[148px] border-t border-[#B6934C]/70 pt-1">
                      <div className="text-[8px] sm:text-[11px] font-bold text-[#113830]">
                        {firstInstructor.name}
                      </div>
                      <div className="text-[7px] sm:text-[9px] text-[#B6934C] font-semibold">
                        {firstInstructor.role}
                      </div>
                    </div>
                  </div>

                  {/* Official Dark-Green & Antique-Gold Seal */}
                  <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-[#113830] border-2 border-[#B6934C] flex flex-col items-center justify-center p-1 shadow-sm shrink-0">
                    <span className="text-[5px] sm:text-[6.5px] font-bold uppercase tracking-wider text-[#B6934C]">
                      NAFAS
                    </span>
                    <span className="font-cert-serif text-[7px] sm:text-[8.5px] font-bold text-[#FAF8F2] leading-tight text-center">
                      OFFICIAL
                      <br />
                      SEAL
                    </span>
                  </div>
                </div>

                {/* Center: Crisp Scannable QR Code in Thin Antique Gold Square Border */}
                <div className="col-span-3 flex flex-col items-center justify-end">
                  <div className="bg-[#FAF8F2] p-1 sm:p-1.5 border border-[#B6934C] shadow-xs">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code ${certificate.verificationCode}`}
                        className="w-11 h-11 sm:w-14 sm:h-14 block"
                      />
                    ) : (
                      <div className="w-11 h-11 sm:w-14 sm:h-14 bg-stone-200/70 animate-pulse" />
                    )}
                  </div>
                  <div className="text-[6px] sm:text-[8px] font-mono font-bold text-[#113830] mt-1 tracking-wide truncate max-w-full">
                    {certificate.verificationCode}
                  </div>
                  <div className="text-[6px] sm:text-[7.5px] text-[#B6934C] font-semibold">
                    Issued: {certificate.issueDate}
                  </div>
                </div>

                {/* Right: Malak Signature */}
                <div className="col-span-4 flex flex-col items-center">
                  <TrainerSignatureSvg
                    signatureKey={secondInstructor.signatureKey}
                    strokeColor="#113830"
                    className="w-20 sm:w-28 h-8 sm:h-10 -mb-1"
                  />
                  <div className="w-full max-w-[165px] border-t border-[#B6934C]/70 pt-1">
                    <div className="text-[8px] sm:text-[11px] font-bold text-[#113830]">
                      {secondInstructor.name}
                    </div>
                    <div className="text-[7px] sm:text-[9px] text-[#B6934C] font-semibold">
                      {secondInstructor.role}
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
                'تحميل الخطوط والإطار الأخضر والزخارف الذهبية...',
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
