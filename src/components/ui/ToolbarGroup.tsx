import React from 'react';

export interface ToolbarGroupProps {
  children: React.ReactNode;
  label: string;
  className?: string;
  wrap?: boolean;
}

/**
 * Agrupador horizontal de controles de barra de ferramentas.
 * Usa `role="toolbar"` + `aria-label` com Flexbox e `gap`, sem wrappers vazios.
 */
export const ToolbarGroup: React.FC<ToolbarGroupProps> = ({ children, label, className = '', wrap = false }) => (
  <div
    role="toolbar"
    aria-label={label}
    className={`flex items-center shrink-0 ${wrap ? 'flex-wrap' : ''} gap-1.5 ${className}`}
  >
    {children}
  </div>
);
