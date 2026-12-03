import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
  detectImageMimeFromMagicBytes,
  validateImageFileSync,
  validateImageMagicBytes,
} from '../src/lib/security/imageUploadValidator';
import { nafasReports } from '../src/lib/reports/reportService';

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('Image Upload Hardening & AI API Security Verification', () => {
  it('detects genuine JPEG, PNG, and WebP magic bytes and rejects non-raster payloads', () => {
    expect(detectImageMimeFromMagicBytes(JPEG_BYTES)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(PNG_BYTES)).toBe('image/png');
    expect(detectImageMimeFromMagicBytes(WEBP_BYTES)).toBe('image/webp');

    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html><script>alert(1)</script></html>');
    const pdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj');

    expect(detectImageMimeFromMagicBytes(svgBytes)).toBeNull();
    expect(detectImageMimeFromMagicBytes(htmlBytes)).toBeNull();
    expect(detectImageMimeFromMagicBytes(pdfBytes)).toBeNull();
  });

  it('enforces strict 5MB pre-compression limit and MIME/extension allowlist', () => {
    expect(MAX_IMAGE_UPLOAD_BYTES).toBe(5 * 1024 * 1024);
    expect([...ALLOWED_IMAGE_MIME_TYPES]).toEqual(['image/jpeg', 'image/png', 'image/webp']);

    const exactLimitFile = new File([JPEG_BYTES], 'ok.jpg', { type: 'image/jpeg' });
    Object.defineProperty(exactLimitFile, 'size', { value: MAX_IMAGE_UPLOAD_BYTES });
    expect(validateImageFileSync(exactLimitFile).valid).toBe(true);

    const overLimitFile = new File([JPEG_BYTES], 'too-big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(overLimitFile, 'size', { value: MAX_IMAGE_UPLOAD_BYTES + 1 });
    expect(validateImageFileSync(overLimitFile).valid).toBe(false);

    const svgFile = new File(['<svg></svg>'], 'vector.svg', { type: 'image/svg+xml' });
    expect(validateImageFileSync(svgFile).valid).toBe(false);

    const spoofedExt = new File([JPEG_BYTES], 'payload.svg', { type: 'image/jpeg' });
    expect(validateImageFileSync(spoofedExt).valid).toBe(false);
  });

  it('rejects extension and MIME spoofing via magic-byte header verification', async () => {
    const svgDisguisedAsJpg = new File(
      ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
      'malicious.jpg',
      { type: 'image/jpeg' }
    );
    const res1 = await validateImageMagicBytes(svgDisguisedAsJpg);
    expect(res1.valid).toBe(false);

    const pngDisguisedAsJpg = new File([PNG_BYTES], 'fake.jpg', { type: 'image/jpeg' });
    const res2 = await validateImageMagicBytes(pngDisguisedAsJpg);
    expect(res2.valid).toBe(false);

    const validPng = new File([PNG_BYTES], 'leaf.png', { type: 'image/png' });
    const res3 = await validateImageMagicBytes(validPng);
    expect(res3.valid).toBe(true);
    expect(res3.detectedMime).toBe('image/png');
  });

  it('blocks spoofed SVG upload in reportService.uploadEvidenceImage before Storage call', async () => {
    vi.spyOn(nafasReports, 'isConfigured').mockReturnValue(true);
    const spoofedFile = new File(['<svg onload="alert(1)"></svg>'], 'evidence.jpg', {
      type: 'image/jpeg',
    });

    await expect(nafasReports.uploadEvidenceImage(spoofedFile, 'baghdad')).rejects.toThrow(
      /توقيع|محتوى الملف لا يطابق صورة حقيقية/
    );
  });

  it('verifies GEMINI_API_KEY is strictly server-side and analyze-plant hardening is intact', () => {
    const analyzerPath = path.resolve(__dirname, '../src/components/clinic/PlantPhotoAnalyzer.tsx');
    const analyzerSrc = fs.readFileSync(analyzerPath, 'utf-8');
    expect(analyzerSrc).not.toContain('Deno.env');
    expect(analyzerSrc).not.toContain('NEXT_PUBLIC_GEMINI');
    expect(analyzerSrc).toContain('IMAGE_ACCEPT_ATTR');
    expect(analyzerSrc).toContain('compressImageForAiAnalysis');

    const edgeFnPath = path.resolve(__dirname, '../supabase/functions/analyze-plant/index.ts');
    const edgeSrc = fs.readFileSync(edgeFnPath, 'utf-8');
    expect(edgeSrc).toContain("Deno.env.get('GEMINI_API_KEY')");
    expect(edgeSrc).toContain('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(edgeSrc).toContain('AbortSignal.timeout(15000)');
    expect(edgeSrc).toContain("['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.5-flash-lite']");
    expect(edgeSrc).toContain('rpc_consume_plant_ai_quota');
    expect(edgeSrc).toContain('rpc_refund_plant_ai_quota');
    expect(edgeSrc).toContain('INVALID_MIME_TYPE');
    expect(edgeSrc).toContain('checkSlidingWindowBurst');
    expect(edgeSrc).toContain('<user_observation>');
    expect(edgeSrc).toContain('</user_observation>');
  });
});
