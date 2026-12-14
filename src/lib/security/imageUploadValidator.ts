/**
 * NAFAS | نَفَس — Reusable Image Upload Security Validator & Compressor
 *
 * Defense-in-depth client-side & shared validation:
 * - Strict MIME allowlist: image/jpeg, image/png, image/webp ONLY
 * - Rejects SVG, HTML, PDFs, scripts, and extension/MIME spoofing via magic bytes
 * - Enforces 5MB pre-compression cap before Canvas resizing/EXIF stripping
 * - Fail-closed Canvas re-encoding to strip EXIF metadata and compress payloads
 */

import { stripImageMetadata, type SanitizeImageResult } from '../media/imageSanitizer';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB pre-compression limit
export const IMAGE_ACCEPT_ATTR = 'image/jpeg,image/png,image/webp';

const MIME_EXTENSION_MAP: Record<AllowedImageMime, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

export interface ImageValidationResult {
  valid: boolean;
  detectedMime?: AllowedImageMime;
  error?: string;
}

export interface CompressedAiImageResult {
  base64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Inspects file header magic bytes to verify genuine raster image signature.
 * Explicitly rejects SVG, XML, HTML, PDF, ZIP, and script payloads.
 */
export function detectImageMimeFromMagicBytes(
  buffer: ArrayBuffer | Uint8Array
): AllowedImageMime | null {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" (0..3) .... "WEBP" (8..11)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function getSafeImageExtension(mimeType: string): 'jpg' | 'png' | 'webp' {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

const DANGEROUS_EMBEDDED_EXT_RE = /\.(php|phtml|phar|svg|svgz|html|htm|xhtml|js|mjs|cjs|exe|dll|bat|cmd|sh|ps1|jsp|asp|aspx|cgi)(?:\.|$)/i;

function getFileExtension(fileName: string): string | null {
  const trimmed = (fileName || '').trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return null;
  return trimmed.slice(lastDot + 1).toLowerCase();
}

/**
 * Synchronous pre-flight validation (MIME allowlist, filename extension consistency, 5MB cap).
 */
export function validateImageFileSync(
  file: File,
  maxBytes: number = MAX_IMAGE_UPLOAD_BYTES
): ImageValidationResult {
  if (!file) {
    return { valid: false, error: 'يرجى اختيار ملف صورة صالح.' };
  }

  const rawName = (file.name || '').trim();
  if (
    !rawName ||
    rawName.includes('..') ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(rawName) ||
    DANGEROUS_EMBEDDED_EXT_RE.test(rawName)
  ) {
    return {
      valid: false,
      error: 'اسم الملف غير مسموح به أو يحتوي على امتدادات خطرة مزدوجة.',
    };
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMime)) {
    return {
      valid: false,
      error: 'نوع الملف غير مدعوم. الصيغ المقبولة: JPEG, PNG, WebP فقط.',
    };
  }

  const ext = getFileExtension(file.name);
  if (ext !== null) {
    if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext as (typeof ALLOWED_IMAGE_EXTENSIONS)[number])) {
      return {
        valid: false,
        error: 'امتداد الملف غير مسموح. الصيغ المقبولة: JPG, PNG, WebP فقط.',
      };
    }
    const allowedExtsForMime = MIME_EXTENSION_MAP[file.type as AllowedImageMime];
    if (!allowedExtsForMime.includes(ext)) {
      return {
        valid: false,
        error: 'امتداد الملف لا يطابق نوع الصورة المعلن.',
      };
    }
  }

  if (file.size <= 0) {
    return { valid: false, error: 'ملف الصورة فارغ أو تالف.' };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      valid: false,
      error: `حجم الصورة يتجاوز الحد الأقصى المسموح به (${maxMb} ميجابايت).`,
    };
  }

  return { valid: true };
}

/**
 * Verifies genuine image magic bytes from file header to prevent extension/MIME spoofing.
 */
export async function validateImageMagicBytes(file: File): Promise<ImageValidationResult> {
  const syncResult = validateImageFileSync(file);
  if (!syncResult.valid) {
    return syncResult;
  }

  try {
    const headerBuffer = await file.slice(0, 32).arrayBuffer();
    const detectedMime = detectImageMimeFromMagicBytes(headerBuffer);
    if (!detectedMime) {
      return {
        valid: false,
        error: 'محتوى الملف لا يطابق صورة حقيقية (JPEG/PNG/WebP). تم رفض الملف لمنع انتحال الصيغة.',
      };
    }

    if (detectedMime !== file.type) {
      return {
        valid: false,
        error: 'توقيع الملف الفعلي لا يطابق نوع الصورة المحدد. تم رفض الملف.',
      };
    }

    const ext = getFileExtension(file.name);
    if (ext !== null && !MIME_EXTENSION_MAP[detectedMime].includes(ext)) {
      return {
        valid: false,
        error: 'امتداد الملف لا يطابق توقيعه الفعلي.',
      };
    }

    return { valid: true, detectedMime };
  } catch {
    return {
      valid: false,
      error: 'تعذّر قراءة بصمة الملف للتحقق من سلامته.',
    };
  }
}

