'use client';

import React from 'react';
import { OrchidMotif } from '@/components/brand/OrchidMotif';
import { Gift, X } from 'lucide-react';
import { ImpactRewardsPanel } from '@/components/passport/ImpactRewardsPanel';

interface RewardsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RewardsModal: React.FC<RewardsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-nafas-silt/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="nafas-dialog-enter relative bg-nafas-ivory w-full max-w-4xl rounded-3xl shadow-2xl border border-[#B6934C]/35 overflow-hidden text-right font-arabic"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nafas-rewards-modal-title"
      >
        <div className="bg-[#113830] text-[#FAF8F2] px-6 py-4 flex items-center justify-between border-b border-[#B6934C]/30">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center justify-center"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <OrchidMotif variant="icon" size="sm" />
            <h2 id="nafas-rewards-modal-title" className="font-black text-lg text-[#FAF8F2]">
              رتب ومكافآت الأثر البيئي
            </h2>
            <Gift className="w-5 h-5 text-[#B6934C]" />
          </div>
        </div>

        <div className="p-5 sm:p-7 max-h-[82vh] overflow-y-auto">
          <ImpactRewardsPanel mode="full" />
        </div>
      </div>
    </div>
  );
};
