'use client';

import React from 'react';

interface SignatureProps {
  signatureKey?: string;
  className?: string;
  strokeColor?: string;
}

export const TrainerSignatureSvg: React.FC<SignatureProps> = ({
  signatureKey = 'custom',
  className = 'w-36 h-12',
  strokeColor = '#113830',
}) => {
  if (signatureKey === 'ahmed_aziz') {
    return (
      <svg
        viewBox="0 0 220 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Signature of Ahmed Safaa Al-Din Aziz"
      >
        <path
          d="M24 46 C34 18, 48 14, 44 44 C41 56, 56 30, 68 26 C78 23, 76 46, 88 42 C102 37, 112 16, 124 22 C133 27, 118 52, 134 45 C148 39, 158 24, 170 28 C180 31, 176 42, 194 34"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 56 C62 49, 138 48, 202 54"
          stroke={strokeColor}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="95" cy="18" r="1.8" fill={strokeColor} />
        <circle cx="152" cy="19" r="1.6" fill={strokeColor} />
      </svg>
    );
  }

  if (signatureKey === 'malak_aziz') {
    return (
      <svg
        viewBox="0 0 220 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Signature of Malak Haider Aziz"
      >
        <path
          d="M28 42 C38 14, 62 12, 56 38 C51 54, 72 48, 84 28 C94 12, 108 18, 98 40 C92 52, 116 42, 130 24 C140 12, 152 24, 144 42 C139 52, 162 40, 178 26 C188 18, 198 22, 190 36"
          stroke={strokeColor}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 52 C56 62, 128 36, 196 50"
          stroke={strokeColor}
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M164 16 C168 12, 174 12, 176 16"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 220 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Authorized Trainer Signature"
    >
      <path
        d="M30 44 C46 18, 66 22, 62 42 C58 54, 86 24, 104 28 C118 32, 112 46, 132 36 C150 27, 164 20, 186 34"
        stroke={strokeColor}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M26 54 C76 50, 140 50, 192 52"
        stroke={strokeColor}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
};
