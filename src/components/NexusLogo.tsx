import React from 'react';

interface NexusLogoProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Nexus3D emblem matching the opposing angled chevron mark.
 */
export const NexusLogo: React.FC<NexusLogoProps> = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Motion Studio Logo"
  >
    <rect width="100" height="100" rx="22" fill="#09090B" />
    <rect x="1.5" y="1.5" width="97" height="97" rx="20.5" stroke="#4169E1" strokeOpacity="0.45" strokeWidth="3" />
    <g transform="translate(50 50) rotate(-45)">
      {/* Bottom-left opposing bracket */}
      <path d="M -32 0 H 0 V 9 H -32 Z M -9 -17 H 0 V 0 H -9 Z" fill="#FFFFFF" />
      {/* Top-right opposing bracket */}
      <path d="M 0 -9 H 32 V 0 H 0 Z M 0 0 H 9 V 17 H 0 Z" fill="#FFFFFF" />
    </g>
  </svg>
);
