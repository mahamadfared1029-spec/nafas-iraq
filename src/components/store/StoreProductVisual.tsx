'use client';

import React from 'react';
import { Flower2, FlaskConical, Layers, Scissors, Sprout } from 'lucide-react';
import { StoreProductCategory } from '@/types/store';
import { NafasLogo } from '@/components/brand/NafasLogo';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { isSafeImageSrc } from '@/lib/security/inputSanitizer';

interface StoreProductVisualProps {
  imageUrl: string | null;
  nameAr: string;
  category: StoreProductCategory;
  className?: string;
  compact?: boolean;
}

function getCategoryIcon(category: StoreProductCategory) {
  switch (category) {
    case 'plants':
      return Flower2;
    case 'fertilizers':
      return FlaskConical;
    case 'soil_care':
      return Layers;
    case 'tools':
      return Scissors;
    default:
      return Sprout;
  }
}

export const StoreProductVisual: React.FC<StoreProductVisualProps> = ({
  imageUrl,
  nameAr,
  category,
  className = '',
  compact = false,
}) => {
  const CategoryIcon = getCategoryIcon(category);

  if (imageUrl && isSafeImageSrc(imageUrl)) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#F7F1E7] ${className}`}>
        <img
          src={imageUrl}
          alt={nameAr}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#F7F1E7] via-[#EFE5D5] to-[#E5D7C1] flex flex-col items-center justify-center text-center select-none ${
        compact ? 'p-2' : 'p-4'
      } ${className}`}
    >
      <div className="absolute -bottom-6 -left-6 opacity-[0.12] pointer-events-none text-[#62467D]">
        <OrchidMotif className={compact ? 'w-16 h-16' : 'w-32 h-32'} />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center gap-2">
        <div
          className={`${
            compact ? 'w-10 h-10 rounded-xl' : 'w-14 h-14 rounded-2xl'
          } bg-white/85 border border-[#6B463B]/25 shadow-sm flex items-center justify-center text-[#62467D]`}
        >
          <CategoryIcon className={compact ? 'w-5 h-5' : 'w-7 h-7'} />
        </div>

        {!compact && (
          <>
            <div className="opacity-80">
              <NafasLogo variant="icon" size="sm" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-[#6B463B]/20 text-[10px] font-bold text-[#6B463B]">
              صورة المشتل قريباً
            </span>
          </>
        )}
      </div>
    </div>
  );
};
