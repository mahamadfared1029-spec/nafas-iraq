'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { PlantRecord } from '@/types/plants';
import { getAssetUrl } from '@/lib/basePath';
import { isSafeHttpUrl, sanitizeTextInput } from '@/lib/security/inputSanitizer';
import {
  botanicalData,
  searchAndFilterPlants,
  checkSharedFolkNameAlert,
  getUniquePlantFamilies,
  getUniqueDocumentedRegions,
  getPlantHazard,
} from '@/lib/plantSearch';
import { PlantDetailModal } from '@/components/clinic/PlantDetailModal';
import { PlantTriageModal } from '@/components/clinic/PlantTriageModal';
import { PlantPhotoAnalyzer } from '@/components/clinic/PlantPhotoAnalyzer';
import { FloralActionSpiral, SpiralModuleId } from '@/components/clinic/FloralActionSpiral';
import { PharmacyTreatmentStrip } from '@/components/store/PharmacyTreatmentStrip';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { useDirectionalSlide, useRubberBandScroll } from '@/lib/ui/motionHacks';
import {
  HeartHandshake,
  ShieldAlert,
  Sprout,
  Search,
  AlertTriangle,
  BookOpen,
  Calendar,
  Flame,
  ChevronDown,
  ExternalLink,
  Sparkles,
  SlidersHorizontal,
  X,
  Info,
  PhoneCall,
  ShoppingBag,
} from 'lucide-react';

interface PlantClinicProps {
  initialShow3D?: boolean;
  onNavigateToStore?: () => void;
}

