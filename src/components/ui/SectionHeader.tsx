import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

export interface SectionHeaderProps {
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  icon,
  defaultOpen = true,
  rightSlot,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-[#414141]/35 pb-2.5 mb-2.5 last:border-b-0 last:mb-0">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#BDBDBD] hover:text-[#F2F2F2] cursor-pointer py-1"
        >
          {open ? <ChevronDown className="w-3.5 h-3.5 text-[#8A8A8A]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#8A8A8A]" />}
          {icon}
          <span>{title}</span>
        </button>
        {rightSlot}
      </div>
      {open && <div className="mt-2 space-y-2">{children}</div>}
    </div>
  );
};
