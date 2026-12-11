import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4169E1]/60 disabled:opacity-40 disabled:pointer-events-none select-none cursor-pointer';

  const sizes = {
    xs: 'h-6 px-2 text-[11px] rounded-[6px]',
    sm: 'h-8 px-3 text-xs rounded-[6px]',
    md: 'h-9 px-4 text-[13px] rounded-[10px]',
  };

  const variants = {
    primary: 'bg-[#4169E1] hover:bg-[#57ab6e] text-white shadow-[0_2px_10px_rgba(65, 105, 225,0.28)]',
    secondary:
      'bg-[#1C1C1E] hover:bg-[#262629] text-[#F2F2F2] border border-[#414141]/60 hover:border-[#5A5A5A]',
    ghost: 'bg-transparent hover:bg-white/6 text-[#BDBDBD] hover:text-[#F2F2F2]',
    danger: 'bg-[#E5484D]/15 hover:bg-[#E5484D]/25 text-[#E5484D] border border-[#E5484D]/40',
  };

  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
};
