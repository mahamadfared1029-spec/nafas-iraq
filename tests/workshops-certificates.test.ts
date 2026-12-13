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

  it('should enforce single certificate per user/email and lock direct mutations in migration 030', () => {
    const migPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261214000030_certificate_single_issue_and_secret_lock.sql'
    );
    const sql = fs.readFileSync(migPath, 'utf-8');

    expect(sql).toContain('idx_uq_workshop_cert_user');
    expect(sql).toContain('idx_uq_workshop_cert_email');
    expect(sql).toContain('WHERE user_id IS NOT NULL');
    expect(sql).toContain("WHERE recipient_email IS NOT NULL AND TRIM(recipient_email) <> ''");
    expect(sql).toContain('rpc_claim_workshop_certificate');
    expect(sql).toContain('لقد قمت بإصدار شهادتك لهذه الورشة مسبقاً — يُسمح بشهادة واحدة فقط لكل مشارك');
  });

  it('should mask workshop secret code input without exposing code hints in WorkshopsHub.tsx', () => {
    const hubPath = path.resolve(__dirname, '../src/components/workshops/WorkshopsHub.tsx');
    const hubSrc = fs.readFileSync(hubPath, 'utf-8');

    expect(hubSrc).toContain("type={showAccessCode ? 'text' : 'password'}");
    expect(hubSrc).toContain('autoComplete="off"');
    expect(hubSrc).toContain('spellCheck={false}');
    expect(hubSrc).not.toContain('placeholder="NAFAS-2026"');
    expect(hubSrc).toContain('الاسم الكامل باللغة الإنجليزية');
  });

  it('should render calm luxury ivory/forest-green/antique-gold certificate keeping Ahmed & Malak signatures', () => {
    const cardPath = path.resolve(
      __dirname,
      '../src/components/workshops/WorkshopCertificateCard.tsx'
    );
    const cardSrc = fs.readFileSync(cardPath, 'utf-8');

    expect(cardSrc).toContain('#FAF8F2');
    expect(cardSrc).toContain('#113830');
    expect(cardSrc).toContain('#B6934C');
    expect(cardSrc).toContain('CERTIFICATE OF COMPLETION');
    expect(cardSrc).toContain('ahmed_aziz');
    expect(cardSrc).toContain('malak_aziz');
  });

  it('should use explicit safe column projection in listPublicWorkshops without select(*)', () => {
    const svcPath = path.resolve(__dirname, '../src/lib/workshops/workshopService.ts');
    const svcSrc = fs.readFileSync(svcPath, 'utf-8');
    const fnStart = svcSrc.indexOf('public async listPublicWorkshops');
    const fnEnd = svcSrc.indexOf('public async listAllWorkshopsForStaff');
    const fnBody = svcSrc.slice(fnStart, fnEnd);

    expect(fnBody).not.toContain(".select('*')");
    expect(fnBody).toContain('title_ar, description_ar');
  });
});
