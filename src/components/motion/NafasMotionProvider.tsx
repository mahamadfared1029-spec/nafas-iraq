'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { FlyToCartLayer } from '@/components/store/FlyToCartLayer';

export const NafasMotionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <FlyToCartLayer />
    </MotionConfig>
  );
};