/**
 * Full fail-closed upload pipeline:
 * 1. Validate MIME, extension, <= 5MB pre-compression size, and magic bytes
 * 2. Strip EXIF metadata and resize/compress via HTML5 Canvas
 * 3. Re-validate sanitized output
 */
export async function validateAndSanitizeImage(
  file: File,
  options: { maxBytes?: number; maxDimension?: number; quality?: number } = {}
): Promise<SanitizeImageResult> {
  const maxBytes = options.maxBytes ?? MAX_IMAGE_UPLOAD_BYTES;
  const maxDimension = options.maxDimension ?? 1920;
  const quality = options.quality ?? 0.88;

  const syncCheck = validateImageFileSync(file, maxBytes);
  if (!syncCheck.valid) {
    throw new Error(syncCheck.error || 'ملف الصورة غير صالح.');
  }

  const magicCheck = await validateImageMagicBytes(file);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'ملف الصورة غير صالح.');
  }

  const sanitized = await stripImageMetadata(file, quality, maxDimension);
  if (!sanitized || sanitized.stripped !== true) {
    throw new Error(
      'فشلت معالجة وتجريد بيانات الموقع والكاميرا الحساسة (EXIF) من الصورة. تم إيقاف الرفع التزاماً بسياسة الخصوصية وحماية هوية المبلغين.'
    );
  }

  const postCheck = validateImageFileSync(sanitized.file, maxBytes);
  if (!postCheck.valid) {
    throw new Error(postCheck.error || 'ملف الصورة المعالج غير صالح.');
  }

  return sanitized;
}

/**
 * Validated, fail-closed Canvas resize & EXIF-stripping compressor for AI plant diagnosis.
 */
export async function compressImageForAiAnalysis(
  file: File,
  options: {
    maxPreCompressBytes?: number;
    targetMaxBytes?: number;
    maxBytes?: number;
    maxDimension?: number;
    quality?: number;
  } = {}
): Promise<CompressedAiImageResult> {
  const maxPreCompressBytes = options.maxPreCompressBytes ?? 20 * 1024 * 1024; // Allow up to 20MB raw phone camera photos before Canvas compression
  const targetMaxBytes = options.targetMaxBytes ?? 390 * 1024; // Target < 400KB after compression
  const maxBytes = options.maxBytes ?? MAX_IMAGE_UPLOAD_BYTES;
  const maxDimension = options.maxDimension ?? 1024;
  const quality = options.quality ?? 0.78;

  const syncCheck = validateImageFileSync(file, Math.max(maxBytes, maxPreCompressBytes));
  if (!syncCheck.valid) {
    throw new Error(syncCheck.error || 'ملف الصورة غير صالح.');
  }

  const magicCheck = await validateImageMagicBytes(file);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'ملف الصورة غير صالح.');
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('ضغط الصورة بالمتصفح غير متاح في هذه البيئة.');
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('الملف المختار ليس صورة صالحة.'));
    };

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          reject(new Error('تعذّر تحديد أبعاد الصورة.'));
          return;
        }

        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذّر تهيئة معالج الصور (Canvas) لضغط الصورة بأمان.'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        let compressedUrl = canvas.toDataURL('image/jpeg', quality);
        if (!compressedUrl.startsWith('data:image/jpeg;base64,')) {
          reject(new Error('فشل ترميز الصورة المضغوطة.'));
          return;
        }

        let base64 = compressedUrl.split(',')[1] || '';
        let estimatedBytes = Math.floor((base64.length * 3) / 4);

        // Second-pass adaptive compression if dense foliage still exceeds targetMaxBytes (< 400KB)
        if (estimatedBytes > targetMaxBytes) {
          const secondUrl = canvas.toDataURL('image/jpeg', Math.min(0.62, quality));
          if (secondUrl.startsWith('data:image/jpeg;base64,')) {
            compressedUrl = secondUrl;
            base64 = compressedUrl.split(',')[1] || '';
            estimatedBytes = Math.floor((base64.length * 3) / 4);
          }
        }

        if (estimatedBytes > targetMaxBytes && (width > 800 || height > 800)) {
          const scale = 800 / Math.max(width, height);
          const w2 = Math.max(1, Math.round(width * scale));
          const h2 = Math.max(1, Math.round(height * scale));
          canvas.width = w2;
          canvas.height = h2;
          const ctx2 = canvas.getContext('2d');
          if (ctx2) {
            ctx2.drawImage(img, 0, 0, w2, h2);
            const thirdUrl = canvas.toDataURL('image/jpeg', 0.65);
            if (thirdUrl.startsWith('data:image/jpeg;base64,')) {
              width = w2;
              height = h2;
              compressedUrl = thirdUrl;
              base64 = compressedUrl.split(',')[1] || '';
              estimatedBytes = Math.floor((base64.length * 3) / 4);
            }
          }
        }

        if (!base64 || estimatedBytes > maxBytes) {
          reject(new Error('حجم الصورة بعد الضغط لا يزال كبيراً جداً. يرجى اختيار صورة أصغر.'));
          return;
        }

        resolve({
          base64,
          mimeType: 'image/jpeg',
          previewUrl: compressedUrl,
          width,
          height,
          sizeBytes: estimatedBytes,
        });
      } catch {
        reject(new Error('تعذّر ضغط وتجهيز الصورة.'));
      }
    };

    img.src = objectUrl;
  });
}
