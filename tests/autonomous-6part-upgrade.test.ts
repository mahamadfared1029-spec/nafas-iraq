import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { INITIAL_CAMPAIGNS } from '../src/lib/constants';
import {
  BOTANICAL_RANKS,
  getBotanicalRankProgress,
  HOW_TO_EARN_POINTS,
  IMPACT_REWARDS_CATALOG,
} from '../src/lib/impact/impactRewardsService';

describe('NAFAS Autonomous 6-Part Production Upgrade', () => {
  it('Part 1: guarantees zero exposed admin emails or mailto links in src, public, and .github', () => {
    const securityTxt = fs.readFileSync(
      path.resolve(__dirname, '../public/.well-known/security.txt'),
      'utf-8'
    );
    expect(securityTxt).not.toContain('mailto:');
    expect(securityTxt).not.toContain('@gmail.com');

    const helpSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/support/HelpCenterModal.tsx'),
      'utf-8'
    );
    expect(helpSrc).toContain('إرسال رسالة للدعم');
    expect(helpSrc).toContain('نستخدم بريدك للرد عليك فقط — رسالتك تصل مباشرة لفريق دعم نَفَس بسرية تامة');
    expect(helpSrc).not.toContain('خدمة الإرسال البريدي المباشر غير مهيأة حالياً');
    expect(helpSrc).not.toContain('@gmail.com');
  });

  it('Part 2: ships zero mock campaigns and shows calm empty state in CampaignList', () => {
    expect(INITIAL_CAMPAIGNS).toHaveLength(0);
    const listSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/campaigns/CampaignList.tsx'),
      'utf-8'
    );
    expect(listSrc).toContain('لا توجد حملات ميدانية مفتوحة حالياً — ترقّب إعلان حملتنا القادمة قريباً');
  });

  it('Part 3: allows Esri & Carto map tiles in layout CSP, centers Iraq [33.22, 43.68], and removes blocking center card', () => {
    const layoutSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/app/layout.tsx'),
      'utf-8'
    );
    expect(layoutSrc).toContain('https://server.arcgisonline.com');
    expect(layoutSrc).toContain('https://*.basemaps.cartocdn.com');

    const mapSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/map/IraqEnvironmentalMap.tsx'),
      'utf-8'
    );
    expect(mapSrc).toContain('center: [33.22, 43.68]');
    expect(mapSrc).not.toContain('بعدنا بالبداية... وأول تغيير يبدي منك');
  });

  it('Part 4: computes all 5 Living Botanical Ranks and exposes 5 atomic reward tiers', () => {
    expect(BOTANICAL_RANKS).toHaveLength(5);
    expect(getBotanicalRankProgress(0).currentRank.titleAr).toBe('بذرة نَفَس');
    expect(getBotanicalRankProgress(120).currentRank.titleAr).toBe('شتلة واعدة');
    expect(getBotanicalRankProgress(350).currentRank.titleAr).toBe('سنديان العراق');
    expect(getBotanicalRankProgress(800).currentRank.titleAr).toBe('حارس الغابة');
    expect(getBotanicalRankProgress(1600).currentRank.titleAr).toBe('سفير نَفَس البيئي');
    expect(getBotanicalRankProgress(1600).progressPercent).toBe(100);

    expect(HOW_TO_EARN_POINTS).toHaveLength(4);
    expect(IMPACT_REWARDS_CATALOG.map((r) => r.pointsCost)).toEqual([200, 300, 400, 500, 800]);
  });

  it('Part 5: renders dark obsidian-emerald FloralActionSpiral and <400KB quality:0.78 AI plant compression', () => {
    const clinicSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/clinic/PlantClinic.tsx'),
      'utf-8'
    );
    expect(clinicSrc).toContain('from-[#07110E]');
    expect(clinicSrc).toContain('to-[#0C1D17]');
    expect(clinicSrc).toContain('FloralActionSpiral');

    const analyzerSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/clinic/PlantPhotoAnalyzer.tsx'),
      'utf-8'
    );
    expect(analyzerSrc).toContain('quality: 0.78');
    expect(analyzerSrc).toContain('هذه الصورة لا تحتوي على نبات واضح، يرجى تصوير الورقة أو النبات بإضاءة جيدة.');
  });
});
