import React from 'react';

export type StudioBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface StudioBadgeProps {
  tone?: StudioBadgeTone;
  className?: string;
  children: React.ReactNode;
  title?: string;
}

const TONE_CLASSES: Record<StudioBadgeTone, string> = {
  neutral: 'bg-surface-pill border-border-default text-text-muted',
  info: 'bg-status-info-bg border-status-info-border text-accent-primary-text',
  success: 'bg-status-success-bg border-status-success-border text-status-success-text',
  warning: 'bg-status-warning-bg border-status-warning-border text-status-warning-text',
  danger: 'bg-status-danger-bg border-status-danger-border text-status-danger-text',
};

export const StudioBadge: React.FC<StudioBadgeProps> = ({
  tone = 'neutral',
  className = '',
  children,
  title,
}) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 px-1.5 py-0.5 leading-none rounded border text-[9px] font-semibold ${TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);
