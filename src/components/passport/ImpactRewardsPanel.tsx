'use client';

import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  HelpCircle,
  Loader2,
  MapPin,
  ShieldAlert,
  Sparkles,
  Sprout,
  Trophy,
} from 'lucide-react';
import { RollingNumber } from '@/components/motion/MotionPrimitives';
import { IRAQ_GOVERNORATES } from '@/lib/constants';
import { nafasAuth } from '@/lib/auth/authService';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';
import {
  BOTANICAL_RANKS,
  getBotanicalRankProgress,
  GovernorateLeaderboardEntry,
  HOW_TO_EARN_POINTS,
  IMPACT_REWARDS_CATALOG,
  ImpactRedemptionRecord,
  ImpactRewardKey,
  nafasImpactRewards,
  TopContributorEntry,
} from '@/lib/impact/impactRewardsService';

interface ImpactRewardsPanelProps {
  initialPoints?: number;
  mode?: 'full' | 'rank_summary_only' | 'rewards_only' | 'leaderboard_only';
  onPointsUpdated?: (newBalance: number) => void;
  onOpenRewardsTab?: () => void;
}

export const ImpactRewardsPanel: React.FC<ImpactRewardsPanelProps> = ({
  initialPoints = 0,
  mode = 'full',
  onPointsUpdated,
  onOpenRewardsTab,
}) => {
  const [points, setPoints] = useState<number>(Math.max(0, initialPoints));
  const [redemptions, setRedemptions] = useState<ImpactRedemptionRecord[]>([]);
  const [governorates, setGovernorates] = useState<GovernorateLeaderboardEntry[]>([]);
  const [topContributors, setTopContributors] = useState<TopContributorEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [redeemingKey, setRedeemingKey] = useState<ImpactRewardKey | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedVoucher, setCopiedVoucher] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [livePts, myReds, board] = await Promise.all([
        nafasImpactRewards.getMyLivePoints(initialPoints),
        mode !== 'rank_summary_only' && mode !== 'leaderboard_only'
          ? nafasImpactRewards.listMyRedemptions()
          : Promise.resolve([]),
        mode === 'full' || mode === 'leaderboard_only'
          ? nafasImpactRewards.getLeaderboard()
          : Promise.resolve({ governorates: [], topContributors: [] }),
      ]);
      setPoints(livePts);
      setRedemptions(myReds);
      setGovernorates(board.governorates);
      setTopContributors(board.topContributors);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPoints((prev) => (initialPoints > 0 && prev === 0 ? initialPoints : prev));
  }, [initialPoints]);

  useEffect(() => {
    loadAll();
  }, [mode]);

  const rankState = getBotanicalRankProgress(points);

  const handleRedeem = async (key: ImpactRewardKey) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    if (!nafasAuth.isAuthenticated()) {
      setErrorMsg('يرجى تسجيل الدخول بحسابك لاستبدال نقاط الأثر بالمكافآت.');
      return;
    }
    setRedeemingKey(key);
    try {
      const res = await nafasImpactRewards.redeemReward(key);
      setPoints(res.newBalance);
      setRedemptions((prev) => [res.redemption, ...prev]);
      setFeedbackMsg(`${res.message} (رمز القسيمة: ${res.voucherCode})`);
      onPointsUpdated?.(res.newBalance);
    } catch (err: any) {
      setErrorMsg(err?.message || 'تعذّر استبدال النقاط حالياً.');
    } finally {
      setRedeemingKey(null);
    }
  };

  const handleCopyVoucher = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedVoucher(code);
      setTimeout(() => setCopiedVoucher(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 font-arabic text-right" dir="rtl">
      {/* 1. Living Botanical Rank & Progress Card */}
      {mode !== 'leaderboard_only' && (
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-[#FAF8F2] via-white to-[#F0F7F4] border border-[#113830]/15 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-[#113830] text-[#FAF8F2] border-2 border-[#B6934C] flex items-center justify-center text-2xl shadow-sm shrink-0">
                {rankState.currentRank.emoji}
              </div>
              <div>
                <div className="text-[11px] font-bold text-[#6B463B]">رتبتك البيئية الحية</div>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <h4 className="text-lg font-black text-[#113830]">
                    {rankState.currentRank.titleAr}
                  </h4>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${rankState.currentRank.accentClass}`}
                  >
                    {rankState.currentRank.maxPoints
                      ? `${rankState.currentRank.minPoints}–${rankState.currentRank.maxPoints} نقطة`
                      : '+1500 نقطة'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#113830] text-[#FAF8F2] px-4 py-2.5 rounded-2xl border border-[#B6934C]/50 text-center min-w-[130px]">
              <div className="text-[10px] text-[#FAF8F2]/75 font-bold">رصيد نقاط الأثر</div>
              <div className="text-2xl font-black font-mono text-[#B6934C]">
                <RollingNumber value={rankState.points} />
              </div>
            </div>
          </div>

          {/* Animated Progress Bar to Next Rank */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[#113830]">
                {rankState.nextRank
                  ? `التقدم نحو رتبة ${rankState.nextRank.emoji} ${rankState.nextRank.titleAr}`
                  : 'وصلت إلى أعلى رتبة فخرية في نَفَس العراق!'}
              </span>
              <span className="text-[#6B463B] font-mono">
                {rankState.nextRank
                  ? `متبقي ${rankState.pointsToNext} نقطة (${rankState.progressPercent}%)`
                  : '100%'}
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-emerald-950/10 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#113830] via-emerald-700 to-[#B6934C] transition-all duration-700 ease-out"
                style={{ width: `${Math.max(4, rankState.progressPercent)}%` }}
              />
            </div>
          </div>

          {/* All 5 Ranks Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            {BOTANICAL_RANKS.map((r) => {
              const reached = rankState.points >= r.minPoints;
              const isCurrent = r.id === rankState.currentRank.id;
              return (
                <div
                  key={r.id}
                  className={`p-2 rounded-xl border text-center transition-all ${
                    isCurrent
                      ? 'bg-[#113830] text-[#FAF8F2] border-[#B6934C] shadow-xs'
                      : reached
                      ? 'bg-emerald-50/80 text-emerald-950 border-emerald-200'
                      : 'bg-white/70 text-stone-500 border-stone-200/80 opacity-80'
                  }`}
                >
                  <div className="text-base">{r.emoji}</div>
                  <div className="text-[11px] font-black mt-0.5">{r.titleAr}</div>
                  <div className="text-[9px] opacity-80 font-mono">
                    {r.maxPoints ? `${r.minPoints}–${r.maxPoints}` : '1500+'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* How to Earn Points Breakdown */}
          <div className="p-3.5 rounded-2xl bg-white/90 border border-[#E5DCCD] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#113830]">
                <HelpCircle className="w-4 h-4 text-[#B6934C]" />
                <span>كيف تكسب النقاط؟</span>
              </div>
              {mode === 'rank_summary_only' && onOpenRewardsTab && (
                <button
                  type="button"
                  onClick={onOpenRewardsTab}
                  className="px-3 py-1 rounded-xl bg-[#113830] hover:bg-[#113830]/90 text-[#FAF8F2] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Gift className="w-3.5 h-3.5 text-[#B6934C]" />
                  <span>استبدال النقاط بالمكافآت</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HOW_TO_EARN_POINTS.map((item) => (
                <div
                  key={item.labelAr}
                  className="p-2.5 rounded-xl bg-[#FAF8F2] border border-[#E5DCCD] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-black text-[#222238]">{item.labelAr}</span>
                    <span className="text-xs font-black font-mono text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                      {item.points}
                    </span>
                  </div>
                  <p className="text-[10px] text-stone-600 leading-snug">{item.detailAr}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Atomic Rewards Redemption Catalog */}
      {(mode === 'full' || mode === 'rewards_only') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#B6934C]" />
              <h4 className="text-sm sm:text-base font-black text-[#113830]">
                استبدال نقاط الأثر بالمكافآت
              </h4>
            </div>
            <span className="text-[11px] font-bold text-stone-500">خصم فوري وموثّق من الخادم</span>
          </div>

          {feedbackMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs font-bold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {IMPACT_REWARDS_CATALOG.map((item) => {
              const canAfford = rankState.points >= item.pointsCost;
              const isBusy = redeemingKey === item.key;
              return (
                <div
                  key={item.key}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    item.featured
                      ? 'bg-gradient-to-br from-[#113830] to-[#17493E] text-[#FAF8F2] border-[#B6934C] shadow-md'
                      : 'bg-white text-[#222238] border-[#E5DCCD] shadow-xs'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          item.featured
                            ? 'bg-[#B6934C] text-[#113830]'
                            : 'bg-[#F7F1E7] text-[#6B463B]'
                        }`}
                      >
                        {item.badgeAr}
                      </span>
                      <span
                        className={`text-sm font-black font-mono ${
                          item.featured ? 'text-[#B6934C]' : 'text-emerald-800'
                        }`}
                      >
                        {item.pointsCost} نقطة
                      </span>
                    </div>
                    <h5 className="text-xs sm:text-sm font-black leading-snug">{item.titleAr}</h5>
                    <p
                      className={`text-[11px] leading-relaxed ${
                        item.featured ? 'text-[#FAF8F2]/80' : 'text-stone-600'
                      }`}
                    >
                      {item.descriptionAr}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford || isBusy}
                    onClick={() => handleRedeem(item.key)}
                    className={`w-full min-h-[40px] py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 ${
                      item.featured
                        ? 'bg-[#B6934C] hover:bg-[#c5a157] text-[#113830]'
                        : canAfford
                        ? 'bg-[#113830] hover:bg-[#113830]/90 text-[#FAF8F2]'
                        : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جارٍ الإصدار...</span>
                      </>
                    ) : canAfford ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>استبدل الآن ({item.pointsCost} نقطة)</span>
                      </>
                    ) : (
                      <span>تحتاج {item.pointsCost - rankState.points} نقطة إضافية</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* My Redeemed Vouchers */}
          {redemptions.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#FAF8F2] border border-[#E5DCCD] space-y-2.5">
              <h5 className="text-xs font-black text-[#113830] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#B6934C]" />
                <span>قسائمي ومكافآتي الصادرة ({redemptions.length})</span>
              </h5>
              <div className="space-y-2">
                {redemptions.map((r) => (
                  <div
                    key={r.id || r.voucherCode}
                    className="p-3 rounded-xl bg-white border border-[#E5DCCD] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#222238]">{r.rewardTitleAr}</div>
                      <div className="text-[10px] text-stone-500">
                        تاريخ الإصدار: {new Date(r.createdAt).toLocaleDateString('ar-IQ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="px-2.5 py-1 rounded-lg bg-[#113830]/10 text-[#113830] font-mono font-black text-xs">
                        {r.voucherCode}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyVoucher(r.voucherCode)}
                        className="px-2.5 py-1 rounded-lg bg-[#113830] text-[#FAF8F2] text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedVoucher === r.voucherCode ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Governorate Honor Leaderboard */}
      {(mode === 'full' || mode === 'leaderboard_only') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#B6934C]" />
              <div>
                <h4 className="text-sm sm:text-base font-black text-[#113830]">
                  لوحة شرف المحافظات وأبطال الأثر
                </h4>
                <p className="text-[11px] text-stone-500">
                  ترتيب حي مبني على النقاط والأشجار والبلاغات الموثّقة مع حماية كاملة لخصوصية الأعضاء.
                </p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جارٍ تحديث لوحة الشرف...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Governorates Ranking */}
              <div className="lg:col-span-7 p-4 rounded-2xl bg-white border border-[#E5DCCD] space-y-2.5">
                <h5 className="text-xs font-black text-[#113830] flex items-center gap-1.5 pb-1 border-b border-stone-100">
                  <MapPin className="w-4 h-4 text-emerald-700" />
                  <span>ترتيب المحافظات العراقية</span>
                </h5>
                {governorates.length === 0 ? (
                  <p className="text-xs text-stone-500 py-6 text-center">
                    تبدأ لوحة شرف المحافظات بالتحديث تلقائياً فور تسجيل الأشجار والبلاغات الموثّقة.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {governorates.slice(0, 10).map((g, idx) => {
                      const govName =
                        IRAQ_GOVERNORATES.find((item) => item.id === g.governorateId)?.nameAr ||
                        g.governorateId;
                      return (
                        <div
                          key={g.governorateId}
                          className="p-2.5 rounded-xl bg-[#FAF8F2] border border-[#E5DCCD] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black ${
                                idx === 0
                                  ? 'bg-[#B6934C] text-[#113830]'
                                  : idx === 1
                                  ? 'bg-stone-300 text-stone-900'
                                  : idx === 2
                                  ? 'bg-amber-700/20 text-amber-900'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div>
                              <div className="font-black text-[#222238]">{govName}</div>
                              <div className="text-[10px] text-stone-500">
                                {g.treesCount} شجرة • {g.verifiedReports} بلاغ موثّق
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-black text-emerald-900 bg-emerald-100 px-2.5 py-1 rounded-lg">
                            {g.totalPoints} نقطة
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top Contributors */}
              <div className="lg:col-span-5 p-4 rounded-2xl bg-white border border-[#E5DCCD] space-y-2.5">
                <h5 className="text-xs font-black text-[#113830] flex items-center gap-1.5 pb-1 border-b border-stone-100">
                  <Crown className="w-4 h-4 text-[#B6934C]" />
                  <span>أبرز المساهمين الموثّقين</span>
                </h5>
                {topContributors.length === 0 ? (
                  <div className="py-6 text-center space-y-1">
                    <Sprout className="w-6 h-6 text-emerald-700 mx-auto" />
                    <p className="text-xs text-stone-500">
                      كن أول المتصدرين عبر غرس شجرتك أو توثيق بلاغ بيئي!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {topContributors.slice(0, 8).map((c, idx) => {
                      const cRank = getBotanicalRankProgress(c.impactPoints).currentRank;
                      const govName =
                        IRAQ_GOVERNORATES.find((item) => item.id === c.governorateId)?.nameAr || '';
                      return (
                        <div
                          key={`${c.displayName}-${idx}`}
                          className="p-2.5 rounded-xl bg-[#FAF8F2] border border-[#E5DCCD] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {c.avatarUrl && isSafeImageSrc(c.avatarUrl) ? (
                              <img
                                src={c.avatarUrl}
                                alt={c.displayName}
                                className="w-7 h-7 rounded-full object-cover border border-[#B6934C]"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#113830] text-[#FAF8F2] text-[11px] font-black flex items-center justify-center shrink-0">
                                {c.displayName.trim().charAt(0) || 'ن'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-[#222238] truncate">
                                {cRank.emoji} {c.displayName}
                              </div>
                              {govName && <div className="text-[10px] text-stone-500">{govName}</div>}
                            </div>
                          </div>
                          <span className="font-mono font-black text-[#113830] shrink-0">
                            {c.impactPoints} نقطة
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
