import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  ariaLabel?: string;
}

export function Select<T extends string = string>({
  value,
  options,
  onChange,
  className = '',
  ariaLabel,
}: SelectProps<T>) {
  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={e => onChange(e.target.value as T)}
        className="w-full appearance-none h-7 pl-2.5 pr-7 rounded-[6px] bg-[#0C0C0D] border border-[#414141]/60 hover:border-[#5A5A5A] text-xs text-[#F2F2F2] focus:outline-none focus:border-[#4169E1] cursor-pointer"
      >
        {options.map(opt => (
          <option key={opt.value} value={opt.value} className="bg-[#161617] text-[#F2F2F2]">
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-[#8A8A8A] pointer-events-none absolute right-2" />
    </div>
  );
}
