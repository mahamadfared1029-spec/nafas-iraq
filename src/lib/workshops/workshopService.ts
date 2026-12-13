import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { getBasePath } from '@/lib/basePath';
import { sanitizeAndTrim } from '@/lib/security/inputSanitizer';
import { assertClientRateLimit, nafasCache } from '@/lib/perf/scalableClient';
import {
  getSafeImageExtension,
  validateImageFileSync,
  validateImageMagicBytes,
} from '@/lib/security/imageUploadValidator';
import { nafasAuth } from '@/lib/auth/authService';
import {
  WorkshopCertificate,
  WorkshopInstructor,
  WorkshopRecord,
  WorkshopTemplateLayout,
  WorkshopTemplateMode,
  WorkshopVerificationResult,
} from '@/types/workshops';

export const DEFAULT_WORKSHOP_INSTRUCTORS: WorkshopInstructor[] = [
  {
    name: 'أحمد صفاء الدين عزيز',
    role: 'مدرب ومحاضر معتمد',
    signatureKey: 'ahmed_aziz',
  },
  {
    name: 'ملك حيدر عزيز',
    role: 'مدربة ومحاضرة معتمدة',
    signatureKey: 'malak_aziz',
  },
];

export const DEFAULT_CANVA_TEMPLATE_LAYOUT: Required<WorkshopTemplateLayout> = {
  participantName: { xPercent: 50, yPercent: 46, fontSizePx: 34, color: '#222238' },
  workshopTitle: { xPercent: 50, yPercent: 59, fontSizePx: 22, color: '#62467D' },
  metaLine: { xPercent: 50, yPercent: 68, fontSizePx: 14, color: '#6B463B' },
  qrBox: { xPercent: 12, yPercent: 78, sizePx: 96 },
};

const FALLBACK_PRODUCTION_ORIGIN = 'https://mahamadfared1029-spec.github.io';

export function getVerificationUrl(verificationCode: string): string {
  const cleanCode = (verificationCode || '').trim();
  const basePath = getBasePath();
  const origin =
    typeof window !== 'undefined' && window.location?.origin && !window.location.origin.startsWith('null')
      ? window.location.origin
      : FALLBACK_PRODUCTION_ORIGIN;
  const resolvedBase = origin === FALLBACK_PRODUCTION_ORIGIN && !basePath ? '/nafas-iraq' : basePath;
  return `${origin}${resolvedBase}/#verify?code=${encodeURIComponent(cleanCode)}`;
}

function normalizeInstructors(raw: unknown): WorkshopInstructor[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_WORKSHOP_INSTRUCTORS;
  }
  const list = raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      name: sanitizeAndTrim(String(item.name || ''), 80),
      role: sanitizeAndTrim(String(item.role || 'مدرب معتمد'), 80) || 'مدرب معتمد',
      signatureKey: sanitizeAndTrim(String(item.signatureKey || 'custom'), 40) || 'custom',
    }))
    .filter((i) => i.name.length > 0);
  return list.length > 0 ? list : DEFAULT_WORKSHOP_INSTRUCTORS;
}

