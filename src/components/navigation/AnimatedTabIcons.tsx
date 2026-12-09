'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { SPRING_BOUNCY, SPRING_SNAPPY } from '@/lib/ui/motionTokens';

interface AnimatedIconProps {
  active?: boolean;
  className?: string;
}

export const AnimatedHomeLeafIcon: React.FC<AnimatedIconProps> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <motion.svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    animate={active ? { scale: [1, 1.16, 1], rotate: [0, -6, 0] } : { scale: 1, rotate: 0 }}
    transition={SPRING_BOUNCY}
  >
    <motion.path
      d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"
      pathLength={1}
      strokeDasharray="1"
      animate={active ? { strokeDashoffset: [0.35, 0] } : { strokeDashoffset: 0 }}
      transition={SPRING_SNAPPY}
    />
    <motion.path
      d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"
      pathLength={1}
      strokeDasharray="1"
      animate={active ? { strokeDashoffset: [0.5, 0] } : { strokeDashoffset: 0 }}
      transition={{ ...SPRING_SNAPPY, delay: 0.05 }}
    />
  </motion.svg>
);

export const AnimatedMapPinIcon: React.FC<AnimatedIconProps> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <motion.svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    animate={active ? { y: [0, -3, 0], scale: [1, 1.12, 1] } : { y: 0, scale: 1 }}
    transition={SPRING_BOUNCY}
  >
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <motion.circle
      cx="12"
      cy="10"
      r="3"
      animate={active ? { scale: [1, 1.35, 1] } : { scale: 1 }}
      transition={SPRING_BOUNCY}
    />
  </motion.svg>
);

export const AnimatedPharmacyDropletIcon: React.FC<AnimatedIconProps> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <motion.svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    animate={active ? { scale: [1, 1.15, 1] } : { scale: 1 }}
    transition={SPRING_BOUNCY}
  >
    <motion.path
      d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"
      pathLength={1}
      strokeDasharray="1"
      animate={active ? { strokeDashoffset: [0.3, 0] } : { strokeDashoffset: 0 }}
      transition={SPRING_SNAPPY}
    />
    <motion.path
      d="M12 10v6M9 13h6"
      animate={active ? { opacity: [0.4, 1], scale: [0.85, 1] } : { opacity: 0.9, scale: 1 }}
      transition={SPRING_SNAPPY}
    />
  </motion.svg>
);

export const AnimatedStoreBagIcon: React.FC<AnimatedIconProps> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <motion.svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    animate={active ? { rotate: [0, -8, 6, 0], scale: [1, 1.12, 1] } : { rotate: 0, scale: 1 }}
    transition={SPRING_BOUNCY}
  >
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <path d="M3 6h18" />
    <motion.path
      d="M16 10a4 4 0 0 1-8 0"
      pathLength={1}
      strokeDasharray="1"
      animate={active ? { strokeDashoffset: [0.7, 0] } : { strokeDashoffset: 0 }}
      transition={SPRING_SNAPPY}
    />
  </motion.svg>
);

export const AnimatedWorkshopCapIcon: React.FC<AnimatedIconProps> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <motion.svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    animate={active ? { y: [0, -2.5, 0], scale: [1, 1.12, 1] } : { y: 0, scale: 1 }}
    transition={SPRING_BOUNCY}
  >
    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
    <path d="M6 12v5c3 3 9 3 12 0v-5" />
  </motion.svg>
);
