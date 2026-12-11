import React from 'react';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, disabled = false }) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 group focus-visible:outline-none cursor-pointer disabled:opacity-40"
    >
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-150 border ${
          checked
            ? 'bg-[#4169E1] border-[#4169E1]'
            : 'bg-[#0C0C0D] border-[#5A5A5A]/70 group-hover:border-[#8A8A8A]'
        }`}
      >
        <span
          className={`inline-block h-3 w-3 rounded-full bg-white transition-transform duration-150 ${
            checked ? 'translate-x-3.5' : 'translate-x-0.5'
          }`}
        />
      </span>
      {label && <span className="text-xs text-[#BDBDBD] group-hover:text-[#F2F2F2]">{label}</span>}
    </button>
  );
};
