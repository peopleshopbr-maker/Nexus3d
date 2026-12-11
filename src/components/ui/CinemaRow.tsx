import React from 'react';

export interface CinemaRowOption<T extends string | number = string> {
  label: string;
  value: T;
}

export interface CinemaRowProps<T extends string | number = string> {
  label: string;
  options: CinemaRowOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function CinemaRow<T extends string | number = string>({
  label,
  options,
  value,
  onChange,
}: CinemaRowProps<T>) {
  return (
    <div className="space-y-1">
      <span className="text-[11px] text-[#BDBDBD] block">{label}</span>
      <div className="grid gap-1 bg-[#0C0C0D] p-1 rounded-[8px] border border-[#414141]/45" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(opt => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`py-1 px-1.5 rounded-[5px] text-[10px] font-mono transition-colors cursor-pointer ${
                active
                  ? 'bg-[#4169E1] text-white font-semibold'
                  : 'text-[#8A8A8A] hover:text-[#F2F2F2] hover:bg-white/5'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