export const PlantClinic: React.FC<PlantClinicProps> = ({
  initialShow3D = false,
  onNavigateToStore,
}) => {
  // Active Tab: 'triage' | 'catalog' | 'problems' | 'calendar' | 'policies'
  const [activeTab, setActiveTab] = useState<
    'triage' | 'catalog' | 'problems' | 'calendar' | 'policies'
  >('catalog');
  const [activeSpiralModule, setActiveSpiralModule] = useState<SpiralModuleId>('ai_scanner');
  const clinicTabIndex = ['catalog', 'problems', 'calendar', 'triage', 'policies'].indexOf(
    activeTab
  );
  const clinicTabSlideClass = useDirectionalSlide(clinicTabIndex >= 0 ? clinicTabIndex : 0);
  const { containerRef: clinicTabsRef, stripStyle: clinicTabsStyle } =
    useRubberBandScroll<HTMLDivElement>();

  const scannerAnchorRef = useRef<HTMLDivElement>(null);
  const orchidAnchorRef = useRef<HTMLDivElement>(null);
  const subViewsAnchorRef = useRef<HTMLDivElement>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFamily, setSelectedFamily] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedRegion, setSelectedRegion] = useState('all');
  const [selectedRoute, setSelectedRoute] = useState<any>('');
  const [selectedAudience, setSelectedAudience] = useState<any>('');
  const [isInvasiveOnly, setIsInvasiveOnly] = useState(false);
  const [notAssessedOnly, setNotAssessedOnly] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Modals State
  const [selectedPlantForDetail, setSelectedPlantForDetail] = useState<PlantRecord | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isTriageModalOpen, setIsTriageModalOpen] = useState(false);
  const [triageInitialPlantId, setTriageInitialPlantId] = useState<string | undefined>(undefined);

  // Researcher Mode Toggle
  const [isResearcherMode, setIsResearcherMode] = useState(false);

  // 3D Orchid WebGL Model State
  const [show3dOrchid, setShow3dOrchid] = useState<boolean>(() => {
    if (initialShow3D) return true;
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash === '#orchid-3d' || hash === '#clinic-3d' || hash === '#orchid') {
        return true;
      }
    }
    return false;
  });

  useEffect(() => {
    if (initialShow3D) {
      setShow3dOrchid(true);
    }
  }, [initialShow3D]);

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash;
      if (hash === '#orchid-3d' || hash === '#clinic-3d' || hash === '#orchid') {
        setShow3dOrchid(true);
      }
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const [selectedOrchidPart, setSelectedOrchidPart] = useState<'flower' | 'leaf' | 'root' | 'stem'>(
    'flower'
  );
  const orchidIframeRef = useRef<HTMLIFrameElement>(null);

  const orchidPartDetails: Record<
    'flower' | 'leaf' | 'root' | 'stem',
    { title: string; subtitle: string; description: string; careTip: string }
  > = {
    flower: {
      title: 'الأزهار والبتلات',
      subtitle: 'أعضاء التكاثر وجذب الملقحات الحيوية',
      description:
        'تتكون الزهرة في الأوركيد من ثلاث سبلات وثلاث بتلات منها الشفة السفلية (Labellum) المتمايزة لإرشاد النحل والحشرات الملقحة. في علم النبات العلاجي، تُدرس الأزهار لاحتوائها على مركبات طيارة، وتُفحص بعناية لتمييز الأنواع السامة مثل الدفلة عن الأنواع الطبية الآمنة.',
      careTip:
        'الري المعتدل وتجنب رش الماء مباشرة على البتلات يمنع تكون البقع الفطرية ويطيل فترة الإزهار.',
    },
    leaf: {
      title: 'الأوراق والمسام التنفسية',
      subtitle: 'مركز التمثيل الضوئي وتبادل الغازات',
      description:
        'أوراق النبات العريض تحتضن خلايا البناء الضوئي والمسام التي تمتص ثاني أكسيد الكربون وتطلق الأكسجين. تُعتبر الأوراق المؤشر البصري الأول لصحة النبات، حيث يدل اصفرارها (Chlorosis) على نقص الحديد أو تعفن الجذور، وتدل الحروق الطرفية على ملوحة المياه.',
      careTip:
        'مسح الأوراق بقطعة قماش ناعمة مبللة بالماء المقطر يزيل الغبار ويعزز قدرة النبتة على التنفس الضوئي.',
    },
    root: {
      title: 'الجذور وشعيرات الامتصاص',
      subtitle: 'الجذور الهوائية والأرضية لامتصاص الرطوبة وتثبيت النبات',
      description:
        'تمتلك نباتات الأوركيد والفصائل الهوائية جذوراً مغطاة بنسيج الفيلادين (Velamen) الفضي الذي يمتص الرطوبة الجوية والندى. في بيئة العراق الجافة، تتكيف النباتات الأصيلة بجذور وتدية عميقة تصل للمياه الجوفية (مثل السدر والغاف).',
      careTip:
        'تهوية التربة والتأكد من وجود ثقوب تصريف كافية في الأصيص يمنع اختناق الجذور وظهور الفطريات اللاهوائية.',
    },
    stem: {
      title: 'الساق والأنسجة الوعائية',
      subtitle: 'الدعامة الهيكلية وقنوات الخشب واللحاء',
      description:
        'تحمل الساق الأوراق والأزهار وتنقل العصارة الغذائية والماء عبر الحزم الوعائية. مقاومة السيقان للرياح العاتية وتكيفها مع الجفاف عبر التخزين العصاري هي ميزة تطورية أساسية لنباتات المناطق الحارة.',
      careTip:
        'تثبيت السيقان الرفيعة بدعامات خيزران وتجنب الري الزائد عند قاعدة الساق يقيها من التعفن التاجي.',
    },
  };

  useEffect(() => {
    const handleOrchidMessage = (e: MessageEvent) => {
      const allowedOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      if (allowedOrigin && allowedOrigin !== 'null' && e.origin !== allowedOrigin) return;
      if (orchidIframeRef.current && e.source !== orchidIframeRef.current.contentWindow) return;
      if (!e.data || typeof e.data !== 'object') return;

      if (e.data.type === 'nafas:plant-part-select') {
        const { part } = e.data.detail || {};
        if (part && ['flower', 'leaf', 'root', 'stem'].includes(part)) {
          setSelectedOrchidPart(part);
        }
      }
    };
    window.addEventListener('message', handleOrchidMessage);
    return () => window.removeEventListener('message', handleOrchidMessage);
  }, []);

  const filteredPlants = useMemo(() => {
    return searchAndFilterPlants({
      query: searchQuery,
      family: selectedFamily,
      distributionStatus: selectedStatus,
      governorate: selectedRegion,
      hazardRoute: selectedRoute || undefined,
      targetAudience: selectedAudience || undefined,
      isInvasive: isInvasiveOnly,
      notAssessedOnly: notAssessedOnly,
      excludeDistributionHold: !isResearcherMode,
    });
  }, [
    searchQuery,
    selectedFamily,
    selectedStatus,
    selectedRegion,
    selectedRoute,
    selectedAudience,
    isInvasiveOnly,
    notAssessedOnly,
    isResearcherMode,
  ]);

  const folkNameAlert = useMemo(() => {
    return checkSharedFolkNameAlert(searchQuery);
  }, [searchQuery]);

  const familiesList = useMemo(() => getUniquePlantFamilies(), []);
  const regionsList = useMemo(() => getUniqueDocumentedRegions(), []);

  const openPlantDetail = (plant: PlantRecord) => {
    setSelectedPlantForDetail(plant);
    setIsDetailModalOpen(true);
  };

  const launchTriageForPlant = (plantId?: string) => {
    setTriageInitialPlantId(plantId);
    setIsTriageModalOpen(true);
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedFamily('all');
    setSelectedStatus('all');
    setSelectedRegion('all');
    setSelectedRoute('');
    setSelectedAudience('');
    setIsInvasiveOnly(false);
    setNotAssessedOnly(false);
  };

  const activeFiltersCount = [
    selectedFamily !== 'all',
    selectedStatus !== 'all',
    selectedRegion !== 'all',
    Boolean(selectedRoute),
    Boolean(selectedAudience),
    isInvasiveOnly,
    notAssessedOnly,
  ].filter(Boolean).length;

  const navigateToStoreSafe = () => {
    if (onNavigateToStore) {
      onNavigateToStore();
    } else if (typeof window !== 'undefined') {
      window.location.hash = '#store';
    }
  };

  const handleSelectSpiralModule = (moduleId: SpiralModuleId) => {
    setActiveSpiralModule(moduleId);
    if (moduleId === 'ai_scanner') {
      scannerAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (moduleId === 'catalog_93') {
      setActiveTab('catalog');
      setTimeout(() => {
        subViewsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (moduleId === 'problems') {
      setActiveTab('problems');
      setTimeout(() => {
        subViewsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (moduleId === 'orchid_3d') {
      setShow3dOrchid(true);
      setTimeout(() => {
        orchidAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    } else if (moduleId === 'poison_911') {
      setActiveTab('triage');
      setTimeout(() => {
        subViewsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (moduleId === 'store') {
      navigateToStoreSafe();
    }
  };

  return (
    <section
      className="relative py-10 sm:py-14 bg-gradient-to-b from-[#07110E] via-[#091712] to-[#0C1D17] text-emerald-50 border-b border-emerald-400/15 font-arabic text-right overflow-hidden"
      dir="rtl"
    >
      {/* Ambient Botanical Canopy Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-80"
        style={{
          background:
            'radial-gradient(ellipse 68% 45% at 50% 8%, rgba(16,185,129,0.16), rgba(182,147,76,0.05) 55%, transparent 80%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Serene Obsidian-Emerald Editorial Hero */}
        <div className="relative rounded-3xl p-6 sm:p-10 bg-white/[0.035] backdrop-blur-xl border border-emerald-300/20 shadow-[0_20px_56px_rgba(0,0,0,0.4)] overflow-hidden">
          <div className="absolute -top-14 -left-14 opacity-[0.07] pointer-events-none">
            <OrchidMotif size="xl" />
          </div>

          <div className="relative z-10 max-w-3xl space-y-3.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-400/12 text-emerald-200 text-xs font-bold border border-emerald-300/25">
              <Sprout className="w-4 h-4 text-emerald-300" />
              <span>مختبر الفلورا العراقية والتشخيص الذكي • Floral Glass Spine</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              الصيدلية النباتية
            </h1>

            <p className="text-xs sm:text-sm text-emerald-100/75 leading-relaxed max-w-2xl">
              منظومة علمية هادئة لفحص النباتات بالصور عبر الذكاء الاصطناعي، استكشاف فلورا العراق ({botanicalData.plants.length} نوعاً موثّقاً)، تشخيص الأمراض العضوية، وإسعاف حالات التسمم الفورية.
            </p>

            {/* Quick Action Pills */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => launchTriageForPlant()}
                className="px-4 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-[#05130E] font-black text-xs sm:text-sm shadow-md transition-all flex items-center gap-2"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>فحص نبات بالأعراض</span>
              </button>

              <button
                type="button"
                onClick={() => setShow3dOrchid(!show3dOrchid)}
                className={`px-4 py-2.5 rounded-2xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 border ${
                  show3dOrchid
                    ? 'bg-purple-500/25 text-purple-100 border-purple-300/60'
                    : 'bg-white/[0.05] text-purple-200 border-purple-300/25 hover:bg-purple-500/15'
                }`}
              >
                <Sparkles className="w-4 h-4 text-purple-300" />
                <span>{show3dOrchid ? 'إخفاء الأوركيد 3D' : 'الأوركيد 3D'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSpiralModule('poison_911')}
                className="px-4 py-2.5 rounded-2xl bg-rose-500/18 hover:bg-rose-500/28 text-rose-200 border border-rose-400/35 font-bold text-xs sm:text-sm transition-all flex items-center gap-2"
              >
                <Flame className="w-4 h-4 text-rose-300" />
                <span>إسعاف التسمم (911)</span>
              </button>

              <button
                type="button"
                onClick={navigateToStoreSafe}
                className="px-4 py-2.5 rounded-2xl bg-[#B6934C]/20 hover:bg-[#B6934C]/30 text-[#F2DFB3] border border-[#B6934C]/40 font-bold text-xs sm:text-sm transition-all flex items-center gap-2"
              >
                <ShoppingBag className="w-4 h-4 text-[#F2DFB3]" />
                <span>متجر العلاجات والتربة</span>
              </button>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* CENTRAL FLORAL GLASS SPINE — ACTION SPIRAL               */}
        {/* ======================================================== */}
        <FloralActionSpiral
          plantsCount={botanicalData.plants.length}
          problemsCount={botanicalData.problems.length}
          activeModule={activeSpiralModule}
          onSelectModule={handleSelectSpiralModule}
        />

        {/* ======================================================== */}
        {/* GEMINI AI PLANT PHOTO IDENTIFICATION & DIAGNOSIS         */}
        {/* ======================================================== */}
        <div ref={scannerAnchorRef} className="scroll-mt-24">
          <PlantPhotoAnalyzer
            onFallbackToTriage={() => launchTriageForPlant()}
            onNavigateToStore={onNavigateToStore}
          />
        </div>

        {/* ======================================================== */}
        {/* 3D ORCHID INTERACTIVE BOTANICAL STUDIO                   */}
        {/* ======================================================== */}
        <div ref={orchidAnchorRef} className="scroll-mt-24">
          {show3dOrchid && (
            <section className="rounded-3xl p-5 sm:p-6 bg-[#0E221B]/85 backdrop-blur-xl border border-purple-300/30 shadow-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-purple-400/15 border border-purple-300/30 flex items-center justify-center text-purple-200">
                    <OrchidMotif variant="icon" size="sm" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">
                      مجسم الأوركيد الحيّ ثلاثي الأبعاد — تشريح النبات التعليمي
                    </h3>
                    <p className="text-xs text-emerald-100/65">
                      نموذج تفاعلي مستوحى من Phalaenopsis لاستكشاف بنية الأوراق، الأزهار، الجذور، والساق
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['flower', 'leaf', 'root', 'stem'] as const).map((partKey) => (
                    <button
                      key={partKey}
                      type="button"
                      onClick={() => {
                        setSelectedOrchidPart(partKey);
                        try {
                          const cw = orchidIframeRef.current?.contentWindow as any;
                          if (cw && typeof cw.choosePart === 'function') {
                            cw.choosePart(partKey);
                          }
                        } catch {}
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                        selectedOrchidPart === partKey
                          ? 'bg-purple-500/30 text-white border-purple-300/60 shadow-sm'
                          : 'bg-white/[0.04] text-emerald-100/80 hover:bg-white/10 border-white/10'
                      }`}
                    >
                      {partKey === 'flower'
                        ? 'الأزهار'
                        : partKey === 'leaf'
                        ? 'الأوراق'
                        : partKey === 'root'
                        ? 'الجذور'
                        : 'الساق'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-[#08120F] rounded-2xl overflow-hidden h-[430px] sm:h-[500px] relative border border-white/10">
                  <iframe
                    ref={orchidIframeRef}
                    src={getAssetUrl('/nafas-orchid-3d.html')}
                    title="مجسم الأوركيد ثلاثي الأبعاد - نَفَس"
                    className="w-full h-full border-0 select-none"
                  />
                </div>

                <div className="lg:col-span-4 bg-white/[0.04] rounded-2xl p-5 border border-white/10 flex flex-col justify-between space-y-4 text-right">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-400/15 border border-purple-300/30 text-purple-200 text-xs font-bold">
                      <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                      <span>الجزء المحدد: {orchidPartDetails[selectedOrchidPart].title}</span>
                    </div>

                    <h4 className="text-base font-black text-white">
                      {orchidPartDetails[selectedOrchidPart].subtitle}
                    </h4>

                    <p className="text-xs text-emerald-100/80 leading-relaxed">
                      {orchidPartDetails[selectedOrchidPart].description}
                    </p>

                    <div className="bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-300/20 space-y-1">
                      <span className="text-[11px] font-bold text-emerald-300 block">
                        إرشاد الرعاية الميداني:
                      </span>
                      <p className="text-[11px] text-emerald-50/90 leading-relaxed">
                        {orchidPartDetails[selectedOrchidPart].careTip}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 text-[10px] text-emerald-100/55 leading-normal">
                    ملاحظة توعوية: هذا المجسم الفني للأغراض التعليمية التشريحية، ولا يُمثّل تشخيصاً طبياً أو دليلاً على توزع بري محلي في العراق.
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* ======================================================== */}
        {/* SUB-VIEWS NAVIGATION TABS BAR (DARK GLASS HARMONIZED)    */}
        {/* ======================================================== */}
        <div ref={subViewsAnchorRef} className="scroll-mt-24 space-y-6">
          <div
            ref={clinicTabsRef}
            style={clinicTabsStyle}
            className="nafas-carousel-strip flex items-center gap-2 overflow-x-auto border-b border-emerald-300/15 pb-3"
          >
            {[
              { id: 'catalog', label: 'دليل النباتات', icon: Sprout, count: filteredPlants.length },
              {
                id: 'problems',
                label: 'مشاكل النباتات',
                icon: AlertTriangle,
                count: botanicalData.problems.length,
              },
              {
                id: 'calendar',
                label: 'مواسم العناية',
                icon: Calendar,
                count: botanicalData.seasonal_care.length,
              },
              { id: 'triage', label: 'الطوارئ والإسعاف 911', icon: HeartHandshake },
              { id: 'policies', label: 'المصادر العلمية', icon: BookOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap border ${
                    isActive
                      ? 'bg-emerald-400 text-[#04120D] border-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.25)] font-black'
                      : 'bg-white/[0.04] text-emerald-100/80 hover:bg-white/[0.08] border-emerald-300/15'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#04120D]' : 'text-emerald-300'}`} />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                        isActive
                          ? 'bg-[#04120D]/15 text-[#04120D]'
                          : 'bg-emerald-400/15 text-emerald-200'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: PLANT CATALOG & MULTI-AXIS SEARCH */}
          {activeTab === 'catalog' && (
            <div key="catalog" className={`space-y-6 ${clinicTabSlideClass}`}>
              <div className="bg-[#0D211A]/80 backdrop-blur-xl p-6 rounded-3xl border border-emerald-300/20 shadow-lg space-y-4">
                <div className="relative">
                  <Search className="w-5 h-5 text-emerald-300/60 absolute right-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(sanitizeTextInput(e.target.value, 100))}
                    maxLength={100}
                    placeholder="ابحث باسم النبات (مثال: الدفلة، السدر، الخروع، النعناع...)"
                    className="w-full pr-12 pl-10 py-3.5 rounded-2xl border border-emerald-300/25 bg-[#071410]/90 text-xs sm:text-sm text-emerald-50 placeholder:text-emerald-200/40 focus:ring-2 focus:ring-emerald-400 outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-emerald-200/60 hover:text-white"
                      aria-label="مسح البحث"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Quick Filter Chips */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                      activeFiltersCount === 0
                        ? 'bg-emerald-400 text-[#04120D] border-emerald-300'
                        : 'bg-white/[0.04] text-emerald-100 border-emerald-300/20 hover:bg-white/10'
                    }`}
                  >
                    جميع النباتات
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAllFilters();
                      setSelectedStatus('native');
                    }}
                    className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                      selectedStatus === 'native'
                        ? 'bg-emerald-500 text-[#04120D] border-emerald-300'
                        : 'bg-emerald-400/12 text-emerald-200 border-emerald-300/25 hover:bg-emerald-400/20'
                    }`}
                  >
                    نباتات عراقية أصيلة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAllFilters();
                      setSelectedRoute('ingestion');
                    }}
                    className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                      selectedRoute === 'ingestion'
                        ? 'bg-rose-500 text-white border-rose-400'
                        : 'bg-rose-500/15 text-rose-200 border-rose-400/30 hover:bg-rose-500/25'
                    }`}
                  >
                    تحذير: سامة عند البلع
                  </button>
                </div>

                {folkNameAlert && (
                  <div
                    className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
                      folkNameAlert.level === 'critical'
                        ? 'bg-rose-950/80 border-rose-400/50 text-rose-100'
                        : 'bg-amber-950/70 border-amber-400/50 text-amber-100'
                    }`}
                  >
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        folkNameAlert.level === 'critical' ? 'text-rose-300' : 'text-amber-300'
                      }`}
                    />
                    <div className="space-y-1">
                      <span className="font-black block">
                        تنبيه أمان بشأن الأسماء الشعبية المشتركة:
                      </span>
                      <p className="leading-relaxed">{folkNameAlert.warningAr}</p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 ${
                        showAdvancedFilters || activeFiltersCount > 0
                          ? 'bg-emerald-400/20 border-emerald-300/50 text-emerald-200'
                          : 'bg-white/[0.04] border-emerald-300/20 text-emerald-100 hover:bg-white/10'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>فلاتر متقدمة</span>
                      {activeFiltersCount > 0 && (
                        <span className="bg-emerald-400 text-[#04120D] text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-black">
                          {activeFiltersCount}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showAdvancedFilters ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {activeFiltersCount > 0 && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="text-xs text-rose-300 hover:underline font-bold px-2 py-1"
                      >
                        إعادة ضبط الفلاتر
                      </button>
                    )}
                  </div>

                  <div className="text-xs text-emerald-100/65">
                    عرض <strong className="text-white font-bold">{filteredPlants.length}</strong> من
                    أصل {botanicalData.plants.length} نوعاً نباتياً
                  </div>
                </div>

                {showAdvancedFilters && (
                  <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="font-bold text-emerald-200 block">
                        العائلة النباتية (Family):
                      </label>
                      <select
                        value={selectedFamily}
                        onChange={(e) => setSelectedFamily(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-emerald-300/25 bg-[#071410] text-emerald-50 font-medium"
                      >
                        <option value="all">جميع العائلات النباتية</option>
                        {familiesList.map((fam) => (
                          <option key={fam} value={fam}>
                            {fam}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-emerald-200 block">
                        حالة التوزع في العراق:
                      </label>
                      <select
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-emerald-300/25 bg-[#071410] text-emerald-50 font-medium"
                      >
                        <option value="all">جميع حالات التوزع</option>
                        <option value="native">أصيل في العراق (Native)</option>
                        <option value="wild_documented">بري موثق</option>
                        <option value="introduced">دخيل (Introduced)</option>
                        <option value="ornamental">زينة شائعة</option>
                        <option value="cultivated">مزروع حقلياً</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-emerald-200 block">
                        النطاق أو المحافظة الموثقة:
                      </label>
                      <select
                        value={selectedRegion}
                        onChange={(e) => setSelectedRegion(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-emerald-300/25 bg-[#071410] text-emerald-50 font-medium"
                      >
                        <option value="all">جميع المحافظات والنطاقات</option>
                        {regionsList.map((reg) => (
                          <option key={reg} value={reg}>
                            {reg}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-emerald-200 block">مسار الخطر الموثق:</label>
                      <select
                        value={selectedRoute}
                        onChange={(e) => setSelectedRoute(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-emerald-300/25 bg-[#071410] text-emerald-50 font-medium"
                      >
                        <option value="">جميع المسارات</option>
                        <option value="ingestion">خطر الابتلاع الفموي</option>
                        <option value="skin">خطر التلامس الجلدي</option>
                        <option value="eyes">خطر التهيج العيني</option>
                        <option value="pollen">تحسس تنفسي / لقاح</option>
                        <option value="food">تسمم غذائي</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-emerald-200 block">
                        الفئات الحساسة المعرضة للخطر:
                      </label>
                      <select
                        value={selectedAudience}
                        onChange={(e) => setSelectedAudience(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-emerald-300/25 bg-[#071410] text-emerald-50 font-medium"
                      >
                        <option value="">جميع الفئات</option>
                        <option value="children">الأطفال</option>
                        <option value="pets">الحيوانات الأليفة (قطط/كلاب)</option>
                        <option value="pregnancy">الحوامل</option>
                        <option value="livestock">المواشي</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-4 pt-2">
                      <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-100">
                        <input
                          type="checkbox"
                          checked={isInvasiveOnly}
                          onChange={(e) => setIsInvasiveOnly(e.target.checked)}
                          className="rounded w-4 h-4"
                        />
                        <span>نباتات غازية أو سريعة الانتشار بيئياً (مثل ورد النيل)</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-100">
                        <input
                          type="checkbox"
                          checked={notAssessedOnly}
                          onChange={(e) => setNotAssessedOnly(e.target.checked)}
                          className="rounded w-4 h-4"
                        />
                        <span>التقييم غير متوفر / قيد المراجعة السمومية</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer font-bold text-purple-200 mr-auto">
                        <input
                          type="checkbox"
                          checked={isResearcherMode}
                          onChange={(e) => setIsResearcherMode(e.target.checked)}
                          className="rounded w-4 h-4"
                        />
                        <span>إظهار السجلات المحجوبة للمراجعة (وضع الباحث)</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-emerald-300/15 text-emerald-100/75 text-[11px] flex items-center gap-2">
                <Info className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  لا يُستخدم أي نبات بري أو منزلي للأكل أو العلاج دون التأكد من هويته الكاملة.
                </span>
              </div>

              {filteredPlants.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredPlants.map((plant) => {
                    const hazard = getPlantHazard(plant.id);
                    const severity = hazard?.severity || plant.hazards?.severity || 'not_assessed';
                    const primaryCommonName =
                      plant.locale?.common_names?.[0]?.name || plant.taxon.scientific_name;

                    return (
                      <div
                        key={plant.id}
                        onClick={() => openPlantDetail(plant)}
                        className="bg-[#0F261E]/75 hover:bg-[#133026]/90 backdrop-blur-md rounded-2xl border border-emerald-300/20 hover:border-emerald-300/50 p-5 shadow-md transition-all flex flex-col justify-between space-y-4 cursor-pointer group"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-lg font-black text-white group-hover:text-emerald-300 transition-colors truncate">
                              {primaryCommonName}
                            </h3>

                            {severity === 'critical' ? (
                              <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-200 font-bold border border-rose-400/40">
                                شديد السمية
                              </span>
                            ) : severity === 'high' ? (
                              <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-200 font-bold border border-orange-400/40">
                                عالي الخطورة
                              </span>
                            ) : severity === 'moderate' ? (
                              <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 font-bold border border-amber-400/40">
                                يحتاج حذر
                              </span>
                            ) : severity === 'low' ? (
                              <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-emerald-400/15 text-emerald-200 font-bold border border-emerald-300/35">
                                خطورة منخفضة
                              </span>
                            ) : (
                              <span className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-white/10 text-emerald-100/75 font-medium border border-white/15">
                                قيد المراجعة
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-emerald-100/70 line-clamp-2 leading-relaxed">
                            {plant.locale?.description ||
                              'اضغط لعرض معلومات النبات وطرق العناية.'}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-300 group-hover:underline flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>عرض التفاصيل والعناية</span>
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              launchTriageForPlant(plant.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-[11px] font-bold transition-colors"
                          >
                            طوارئ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-12 text-center bg-white/[0.04] rounded-3xl border border-emerald-300/15 space-y-3">
                  <Sprout className="w-10 h-10 text-emerald-300/40 mx-auto" />
                  <h4 className="text-lg font-black text-white">
                    لم يتم العثور على نباتات مطابقة للبحث
                  </h4>
                  <p className="text-xs text-emerald-100/65 max-w-md mx-auto">
                    جرب تغيير كلمات البحث، إزالة بعض الفلاتر المحددة، أو كتابة الاسم اللاتيني.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-4 py-2 rounded-xl bg-emerald-400 text-[#04120D] text-xs font-black"
                  >
                    مسح كافة الفلاتر
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TRIAGE & EMERGENCY POISON 911 HUB */}
          {activeTab === 'triage' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-8 rounded-3xl bg-gradient-to-br from-rose-950/90 to-[#2A0A12]/90 border border-rose-400/35 text-white space-y-5 shadow-xl flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center">
                      <ShieldAlert className="w-6 h-6 text-amber-300" />
                    </div>
                    <h3 className="text-2xl font-black">بروتوكول إسعاف الطوارئ الفوري (911)</h3>
                    <p className="text-xs sm:text-sm text-rose-100/85 leading-relaxed">
                      إذا كان هناك اشتباه بتسمم طفل أو شخص أو حيوان أليف نتيجة ابتلاع بذور، أوراق، أو ملامسة عصارة كاوية للعين، افتح البروتوكول فوراً دون أي قيود أو تسجيل دخول.
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-rose-400/20">
                    <a
                      href="tel:911"
                      className="w-full py-3 rounded-2xl bg-amber-400 text-stone-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-amber-300 transition-all shadow-md"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>اتصال فوري بالطوارئ (911)</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setTriageInitialPlantId(undefined);
                        setIsTriageModalOpen(true);
                      }}
                      className="w-full py-3 rounded-2xl bg-rose-500/25 border border-rose-300/35 text-white font-bold text-xs hover:bg-rose-500/35 transition-all"
                    >
                      عرض خطوات الإسعاف التفصيلية (العين / الجلد / الابتلاع)
                    </button>
                  </div>
                </div>

                <div className="p-8 rounded-3xl bg-[#0F251D]/85 backdrop-blur-xl border border-emerald-300/25 shadow-xl space-y-5 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-400/15 border border-emerald-300/30 text-emerald-300 flex items-center justify-center">
                      <Sprout className="w-6 h-6" />
                    </div>
                    <h3 className="text-2xl font-black text-white">
                      الفاحص الذكي المتدرج لمشاكل النبات
                    </h3>
                    <p className="text-xs sm:text-sm text-emerald-100/75 leading-relaxed">
                      تشخيص استرشادي متدرج يطابق أعراض نبتتك (اصفرار، جفاف حواف، ذبول، آفات حشرية) مع قاعدة بيانات المشكلات المعتمدة لبيئة وتربة ومياه العراق.
                    </p>
                  </div>

                  <div className="space-y-2 pt-4 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setTriageInitialPlantId(undefined);
                        setIsTriageModalOpen(true);
                      }}
                      className="w-full py-3 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-[#04120D] font-black text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      <span>بدء أسئلة التشخيص الاسترشادي</span>
                    </button>
                    <p className="text-[11px] text-emerald-200/60 text-center">
                      خالٍ تماماً من وصفات المبيدات الكيميائية العشوائية • متوافق مع سياسات الخصوصية
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PROBLEMS & PESTS ENCYCLOPEDIA */}
          {activeTab === 'problems' && (
            <div className="space-y-6">
              <div className="bg-white/[0.04] backdrop-blur-xl p-6 rounded-3xl border border-emerald-300/20 space-y-2">
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  دليل آفات ومشكلات النبات المعتمدة في البيئة العراقية
                </h3>
                <p className="text-xs text-emerald-100/70 leading-relaxed">
                  مصفوفة مرجعية تضم مشكلات فسيولوجية ومرضية وحشرية شائعة، مصنفة حسب مسبباتها البيئية مع إجراءات الوقاية الآمنة والعلاجات المتوفرة.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {botanicalData.problems.map((prob: any) => {
                  const title = prob.problem_ar || prob.name || prob.id;
                  const signsText = prob.signs || (prob.primary_symptoms || []).join('، ');
                  const causesText =
                    prob.possibilities || (prob.environmental_triggers || []).join('، ');
                  const careSteps = Array.isArray(prob.safe_management_ar)
                    ? prob.safe_management_ar
                    : [prob.check, prob.safe_care].filter(Boolean);
                  const escalateText = prob.escalation_criteria_ar || prob.refer_when;

                  return (
                    <div
                      key={prob.id}
                      className="p-5 rounded-2xl bg-[#0E241C]/85 backdrop-blur-md border border-emerald-300/20 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                        <h4 className="text-base font-black text-white">{title}</h4>
                        <button
                          type="button"
                          onClick={() => launchTriageForPlant()}
                          className="px-3 py-1 rounded-lg bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 font-bold text-[11px] hover:bg-emerald-400 hover:text-[#04120D] transition-colors"
                        >
                          فحص هذه المشكلة
                        </button>
                      </div>

                      {signsText && (
                        <div>
                          <span className="font-bold text-[#F2DFB3]">العلامات: </span>
                          <span className="text-emerald-50/85">{signsText}</span>
                        </div>
                      )}

                      {causesText && (
                        <div>
                          <span className="font-bold text-[#F2DFB3]">الأسباب المحتملة: </span>
                          <span className="text-emerald-50/85">{causesText}</span>
                        </div>
                      )}

                      {careSteps.length > 0 && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-300/25 space-y-1">
                          <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                            <Sprout className="w-4 h-4" />
                            <span>طريقة العناية الآمنة:</span>
                          </span>
                          <ul className="list-disc list-inside space-y-0.5 text-emerald-50/90 text-[11px]">
                            {careSteps.map((sm: string, idx: number) => (
                              <li key={idx}>{sm}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="rounded-xl bg-[#FAF8F2] text-[#222238] p-2.5">
                        <PharmacyTreatmentStrip
                          compact
                          diagnosisTitle={title}
                          diagnosisSummary={causesText}
                          treatmentText={careSteps.join(' ')}
                          symptomsText={signsText}
                          onNavigateToStore={onNavigateToStore}
                        />
                      </div>

                      {escalateText && (
                        <div className="text-[11px] text-emerald-200/65 pt-1">
                          <strong className="text-emerald-200">متى تستشير مختصاً: </strong>
                          {escalateText}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: SEASONAL CALENDAR & CROPS */}
          {activeTab === 'calendar' && (
            <div className="space-y-6">
              <div className="bg-white/[0.04] backdrop-blur-xl p-6 rounded-3xl border border-emerald-300/20 space-y-2">
                <h3 className="text-xl sm:text-2xl font-black text-white">
                  التقويم الزراعي والمحاصيل الموسمية في العراق
                </h3>
                <p className="text-xs text-emerald-100/70 leading-relaxed">
                  دليل الممارسات الزراعية وإدارة مياه الري المتوافقة مع الفصول العراقية: الحبوب الشتوية، عنبر الفرات، نخيل التمر، قصب الأهوار، والمرتفعات الشمالية.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {botanicalData.seasonal_care.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-5 rounded-3xl bg-[#0E241C]/85 border border-emerald-300/20 space-y-3.5 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <h4 className="text-base font-black text-white">{sc.crop_or_zone_ar}</h4>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-200 font-bold text-[11px] border border-emerald-300/30">
                          {sc.timing_ar}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <span className="font-bold text-[#F2DFB3] block">
                          العمليات الزراعية المفتاحية:
                        </span>
                        <ul className="list-disc list-inside space-y-0.5 text-emerald-50/85 text-[11px]">
                          {sc.key_actions_ar?.map((ka, idx) => (
                            <li key={idx}>{ka}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                        <span className="font-bold text-emerald-300 block">إدارة مياه الري:</span>
                        <p className="text-emerald-100/80 text-[11px] leading-relaxed">
                          {sc.water_management_ar}
                        </p>
                      </div>

                      {sc.warnings_ar && sc.warnings_ar.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-300/30 text-amber-100 text-[10px] space-y-0.5">
                          <span className="font-bold text-amber-200">محاذير موسمية:</span>
                          <ul className="list-disc list-inside space-y-0.5">
                            {sc.warnings_ar.map((w, idx) => (
                              <li key={idx}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/10 text-[10px] text-emerald-200/50">
                      مراجع التوثيق: {sc.evidence_sources?.join('، ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: SCIENTIFIC SOURCES & SAFETY POLICIES */}
          {activeTab === 'policies' && (
            <div className="space-y-8">
              <div className="bg-white/[0.04] backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-emerald-300/20 space-y-6">
                <div className="space-y-2 border-b border-white/10 pb-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/15 text-emerald-200 text-xs font-bold border border-emerald-300/25">
                    <ShieldAlert className="w-4 h-4 text-emerald-300" />
                    <span>لوائح الأمان والنزاهة العلمية</span>
                  </div>
                  <h3 className="text-2xl font-black text-white">
                    سياسات السلامة والخصوصية المعتمدة في نَفَس
                  </h3>
                  <p className="text-xs text-emerald-100/70 leading-relaxed">
                    تلتزم منصة نَفَس بأعلى معايير الحذر العلمي وحماية الأرواح والخصوصية الرقمية للمواطنين العراقيين.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {botanicalData.safety_policies.map((sp) => (
                    <div
                      key={sp.id}
                      className="p-4 rounded-2xl bg-[#0E241C]/80 border border-emerald-300/15 space-y-2"
                    >
                      <span className="font-black text-white block text-sm">{sp.title_ar}</span>
                      <p className="text-emerald-100/80 leading-relaxed text-[11px]">
                        {sp.rule_ar}
                      </p>
                      {sp.mandatory_actions && sp.mandatory_actions.length > 0 && (
                        <div className="pt-1 border-t border-white/10 text-[10px] text-emerald-200/70 space-y-0.5">
                          <strong className="text-[#F2DFB3]">الإجراء الإلزامي: </strong>
                          <span>{sp.mandatory_actions.join(' • ')}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white/[0.04] backdrop-blur-xl p-6 sm:p-8 rounded-3xl border border-emerald-300/20 space-y-5">
                <div className="space-y-1 border-b border-white/10 pb-4">
                  <h3 className="text-xl font-black text-white flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-emerald-300" />
                    <span>فهرس المراجع والأدلة المعتمدة ({botanicalData.sources.length} مرجعاً)</span>
                  </h3>
                  <p className="text-xs text-emerald-100/70">
                    تشمل هرباريوم العراق الوطني (BAG)، الحدائق النباتية الملكية كيو (K)، أدنبرة (E)، ودراسات فلورا العراق المعتمدة.
                  </p>
                </div>

                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 text-xs">
                  {botanicalData.sources.slice(0, 30).map((src) => (
                    <div
                      key={src.id}
                      className="p-3.5 rounded-2xl bg-[#0E241C]/80 border border-emerald-300/15 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 max-w-xl">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-400/15 text-emerald-200 font-bold font-mono text-[10px]">
                            [{src.id}]
                          </span>
                          <span className="font-bold text-white">
                            {src.title_ar || src.title_en}
                          </span>
                        </div>
                        <p className="text-emerald-100/70 text-[11px] leading-relaxed">
                          {src.citation}
                        </p>
                      </div>

                      {isSafeHttpUrl(src.url) && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-300/30 text-emerald-200 font-bold text-xs flex items-center gap-1.5 shrink-0"
                        >
                          <span>الرابط</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PLANT DETAIL MODAL */}
      <PlantDetailModal
        plant={selectedPlantForDetail}
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedPlantForDetail(null);
        }}
        onOpenTriageWithPlant={(plantId) => {
          setIsDetailModalOpen(false);
          launchTriageForPlant(plantId);
        }}
      />

      {/* STEPPED TRIAGE & EMERGENCY MODAL */}
      <PlantTriageModal
        isOpen={isTriageModalOpen}
        onClose={() => {
          setIsTriageModalOpen(false);
          setTriageInitialPlantId(undefined);
        }}
        initialPlantId={triageInitialPlantId}
        onNavigateToStore={onNavigateToStore}
      />
    </section>
  );
};
