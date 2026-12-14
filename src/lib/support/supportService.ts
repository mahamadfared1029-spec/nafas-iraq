import {
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  isSupabaseConfigured,
} from '@/lib/supabase/client';
import { sanitizeAndTrim } from '@/lib/security/inputSanitizer';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved' | 'archived';

export interface SupportMessageRecord {
  id: string;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  category: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string | null;
  repliedAt: string | null;
  emailDelivered: boolean;
  telegramDelivered: boolean;
  createdAt: string;
  updatedAt: string;
}

function mapSupportRow(row: any): SupportMessageRecord {
  return {
    id: String(row.id),
    userId: row.user_id || null,
    senderName: String(row.sender_name || ''),
    senderEmail: String(row.sender_email || ''),
    category: String(row.category || 'استفسار عام'),
    message: String(row.message || ''),
    status: (row.status as SupportTicketStatus) || 'open',
    adminReply: row.admin_reply ? String(row.admin_reply) : null,
    repliedAt: row.replied_at ? String(row.replied_at) : null,
    emailDelivered: Boolean(row.email_delivered),
    telegramDelivered: Boolean(row.telegram_delivered),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

class SupportService {
  public async submitSupportMessage(input: {
    name: string;
    email: string;
    category: string;
    message: string;
  }): Promise<{ ticketId: string; message: string }> {
    const cleanName = sanitizeAndTrim(input.name, 80);
    const cleanEmail = sanitizeAndTrim(input.email, 254).toLowerCase();
    const cleanCategory = sanitizeAndTrim(input.category, 64) || 'استفسار عام';
    const cleanMessage = sanitizeAndTrim(input.message, 2000, true);

    const supabaseUrl = getSupabaseUrl();
    const supabaseAnonKey = getSupabaseAnonKey();

    if (!isSupabaseConfigured() || !supabaseUrl || !supabaseAnonKey) {
      throw new Error('خدمة الدعم الفني غير متصلة حالياً. يرجى المحاولة بعد قليل.');
    }

    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const bearer = sessionData?.session?.access_token || supabaseAnonKey;

    const res = await fetch(`${supabaseUrl}/functions/v1/send-support-message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        category: cleanCategory,
        message: cleanMessage,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      throw new Error(data?.message || 'تعذّر إرسال الرسالة حالياً. يرجى المحاولة مجدداً.');
    }

    return {
      ticketId: String(data.ticketId || ''),
      message: String(data.message || 'تم إرسال رسالتك إلى فريق دعم نَفَس بنجاح.'),
    };
  }

  public async listMessagesForStaff(): Promise<SupportMessageRecord[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('support_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      throw new Error(`فشل جلب رسائل الدعم: ${error.message}`);
    }
    return (data || []).map(mapSupportRow);
  }

  public async updateTicketForStaff(
    id: string,
    updates: { status?: SupportTicketStatus; adminReply?: string }
  ): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (updates.status) {
      payload.status = updates.status;
    }
    if (updates.adminReply !== undefined) {
      const cleanReply = sanitizeAndTrim(updates.adminReply, 2000, true);
      payload.admin_reply = cleanReply || null;
      payload.replied_at = cleanReply ? new Date().toISOString() : null;
    }

    const { error } = await supabase.from('support_messages').update(payload).eq('id', id);
    if (error) {
      throw new Error(`فشل تحديث التذكرة: ${error.message}`);
    }
  }
}

export const nafasSupport = new SupportService();
