import React, { useId } from 'react';

export interface PropertyRowProps {
  label: string;
  children: React.ReactNode;
  /** Texto auxiliar em monospace alinhado à direita do rótulo. */
  value?: React.ReactNode;
  htmlFor?: string;
  className?: string;
}

/**
 * Linha rótulo + controle com `<label>` associado (`htmlFor`) e layout em grid,
 * substituindo o padrão `<div><span/>{control}</div>` repetido nos painéis.
 */
export const PropertyRow: React.FC<PropertyRowProps> = ({ label, children, value, htmlFor, className = '' }) => {
  const generatedId = useId();
  const controlId = htmlFor ?? `${generatedId}-control`;
  const hasExternalControl = Boolean(htmlFor);

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @max-[14rem]/panel:grid-cols-1 @max-[14rem]/panel:gap-1 ${className}`}>
      <div className="min-w-0 flex items-baseline gap-1.5">
        <label htmlFor={hasExternalControl ? controlId : undefined} className="text-[10px] text-[#8A8A8A] truncate">
          {label}
        </label>
        {value !== undefined && <span className="font-mono text-[10px] text-[#5E5E5E]">{value}</span>}
      </div>
      <div className="flex items-center justify-end">{children}</div>
    </div>
  );
};
