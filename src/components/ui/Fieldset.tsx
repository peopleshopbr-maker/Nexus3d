import React, { useId } from 'react';

export interface FieldsetProps {
  legend: string;
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

/** `<fieldset>` + `<legend>` semânticos para grupos de controles relacionados. */
export const Fieldset: React.FC<FieldsetProps> = ({ legend, children, rightSlot, className = '' }) => {
  const legendId = useId();
  return (
    <fieldset aria-labelledby={legendId} className={`border-0 p-0 m-0 min-w-0 ${className}`}>
      <legend id={legendId} className="p-0 mb-1.5 w-full flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">{legend}</span>
        {rightSlot}
      </legend>
      {children}
    </fieldset>
  );
};
