import React from 'react';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variant?: 'ghost' | 'surface' | 'accent' | 'danger';
  size?: 'sm' | 'md';
  label?: string;
}

export const IconButton: React.FC<IconButtonProps> = ({
  active = false,
  variant = 'ghost',
  size = 'sm',
  label,
  className = '',
  children,
  ...rest
}) => {
  const sz = size === 'sm' ? 'w-7 h-7 rounded-[6px]' : 'w-8 h-8 rounded-[8px]';
  const style = active
    ? 'bg-[#4169E1] text-white shadow-[0_0_0_1px_rgba(65, 105, 225,0.4)]'
    : variant === 'surface'
      ? 'bg-[#1A1A1C] hover:bg-[#252528] text-[#BDBDBD] hover:text-[#F2F2F2] border border-[#414141]/45'
      : variant === 'accent'
        ? 'bg-[#4169E1]/20 hover:bg-[#4169E1]/35 text-[#4169E1] border border-[#4169E1]/40'
        : variant === 'danger'
          ? 'bg-transparent hover:bg-[#E5484D]/15 text-[#8A8A8A] hover:text-[#E5484D]'
          : 'bg-transparent hover:bg-white/8 text-[#BDBDBD] hover:text-[#F2F2F2]';

  return (
    <button
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4169E1]/60 disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${sz} ${style} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
