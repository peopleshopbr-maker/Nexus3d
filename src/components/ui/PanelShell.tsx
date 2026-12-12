import React from 'react';

export interface PanelShellProps {
  title: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

/**
 * Estrutura padrão de painel lateral: `<aside>`/`<section>` com `<header>` fixo
 * (título + ações) e corpo rolável. Container query habilitada no corpo.
 */
export const PanelShell: React.FC<PanelShellProps> = ({
  title,
  icon,
  actions,
  children,
  className = '',
  bodyClassName = '',
}) => (
  <section className={`@container flex flex-col h-full min-h-0 ${className}`}>
    <header className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#414141]/40 shrink-0">
      <h2 className="m-0 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#BDBDBD] truncate">
        {icon}
        <span>{title}</span>
      </h2>
      {actions && <div role="toolbar" aria-label={`Ações de ${title}`} className="flex items-center gap-1">{actions}</div>}
    </header>
    <div className={`flex-1 min-h-0 overflow-y-auto ${bodyClassName}`}>{children}</div>
  </section>
);
