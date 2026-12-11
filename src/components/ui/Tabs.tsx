import React from 'react';

export interface PillTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
}

export interface TabsProps<T extends string = string> {
  items: PillTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  className?: string;
}

export function Tabs<T extends string = string>({ items, active, onChange, className = '' }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#0C0C0D]/90 border border-[#414141]/50 ${className}`}
    >
      {items.map(item => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-[#4169E1] text-white shadow-[0_1px_8px_rgba(65, 105, 225,0.35)]'
                : 'text-[#BDBDBD] hover:text-[#F2F2F2] hover:bg-white/5'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge && (
              <span
                className={`px-1 py-0.2 rounded-full text-[9px] font-mono ${
                  isActive ? 'bg-black/25 text-white' : 'bg-[#222224] text-[#8A8A8A]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
