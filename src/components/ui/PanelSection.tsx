import React from 'react';

const ChevronIcon: React.FC<{ open: boolean }> = ({ open }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-3.5 h-3.5 text-[#8A8A8A] shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {open ? <path d="m6 9 6 6 6-6" /> : <path d="m9 18 6-6-6-6" />}
  </svg>
);

export interface PanelSectionProps {
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Seção colapsável de painel lateral. Usa `<section>` + `<h3>` com disclosure
 * acessível, ou `<fieldset>`/`<legend>` quando agrupa um formulário.
 */
export const PanelSection: React.FC<PanelSectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  rightSlot,
  children,
  className = '',
}) => {
  const headingId = React.useId();
  const bodyId = React.useId();
  const [open, setOpen] = React.useState(defaultOpen);

  const heading = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={bodyId}
      onClick={() => setOpen(o => !o)}
      className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#BDBDBD] hover:text-[#F2F2F2] cursor-pointer py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4169E1]/60 rounded-[4px]"
    >
      <ChevronIcon open={open} />
      {icon}
      <span>{title}</span>
    </button>
  );

  const body = open ? (
    <div id={bodyId} className="mt-2 grid gap-2 @max-[15rem]/panel:gap-1.5">
      {children}
    </div>
  ) : null;

  return (
    <section
      aria-labelledby={headingId}
      className={`@container/panel border-b border-[#414141]/35 pb-2.5 last:border-b-0 ${className}`}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 id={headingId} className="m-0">
          {heading}
        </h3>
        {rightSlot}
      </header>
      {body}
    </section>
  );
};
