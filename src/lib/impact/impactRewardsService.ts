import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { nafasAuth } from '@/lib/auth/authService';
import { nafasCache } from '@/lib/perf/scalableClient';

export type ImpactRewardKey =
  | 'cert_50_off'
  | 'store_10_off'
  | 'free_qr_cert'
  | 'vip_pharmacy_30d'
  | 'real_tree_cv_letter';

export interface BotanicalRank {
  id: string;
  emoji: string;
  titleAr: string;
  minPoints: number;
  maxPoints: number | null;
  accentClass: string;
}

export const BOTANICAL_RANKS: BotanicalRank[] = [
  {
    id: 'seed',
    emoji: '🌱',
    titleAr: 'بذرة نَفَس',
    minPoints: 0,
    maxPoints: 99,
    accentClass: 'bg-lime-100 text-lime-900 border-lime-300',
  },
  {
    id: 'sapling',
    emoji: '🌿',
    titleAr: 'شتلة واعدة',
    minPoints: 100,
    maxPoints: 299,
    accentClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  {
    id: 'oak',
    emoji: '🌳',
    titleAr: 'سنديان العراق',
    minPoints: 300,
    maxPoints: 699,
    accentClass: 'bg-teal-100 text-teal-900 border-teal-300',
  },
  {
    id: 'guardian',
    emoji: '🌲',
    titleAr: 'حارس الغابة',
    minPoints: 700,
    maxPoints: 1499,
    accentClass: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  },
  {
    id: 'ambassador',
    emoji: '👑',
    titleAr: 'سفير نَفَس البيئي',
    minPoints: 1500,
    maxPoints: null,
    accentClass: 'bg-amber-100 text-amber-950 border-amber-400',
  },
];

export const HOW_TO_EARN_POINTS = [
  { labelAr: 'بلاغ موثّق', points: '+30', detailAr: 'عند التحقق من بلاغك البيئي ونشره على الخريطة' },
  { labelAr: 'شتلة مغروسة وموثّقة', points: '+50', detailAr: 'عند غرس وتوثيق شجرتك في محافظتك' },
  { labelAr: 'حضور ورشة', points: '+40', detailAr: 'عند إتمام ورشة تدريبية وإصدار شهادتها' },
  { labelAr: 'حملة ميدانية', points: '+100', detailAr: 'عند تأكيد حضورك الميداني في حملة تطوعية' },
] as const;

export interface ImpactRewardCatalogItem {
  key: ImpactRewardKey;
  pointsCost: number;
  titleAr: string;
  descriptionAr: string;
  badgeAr: string;
  featured?: boolean;
}

export const IMPACT_REWARDS_CATALOG: ImpactRewardCatalogItem[] = [
  {
    key: 'cert_50_off',
    pointsCost: 200,
    titleAr: 'خصم 50% على الشهادة الموثّقة بـ QR',
    descriptionAr: 'رمز خصم رسمي فوري بنسبة 50% على رسوم توثيق الشهادة الأكاديمية.',
    badgeAr: 'شهادات',
  },
  {
    key: 'store_10_off',
    pointsCost: 300,
    titleAr: 'قسيمة خصم 10% في متجر نَفَس',
    descriptionAr: 'قسيمة خصم فورية على الشتلات والتربة والأسمدة في متجر نَفَس النباتي.',
    badgeAr: 'المتجر',
  },
  {
    key: 'free_qr_cert',
    pointsCost: 400,
    titleAr: 'شهادة ورشة موثّقة بـ QR مجانية',
    descriptionAr: 'قسيمة إصدار شهادة ورشة رسمية موثّقة برمز QR مجاناً بالكامل.',
    badgeAr: 'الأكثر طلباً',
    featured: true,
  },
  {
    key: 'vip_pharmacy_30d', // gitleaks:allow
    pointsCost: 500,
    titleAr: 'فحوصات VIP إضافية في الصيدلية النباتية (30 يوماً)',
    descriptionAr: 'ترفع حد الفحص اليومي لصور النباتات بالذكاء الاصطناعي إلى 15 فحصاً يومياً لمدة 30 يوماً.',
    badgeAr: 'VIP الصيدلية',
  },
  {
    key: 'real_tree_cv_letter',
    pointsCost: 800,
    titleAr: 'غرس وتوثيق شجرة حقيقية باسمك على الخريطة + كتاب شكر موثّق للـ CV',
    descriptionAr: 'غرس شجرة حقيقية ميدانياً وتوثيقها باسمك مع كتاب شكر رسمي معتمد للسيرة الذاتية.',
    badgeAr: 'أثر دائم',
  },
];

export interface ImpactRedemptionRecord {
  id: string;
  rewardKey: ImpactRewardKey;
  rewardTitleAr: string;
  pointsCost: number;
  voucherCode: string;
  status: 'issued' | 'fulfilled' | 'cancelled';
  expiresAt: string | null;
  createdAt: string;
}

export interface GovernorateLeaderboardEntry {
  governorateId: string;
  activeMembers: number;
  treesCount: number;
  verifiedReports: number;
  totalPoints: number;
}

export interface TopContributorEntry {
  displayName: string;
  governorateId: string;
  impactPoints: number;
  avatarUrl?: string | null;
}

export function getBotanicalRankProgress(rawPoints: number): {
  points: number;
  currentRank: BotanicalRank;
  nextRank: BotanicalRank | null;
  progressPercent: number;
  pointsToNext: number;
} {
  const points = Math.max(0, Math.floor(Number(rawPoints) || 0));
  let currentIdx = 0;
  for (let i = 0; i < BOTANICAL_RANKS.length; i++) {
    if (points >= BOTANICAL_RANKS[i].minPoints) {
      currentIdx = i;
    }
  }
  const currentRank = BOTANICAL_RANKS[currentIdx];
  const nextRank = BOTANICAL_RANKS[currentIdx + 1] || null;

  if (!nextRank) {
    return {
      points,
      currentRank,
      nextRank: null,
      progressPercent: 100,
      pointsToNext: 0,
    };
  }

  const span = Math.max(1, nextRank.minPoints - currentRank.minPoints);
  const gainedInTier = Math.max(0, points - currentRank.minPoints);
  const progressPercent = Math.min(100, Math.round((gainedInTier / span) * 100));
  const pointsToNext = Math.max(0, nextRank.minPoints - points);

  return {
    points,
    currentRank,
    nextRank,
    progressPercent,
    pointsToNext,
  };
}

class ImpactRewardsService {
  public async getMyLivePoints(fallbackPoints = 0): Promise<number> {
    const user = nafasAuth.getCurrentUser();
    if (!user || !isSupabaseConfigured()) {
      return Math.max(0, user?.points ?? fallbackPoints);
    }
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('impact_points')
        .eq('id', user.id)
        .single();
      if (error || !data) return Math.max(0, user.points ?? fallbackPoints);
      return Math.max(0, Number(data.impact_points) || 0);
    } catch {
      return Math.max(0, user.points ?? fallbackPoints);
    }
  }

  public async listMyRedemptions(): Promise<ImpactRedemptionRecord[]> {
    const user = nafasAuth.getCurrentUser();
    if (!user || !isSupabaseConfigured()) return [];
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('impact_reward_redemptions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error || !data) return [];
      return data.map((r: any) => ({
        id: String(r.id),
        rewardKey: r.reward_key as ImpactRewardKey,
        rewardTitleAr: String(r.reward_title_ar || ''),
        pointsCost: Number(r.points_cost) || 0,
        voucherCode: String(r.voucher_code || ''),
        status: r.status || 'issued',
        expiresAt: r.expires_at ? String(r.expires_at) : null,
        createdAt: String(r.created_at || new Date().toISOString()),
      }));
    } catch {
      return [];
    }
  }

  public async redeemReward(rewardKey: ImpactRewardKey): Promise<{
    newBalance: number;
    voucherCode: string;
    redemption: ImpactRedemptionRecord;
    message: string;
  }> {
    if (!nafasAuth.isAuthenticated() || !isSupabaseConfigured()) {
      throw new Error('يرجى تسجيل الدخول بحسابك لاستبدال نقاط الأثر.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('rpc_redeem_impact_reward', {
      p_reward_key: rewardKey,
    });
    if (error) {
      throw new Error(error.message || 'تعذّر استبدال النقاط حالياً.');
    }
    if (!data?.success) {
      throw new Error(data?.message || 'رصيد نقاط الأثر غير كافٍ لهذه المكافأة.');
    }
    nafasCache.invalidate('impact:leaderboard');
    const r = data.redemption || {};
    return {
      newBalance: Math.max(0, Number(data.new_balance) || 0),
      voucherCode: String(data.voucher_code || r.voucher_code || ''),
      redemption: {
        id: String(r.id || ''),
        rewardKey: (r.reward_key as ImpactRewardKey) || rewardKey,
        rewardTitleAr: String(r.reward_title_ar || ''),
        pointsCost: Number(r.points_cost) || 0,
        voucherCode: String(data.voucher_code || r.voucher_code || ''),
        status: r.status || 'issued',
        expiresAt: r.expires_at ? String(r.expires_at) : null,
        createdAt: String(r.created_at || new Date().toISOString()),
      },
      message: String(data.message || 'تم استبدال نقاط الأثر بنجاح!'),
    };
  }

  public async getLeaderboard(): Promise<{
    governorates: GovernorateLeaderboardEntry[];
    topContributors: TopContributorEntry[];
  }> {
    if (!isSupabaseConfigured()) {
      return { governorates: [], topContributors: [] };
    }
    return nafasCache.staleWhileRevalidate(
      'impact:leaderboard',
      async () => {
        try {
          const supabase = getSupabaseClient();
          const { data, error } = await supabase.rpc('rpc_get_impact_leaderboard');
          if (error || !data) {
            return { governorates: [], topContributors: [] };
          }
          return {
            governorates: Array.isArray(data.governorates) ? data.governorates : [],
            topContributors: Array.isArray(data.topContributors) ? data.topContributors : [],
          };
        } catch {
          return { governorates: [], topContributors: [] };
        }
      },
      { ttlMs: 30_000, staleMs: 120_000 }
    );
  }
}

export const nafasImpactRewards = new ImpactRewardsService();
