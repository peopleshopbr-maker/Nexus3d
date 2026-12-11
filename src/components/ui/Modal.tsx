import React from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
  footer,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidth} mixar-glass rounded-[12px] overflow-hidden flex flex-col max-h-[88vh]`}>
        <div className="px-4 py-3 border-b border-[#414141]/45 flex items-center justify-between bg-[#0C0C0D]/75">
          <div>
            <h2 className="text-sm font-semibold text-[#F2F2F2]">{title}</h2>
            {subtitle && <p className="text-[11px] text-[#8A8A8A]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] inline-flex items-center justify-center text-[#8A8A8A] hover:text-[#F2F2F2] hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="px-4 py-2.5 border-t border-[#414141]/45 bg-[#0C0C0D]/75 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
