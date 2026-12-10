import { getSupabaseClient, isSupabaseConfigured } from './supabase/client';
import { isSafeName, sanitizeAndTrim } from './security/inputSanitizer';
import { assertClientRateLimit, nafasCache } from './perf/scalableClient';

export type CommunityTreeType = 'palm' | 'sidr' | 'oak' | 'orange';
const VALID_TREE_TYPES: readonly CommunityTreeType[] = ['palm', 'sidr', 'oak', 'orange'];

export interface CommunityTree {
  id: string;
  userId: string;
  authorName: string;
  governorateId: string;
  lat?: number | null;
  lng?: number | null;
  treeType: CommunityTreeType;
  message: string;
  isAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertCommunityTreeInput {
  userId?: string | null;
  isAdmin?: boolean;
  authorName: string;
  governorateId: string;
  lat?: number | null;
  lng?: number | null;
  treeType: CommunityTreeType;
  message: string;
}

export const COMMUNITY_TREE_TYPES: {
  id: CommunityTreeType;
  labelAr: string;
  subtitleAr: string;
  emoji: string;
}[] = [
  {
    id: 'palm',
    labelAr: 'نخلة عراقية',
    subtitleAr: 'رمز الصمود والعطاء في أرض السواد',
    emoji: '🌴',
  },
  {
    id: 'sidr',
    labelAr: 'سدر عراقي',
    subtitleAr: 'شجرة الظل والندى المقاومة للحر',
    emoji: '🌳',
  },
  {
    id: 'oak',
    labelAr: 'بلوط كوردستان',
    subtitleAr: 'حارس الجبال والينابيع الشمالية',
    emoji: '🌲',
  },
  {
    id: 'orange',
    labelAr: 'نارنج بغدادي',
    subtitleAr: 'عبق البساتين والقداح في دجلة والفرات',
    emoji: '🍊',
  },
];

const LOCAL_TREES_KEY = 'nafas_community_trees_v1';
const LOCAL_DEVICE_UID_KEY = 'nafas_community_tree_device_uid_v1';

function getOrCreateDeviceUserId(): string {
  if (typeof window === 'undefined') return 'local-user';
  try {
    const existing = window.localStorage.getItem(LOCAL_DEVICE_UID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `device-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(LOCAL_DEVICE_UID_KEY, generated);
    return generated;
  } catch {
    return 'local-user';
  }
}

function readLocalTrees(): CommunityTree[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TREES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is CommunityTree => Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.authorName === 'string'))
      .map((t) => ({
        ...t,
        authorName: sanitizeAndTrim(t.authorName, 40) || 'متطوع',
        message: sanitizeAndTrim(typeof t.message === 'string' ? t.message : '', 120),
        treeType: VALID_TREE_TYPES.includes(t.treeType) ? t.treeType : 'palm',
      }));
  } catch {
    return [];
  }
}

function writeLocalTrees(trees: CommunityTree[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_TREES_KEY, JSON.stringify(trees));
  } catch {
    // ignore storage quota errors
  }
}

function mapSupabaseRow(row: any): CommunityTree {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    authorName: String(row.author_name || '').slice(0, 40),
    governorateId: String(row.governorate_id || 'baghdad'),
    lat: typeof row.lat === 'number' && Number.isFinite(row.lat) ? row.lat : null,
    lng: typeof row.lng === 'number' && Number.isFinite(row.lng) ? row.lng : null,
    treeType: (['palm', 'sidr', 'oak', 'orange'].includes(row.tree_type)
      ? row.tree_type
      : 'palm') as CommunityTreeType,
    message: String(row.message || '').slice(0, 120),
    isAdmin: Boolean(row.is_admin),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

export const communityTreesService = {
  getCurrentActorId(authUserId?: string | null): string {
    return authUserId || getOrCreateDeviceUserId();
  },

  async listTrees(): Promise<CommunityTree[]> {
    const local = readLocalTrees();

    if (!isSupabaseConfigured()) {
      return local;
    }

    const remoteTrees = await nafasCache.staleWhileRevalidate(
      'trees:public',
      async () => {
        try {
          const supabase = getSupabaseClient();
          const { data, error } = await supabase
            .from('community_trees')
            .select('id, user_id, author_name, governorate_id, lat, lng, tree_type, message, is_admin, created_at, updated_at')
            .order('created_at', { ascending: true })
            .limit(1000);

          if (error || !data) {
            return null;
          }
          return data.map(mapSupabaseRow);
        } catch {
          return null;
        }
      },
      { ttlMs: 30_000, staleMs: 120_000 }
    );

    if (!remoteTrees) {
      return local;
    }

    // Merge any unsynced local trees so the user never loses their local tree
    const remoteByUser = new Set(remoteTrees.map((t) => t.userId));
    return [...remoteTrees, ...local.filter((t) => !remoteByUser.has(t.userId))];
  },

  async upsertTree(input: UpsertCommunityTreeInput): Promise<{ tree: CommunityTree; source: 'supabase' | 'local' }> {
    const cleanName = sanitizeAndTrim(input.authorName || '', 40);
    const cleanMessage = sanitizeAndTrim(input.message || '', 120);
    const safeTreeType: CommunityTreeType = VALID_TREE_TYPES.includes(input.treeType) ? input.treeType : 'palm';
    if (!cleanName) throw new Error('يرجى كتابة الاسم.');
    if (!isSafeName(cleanName, 1, 40)) throw new Error('يرجى إدخال اسم صالح دون رموز غير مسموحة.');
    if (!cleanMessage) throw new Error('يرجى كتابة رسالة قصيرة على الشجرة.');

    const actorId = this.getCurrentActorId(input.userId);
    const now = new Date().toISOString();

    if (isSupabaseConfigured() && input.userId) {
      assertClientRateLimit('trees:mutate', 10, 60_000);
      const supabase = getSupabaseClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || sessionData?.session?.user?.id !== input.userId) {
        throw new Error('يرجى تسجيل الدخول بحسابك أولاً لحفظ الشجرة ومشاركتها مع الجميع.');
      }

      const { data, error } = await supabase
        .from('community_trees')
        .upsert(
          {
            user_id: input.userId,
            author_name: cleanName,
            governorate_id: input.governorateId,
            lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : null,
            lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : null,
            tree_type: safeTreeType,
            message: cleanMessage,
            is_admin: Boolean(input.isAdmin),
            updated_at: now,
          },
          { onConflict: 'user_id' }
        )
        .select('id, user_id, author_name, governorate_id, lat, lng, tree_type, message, is_admin, created_at, updated_at')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'تعذر حفظ الشجرة في قاعدة البيانات. يرجى المحاولة مجدداً.');
      }

      nafasCache.invalidate('trees:');
      const tree = mapSupabaseRow(data);
      return { tree, source: 'supabase' };
    }

    // Local fallback (enforces 1 tree per user/device)
    const existing = readLocalTrees();
    const idx = existing.findIndex((t) => t.userId === actorId);
    const tree: CommunityTree =
      idx >= 0
        ? {
            ...existing[idx],
            authorName: cleanName,
            governorateId: input.governorateId,
            lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : existing[idx].lat ?? null,
            lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : existing[idx].lng ?? null,
            treeType: safeTreeType,
            message: cleanMessage,
            isAdmin: Boolean(input.isAdmin || existing[idx].isAdmin),
            updatedAt: now,
          }
        : {
            id:
              typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `tree-${Date.now()}`,
            userId: actorId,
            authorName: cleanName,
            governorateId: input.governorateId,
            lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : null,
            lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : null,
            treeType: safeTreeType,
            message: cleanMessage,
            isAdmin: Boolean(input.isAdmin),
            createdAt: now,
            updatedAt: now,
          };

    const next = idx >= 0 ? existing.map((t, i) => (i === idx ? tree : t)) : [...existing, tree];
    writeLocalTrees(next);
    return { tree, source: 'local' };
  },

  async deleteTreeAsAdmin(treeId: string): Promise<void> {
    if (!treeId) throw new Error('معرّف الشجرة غير صالح.');

    if (isSupabaseConfigured()) {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('rpc_admin_delete_community_tree', {
        p_tree_id: treeId,
      });
      if (error) {
        const msg = error.message || '';
        if (msg.includes('AAL2') || msg.includes('Unauthorized')) {
          throw new Error('يتطلب حذف الشجرة صلاحية إشراف مفعّلة مع التحقق الثنائي (AAL2).');
        }
        throw new Error(msg || 'تعذر حذف الشجرة من قاعدة البيانات.');
      }
      nafasCache.invalidate('trees:');
    }

    const remaining = readLocalTrees().filter((t) => t.id !== treeId);
    writeLocalTrees(remaining);
  },
};
