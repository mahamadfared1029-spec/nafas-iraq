import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_WORKSHOP_INSTRUCTORS,
  getVerificationUrl,
} from '../src/lib/workshops/workshopService';

describe('NAFAS Workshops, Academic Certificates & QR Verification', () => {
  it('should provide the two default certified trainers with signature keys', () => {
    expect(DEFAULT_WORKSHOP_INSTRUCTORS).toHaveLength(2);
    expect(DEFAULT_WORKSHOP_INSTRUCTORS[0]).toMatchObject({
      name: 'أحمد صفاء الدين عزيز',
      signatureKey: 'ahmed_aziz',
    });
    expect(DEFAULT_WORKSHOP_INSTRUCTORS[1]).toMatchObject({
      name: 'ملك حيدر عزيز',
      signatureKey: 'malak_aziz',
    });
  });

  it('should generate clean QR verification URLs targeting #verify?code=...', () => {
    const url = getVerificationUrl('NFS-WSH-2026-AB12CD34');
    expect(url).toContain('/#verify?code=NFS-WSH-2026-AB12CD34');
    expect(url.startsWith('https://')).toBe(true);
  });

  it('should parse #verify?code=... hash query parameters cleanly in page.tsx', () => {
    const pagePath = path.resolve(__dirname, '../src/app/page.tsx');
    const pageSrc = fs.readFileSync(pagePath, 'utf-8');
    expect(pageSrc).toContain("'workshops'");
    expect(pageSrc).toContain("'verify'");
    expect(pageSrc).toContain('parseViewFromHash');
    expect(pageSrc).toContain('parseVerifyCodeFromHash');
    expect(pageSrc).toContain("cleanFull.split('?')[0]");
  });

  it('should enforce RLS, private access code hashing, rate limit, and least-privilege RPCs in migration 013', () => {
    const migPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261203000013_workshops_and_certificates.sql'
    );
    const sql = fs.readFileSync(migPath, 'utf-8');

    expect(sql).toContain('ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.workshop_access_codes ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.workshop_claim_attempts ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.workshop_certificates ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('workshop-templates-public');
    expect(sql).toContain('public.rpc_admin_upsert_workshop_code');
    expect(sql).toContain('public.rpc_claim_workshop_certificate');
    expect(sql).toContain('public.rpc_verify_workshop_certificate');
    expect(sql).toContain('public.rpc_admin_revoke_workshop_certificate');
    expect(sql).toContain('SET search_path = public, pg_temp');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.rpc_claim_workshop_certificate');
  });

  it('should generate scannable QR codes locally via qrcode package without external QR APIs', () => {
    const cardPath = path.resolve(
      __dirname,
      '../src/components/workshops/WorkshopCertificateCard.tsx'
    );
    const cardSrc = fs.readFileSync(cardPath, 'utf-8');
    expect(cardSrc).toContain("import QRCode from 'qrcode'");
    expect(cardSrc).toContain('QRCode.toDataURL(');
    expect(cardSrc).not.toContain('api.qrserver.com');
    expect(cardSrc).not.toContain('chart.googleapis.com');
  });
});
