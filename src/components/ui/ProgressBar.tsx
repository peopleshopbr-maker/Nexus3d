import React from 'react';

export interface ProgressBarProps {
  value: number; // 0-100
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ value, label }) => {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[11px] text-[#BDBDBD]">
          <span>{label}</span>
          <span className="font-mono text-[#8A8A8A]">{Math.round(clamped)}%</span>
        </div>
      )}
      <div className="h-1.5 w-full rounded-full bg-[#0C0C0D] overflow-hidden border border-[#414141]/40">
        <div
          className="h-full bg-[#4169E1] transition-all duration-150"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
