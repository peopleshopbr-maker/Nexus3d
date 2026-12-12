import React from 'react';

export type StudioButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
export type StudioButtonSize = 'xs' | 'sm' | 'md';

export interface StudioButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: StudioButtonVariant;
  size?: StudioButtonSize;
}

const VARIANT_CLASSES: Record<StudioButtonVariant, string> = {
  primary:
    'bg-cta-primary-bg hover:bg-cta-primary-hover text-cta-primary-text font-bold border border-transparent',
  secondary:
    'bg-surface-control hover:bg-surface-hover text-text-primary border border-border-control',
  accent:
    'bg-accent-primary-muted hover:bg-surface-active text-accent-primary border border-accent-primary/40 font-semibold',
  ghost:
    'bg-transparent hover:bg-surface-hover text-text-secondary hover:text-text-strong border border-transparent',
  danger:
    'bg-status-danger-bg hover:opacity-90 text-status-danger-text border border-status-danger-border font-semibold',
};

const SIZE_CLASSES: Record<StudioButtonSize, string> = {
  xs: 'px-2 py-0.5 text-[10px]',
  sm: 'px-2.5 py-1 text-[11px]',
  md: 'px-3.5 py-1.5 text-xs',
};

export const StudioButton: React.FC<StudioButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className = '',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const NEXUS_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[#4169E1] hover:bg-[#3558C8] text-white font-semibold border border-[#4169E1]/80',
  secondary: 'bg-[#1F1F22] hover:bg-[#2A2A2E] text-[#F2F2F2] border border-[#414141]/60',
  accent: 'bg-[#4169E1]/20 hover:bg-[#4169E1]/30 text-[#93C5FD] border border-[#4169E1]/45 font-medium',
  ghost: 'bg-transparent hover:bg-white/10 text-[#BDBDBD] hover:text-white border border-transparent',
  danger: 'bg-[#E5484D]/20 hover:bg-[#E5484D]/30 text-[#FCA5A5] border border-[#E5484D]/45 font-medium',
};

const NEXUS_SIZES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px] rounded-[6px]',
  sm: 'h-7 px-2.5 text-xs rounded-[7px]',
  md: 'h-8 px-3.5 text-xs rounded-[8px]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className = '',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4169E1]/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${NEXUS_VARIANTS[variant]} ${NEXUS_SIZES[size]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);
