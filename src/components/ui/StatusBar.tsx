import React from 'react';

export interface StatusItem {
  id: string;
  label: string;
  value?: string;
  tone?: 'default' | 'accent' | 'warn' | 'danger';
}

export interface StatusBarProps {
  items: StatusItem[];
  children?: React.ReactNode;
}

const TONE: Record<NonNullable<StatusItem['tone']>, string> = {
  default: 'text-[#8A8A8A]',
  accent: 'text-[#4169E1]',
  warn: 'text-[#E0A93B]',
  danger: 'text-[#E5484D]',
};

/** Barra de status inferior (`<footer>` semântico com lista de indicadores). */
export const StatusBar: React.FC<StatusBarProps> = ({ items, children }) => (
  <footer
    aria-label="Barra de status"
    className="h-6 px-3 bg-[#0C0C0D] border-t border-[#414141]/45 flex items-center justify-between gap-3 text-[10px] shrink-0 overflow-x-auto"
  >
    <ul className="m-0 p-0 list-none flex items-center gap-3">
      {items.map(item => (
        <li key={item.id} className={`flex items-center gap-1 font-mono whitespace-nowrap ${TONE[item.tone ?? 'default']}`}>
          <span className="text-[#5E5E5E]">{item.label}</span>
          {item.value !== undefined && <span>{item.value}</span>}
        </li>
      ))}
    </ul>
    {children}
  </footer>
);
