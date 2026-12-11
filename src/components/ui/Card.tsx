import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  sunken?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, className = '', sunken = false }) => {
  return (
    <div
      className={`rounded-[10px] border ${
        sunken
          ? 'bg-[#0C0C0D] border-[#414141]/45'
          : 'mixar-glass border-[#414141]/45'
      } ${className}`}
    >
      {children}
    </div>
  );
};
