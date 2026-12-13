import React from 'react';

export interface StudioTabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  title?: string;
}

export interface StudioTabsProps<T extends string> {
  items: StudioTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function StudioTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: StudioTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-1 p-0.5 rounded bg-surface-input border border-border-panel ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            title={item.title}
            onClick={() => onChange(item.id)}
            className={`flex-1 py-1 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-45 disabled:cursor-not-allowed ${
              active
                ? 'bg-accent-primary-muted text-accent-primary border border-accent-primary/35'
                : 'text-text-muted hover:text-text-primary border border-transparent'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  title?: string;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  active: T;
  onChange: (value: T) => void;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  active,
  onChange,
  className = '',
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-0.5 p-0.5 rounded-[8px] bg-[#18181B] border border-[#27272A] overflow-x-auto scrollbar-none ${className}`}
    >
      {items.map(item => {
        const isSelected = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            disabled={item.disabled}
            title={item.title}
            onClick={() => onChange(item.id)}
            className={`relative h-8 shrink-0 px-2.5 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 ${ 
              isSelected
                ? 'bg-[#27272A] text-[#F4F4F5]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F23]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {isSelected && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2 right-2 bottom-0 h-[2px] rounded-full bg-[#2563EB]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
