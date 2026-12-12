import React from 'react';

export interface StudioPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'popover' | 'card';
}

const PANEL_CLASSES = {
  glass: 'studio-glass rounded-2xl',
  popover: 'studio-glass-popover rounded-2xl',
  card: 'studio-surface-card rounded',
};

export const StudioPanel: React.FC<StudioPanelProps> = ({
  variant = 'card',
  className = '',
  children,
  ...rest
}) => (
  <div className={`${PANEL_CLASSES[variant]} ${className}`} {...rest}>
    {children}
  </div>
);