function mapWorkshopRow(row: any): WorkshopRecord {
  return {
    id: String(row.id),
    titleAr: String(row.title_ar || ''),
    descriptionAr: String(row.description_ar || ''),
    deliveryMode: String(row.delivery_mode || 'أونلاين — تليجرام'),
    workshopDate: String(row.workshop_date || ''),
    durationLabel: String(row.duration_label || '2 ساعة تدريبية'),
    instructors: normalizeInstructors(row.instructors),
    telegramLink: row.telegram_link ? String(row.telegram_link) : undefined,
    isActive: Boolean(row.is_active),
    templateMode: (row.template_mode === 'canva' ? 'canva' : 'academic') as WorkshopTemplateMode,
    templateImageUrl: row.template_image_url ? String(row.template_image_url) : undefined,
    templateLayout:
      row.template_layout && typeof row.template_layout === 'object'
        ? (row.template_layout as WorkshopTemplateLayout)
        : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCertificateRow(row: any): WorkshopCertificate {
  return {
    id: String(row.id),
    verificationCode: String(row.verification_code),
    workshopId: String(row.workshop_id),
    userId: row.user_id ? String(row.user_id) : undefined,
    participantName: String(row.participant_name),
    workshopTitle: String(row.workshop_title),
    deliveryMode: String(row.delivery_mode || 'أونلاين — تليجرام'),
    durationLabel: String(row.duration_label || '2 ساعة تدريبية'),
    instructors: normalizeInstructors(row.instructors),
    issueDate: String(row.issue_date),
    digitalSealHash: String(row.digital_seal_hash),
    templateMode: (row.template_mode === 'canva' ? 'canva' : 'academic') as WorkshopTemplateMode,
    templateImageUrl: row.template_image_url ? String(row.template_image_url) : undefined,
    templateLayout:
      row.template_layout && typeof row.template_layout === 'object'
        ? (row.template_layout as WorkshopTemplateLayout)
        : undefined,
    isRevoked: Boolean(row.is_revoked),
    revokedReason: row.revoked_reason ? String(row.revoked_reason) : undefined,
    revokedAt: row.revoked_at ? String(row.revoked_at) : undefined,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

class NafasWorkshopService {
  private static instance: NafasWorkshopService;
  private constructor() {}

  public static getInstance(): NafasWorkshopService {
    if (!NafasWorkshopService.instance) {
      NafasWorkshopService.instance = new NafasWorkshopService();
    }
    return NafasWorkshopService.instance;
  }

  public isConfigured(): boolean {
    return isSupabaseConfigured();
  }

  public async listPublicWorkshops(): Promise<WorkshopRecord[]> {
    if (!isSupabaseConfigured()) return [];
    return nafasCache.staleWhileRevalidate(
      'workshops:public',
      async () => {
        try {
          const supabase = getSupabaseClient();
          const baseQuery = supabase
            .from('workshops')
            .select(
              'id, title_ar, description_ar, delivery_mode, workshop_date, duration_label, instructors, telegram_link, is_active, template_mode, template_image_url, template_layout, created_at, updated_at'
            )
            .eq('is_active', true)
            .order('workshop_date', { ascending: false });
          const { data, error } = await (typeof (baseQuery as any)?.limit === 'function'
            ? (baseQuery as any).limit(100)
            : baseQuery);
          if (error || !data) return [];
          return data.map(mapWorkshopRow);
        } catch {
          return [];
        }
      },
      { ttlMs: 30_000, staleMs: 120_000 }
    );
  }

  public async listAllWorkshopsForStaff(): Promise<WorkshopRecord[]> {
    if (!isSupabaseConfigured() || !nafasAuth.isAuthenticated()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('workshops')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(mapWorkshopRow);
  }

  public async createOrUpdateWorkshop(input: {
    id?: string;
    titleAr: string;
    descriptionAr?: string;
    deliveryMode?: string;
    workshopDate: string;
    durationLabel: string;
    instructors: WorkshopInstructor[];
    telegramLink?: string;
    isActive: boolean;
    templateMode: WorkshopTemplateMode;
    templateImageUrl?: string;
    templateLayout?: WorkshopTemplateLayout;
  }): Promise<WorkshopRecord> {
    if (!isSupabaseConfigured()) {
      throw new Error('قاعدة البيانات غير متصلة.');
    }
    const caller = nafasAuth.getCurrentUser();
    if (!caller || !['moderator', 'admin', 'super_admin'].includes(caller.role)) {
      throw new Error('403 Forbidden: إدارة الورشات محصورة بالطاقم الإداري.');
    }
    const hasAal2 = await nafasAuth.verifyAal2Assurance();
    if (!hasAal2) {
      throw new Error('403 Forbidden: يتطلب هذا الإجراء التحقق الثنائي النشط (AAL2).');
    }

    const id =
      input.id?.trim() ||
      `WSH-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`;

    const cleanTitle = sanitizeAndTrim(input.titleAr, 200);
    if (!cleanTitle) throw new Error('عنوان الورشة مطلوب.');

    const payload = {
      id,
      title_ar: cleanTitle,
      description_ar: sanitizeAndTrim(input.descriptionAr || '', 1500, true),
      delivery_mode: sanitizeAndTrim(input.deliveryMode || 'أونلاين — تليجرام', 64) || 'أونلاين — تليجرام',
      workshop_date: input.workshopDate,
      duration_label: sanitizeAndTrim(input.durationLabel || '2 ساعة تدريبية', 64) || '2 ساعة تدريبية',
      instructors: normalizeInstructors(input.instructors),
      telegram_link: input.telegramLink ? sanitizeAndTrim(input.telegramLink, 300) : null,
      is_active: Boolean(input.isActive),
      template_mode: input.templateMode === 'canva' ? 'canva' : 'academic',
      template_image_url: input.templateImageUrl ? sanitizeAndTrim(input.templateImageUrl, 500) : null,
      template_layout: input.templateLayout || {},
      created_by: caller.id,
      updated_at: new Date().toISOString(),
    };

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('workshops')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`فشل حفظ الورشة: ${error?.message || 'Unknown error'}`);
    }
    nafasCache.invalidate('workshops:');
    return mapWorkshopRow(data);
  }

  public async setWorkshopAccessCode(
    workshopId: string,
    plainCode: string,
    validHours = 24
  ): Promise<{ expiresAt: string }> {
    if (!isSupabaseConfigured()) throw new Error('قاعدة البيانات غير متصلة.');
    const hasAal2 = await nafasAuth.verifyAal2Assurance();
    if (!hasAal2) {
      throw new Error('403 Forbidden: يتطلب تعيين كود الحضور التحقق الثنائي النشط (AAL2).');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('rpc_admin_upsert_workshop_code', {
      p_workshop_id: workshopId,
      p_plain_code: plainCode,
      p_valid_hours: validHours,
    });
    if (error) {
      throw new Error(error.message || 'فشل حفظ كود الحضور.');
    }
    return { expiresAt: String((data as any)?.expires_at || '') };
  }

  public async uploadCanvaTemplate(file: File, workshopId: string): Promise<string> {
    if (!isSupabaseConfigured()) throw new Error('قاعدة البيانات غير متصلة.');
    const hasAal2 = await nafasAuth.verifyAal2Assurance();
    if (!hasAal2) {
      throw new Error('403 Forbidden: رفع قوالب الشهادات يتطلب التحقق الثنائي النشط (AAL2).');
    }

    const syncCheck = validateImageFileSync(file);
    if (!syncCheck.valid) {
      throw new Error(syncCheck.error || 'ملف القالب غير صالح.');
    }
    const magicCheck = await validateImageMagicBytes(file);
    if (!magicCheck.valid) {
      throw new Error(magicCheck.error || 'توقيع ملف الصورة غير صالح.');
    }

    const ext = getSafeImageExtension(magicCheck.detectedMime || file.type);
    const safeWorkshopId = workshopId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'template';
    const path = `templates/${safeWorkshopId}-${Date.now()}.${ext}`;

    const supabase = getSupabaseClient();
    const { error: uploadErr } = await supabase.storage
      .from('workshop-templates-public')
      .upload(path, file, {
        contentType: magicCheck.detectedMime || file.type,
        upsert: true,
      });

    if (uploadErr) {
      throw new Error(`فشل رفع قالب الشهادة: ${uploadErr.message}`);
    }

    const { data: pub } = supabase.storage
      .from('workshop-templates-public')
      .getPublicUrl(path);

    return pub.publicUrl;
  }

  public async claimCertificate(
    workshopId: string,
    accessCode: string,
    participantName: string
  ): Promise<{ alreadyIssued: boolean; certificate: WorkshopCertificate; message?: string }> {
    if (!isSupabaseConfigured()) throw new Error('قاعدة البيانات غير متصلة.');
    if (!nafasAuth.isAuthenticated()) {
      throw new Error('يرجى تسجيل الدخول بحسابك أولاً لإصدار الشهادة.');
    }

    assertClientRateLimit(
      'workshop:claim',
      5,
      60_000,
      'تم إرسال عدة محاولات لاستلام الشهادة. يرجى الانتظار قليلاً ثم المحاولة مجدداً.'
    );

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('rpc_claim_workshop_certificate', {
      p_workshop_id: workshopId,
      p_access_code: accessCode,
      p_participant_name: sanitizeAndTrim(participantName, 80),
    });

    if (error) {
      throw new Error(error.message || 'تعذّر إصدار الشهادة حالياً.');
    }

    const res = data as any;
    if (!res?.success || !res?.certificate) {
      throw new Error(res?.message || 'كود الحضور غير صحيح أو منتهي الصلاحية.');
    }

    nafasCache.invalidate('workshops:my-certs');
    return {
      alreadyIssued: Boolean(res.already_issued),
      certificate: mapCertificateRow(res.certificate),
      message: typeof res.message === 'string' && res.message.trim() ? res.message.trim() : undefined,
    };
  }

  public async getMyWorkshopCertificates(): Promise<WorkshopCertificate[]> {
    if (!isSupabaseConfigured() || !nafasAuth.isAuthenticated()) return [];
    const user = nafasAuth.getCurrentUser();
    if (!user) return [];
    return nafasCache.staleWhileRevalidate(
      `workshops:my-certs:${user.id}`,
      async () => {
        try {
          const supabase = getSupabaseClient();
          const baseQuery = supabase
            .from('workshop_certificates')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });
          const { data, error } = await (typeof (baseQuery as any)?.limit === 'function'
            ? (baseQuery as any).limit(100)
            : baseQuery);
          if (error || !data) return [];
          return data.map(mapCertificateRow);
        } catch {
          return [];
        }
      },
      { ttlMs: 20_000, staleMs: 90_000 }
    );
  }

  public async listWorkshopCertificatesForStaff(workshopId?: string): Promise<WorkshopCertificate[]> {
    if (!isSupabaseConfigured() || !nafasAuth.isAuthenticated()) return [];
    const supabase = getSupabaseClient();
    let query = supabase
      .from('workshop_certificates')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (workshopId) {
      query = query.eq('workshop_id', workshopId);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map(mapCertificateRow);
  }

  public async revokeCertificate(certificateId: string, reason: string): Promise<void> {
    if (!isSupabaseConfigured()) throw new Error('قاعدة البيانات غير متصلة.');
    const hasAal2 = await nafasAuth.verifyAal2Assurance();
    if (!hasAal2) {
      throw new Error('403 Forbidden: إلغاء الشهادات يتطلب التحقق الثنائي النشط (AAL2).');
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_admin_revoke_workshop_certificate', {
      p_certificate_id: certificateId,
      p_reason: sanitizeAndTrim(reason, 300),
    });
    if (error) {
      throw new Error(error.message || 'تعذّر إلغاء الشهادة.');
    }
    nafasCache.invalidate('workshops:');
  }

  public async verifyCertificateByCode(verificationCode: string): Promise<WorkshopVerificationResult> {
    if (!isSupabaseConfigured()) {
      return { found: false, valid: false };
    }
    const clean = (verificationCode || '').trim();
    if (!clean) return { found: false, valid: false };

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('rpc_verify_workshop_certificate', {
      p_verification_code: clean,
    });
    if (error || !data) {
      return { found: false, valid: false };
    }

    const r = data as any;
    if (!r.found) {
      return { found: false, valid: false };
    }

    return {
      found: true,
      valid: Boolean(r.valid),
      revoked: Boolean(r.revoked),
      revokedReason: r.revoked_reason ? String(r.revoked_reason) : undefined,
      revokedAt: r.revoked_at ? String(r.revoked_at) : undefined,
      participantName: r.participant_name ? String(r.participant_name) : undefined,
      workshopTitle: r.workshop_title ? String(r.workshop_title) : undefined,
      deliveryMode: r.delivery_mode ? String(r.delivery_mode) : undefined,
      durationLabel: r.duration_label ? String(r.duration_label) : undefined,
      instructors: normalizeInstructors(r.instructors),
      issueDate: r.issue_date ? String(r.issue_date) : undefined,
      verificationCode: r.verification_code ? String(r.verification_code) : undefined,
      digitalSealHash: r.digital_seal_hash ? String(r.digital_seal_hash) : undefined,
      templateMode: (r.template_mode === 'canva' ? 'canva' : 'academic') as WorkshopTemplateMode,
      templateImageUrl: r.template_image_url ? String(r.template_image_url) : undefined,
      templateLayout:
        r.template_layout && typeof r.template_layout === 'object'
          ? (r.template_layout as WorkshopTemplateLayout)
          : undefined,
    };
  }
}

export const nafasWorkshops = NafasWorkshopService.getInstance();
