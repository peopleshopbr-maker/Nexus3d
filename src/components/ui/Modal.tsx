import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface StudioModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  icon?: React.ReactNode;
  closeAriaLabel?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const StudioModal: React.FC<StudioModalProps> = ({
  open,
  onClose,
  title,
  icon,
  closeAriaLabel = 'Close modal',
  maxWidthClass = 'max-w-lg',
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-surface-backdrop flex items-center justify-center p-4"
    >
      <div
        className={`w-full ${maxWidthClass} bg-surface-elevated border border-border-modal rounded shadow-2xl overflow-hidden text-xs text-text-primary`}
      >
        <div className="px-4 py-3 bg-surface-header border-b border-border-panel flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-text-primary text-sm min-w-0">
            {icon}
            <span className="truncate">{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeAriaLabel}
            className="text-text-muted hover:text-text-strong rounded p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[75vh] overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-4 py-3 bg-surface-header border-t border-border-panel flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  maxWidth?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  footer,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-[#161617]/95 border border-[#414141]/70 rounded-xl shadow-2xl overflow-hidden text-xs text-[#F2F2F2]`}
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#121212] border-b border-[#414141]/50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-sm text-white truncate">{title}</div>
            {subtitle && <div className="text-[11px] text-[#8A8A8A] truncate mt-0.5">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1 rounded-md text-[#8A8A8A] hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 max-h-[75vh] overflow-y-auto custom-scrollbar">{children}</div>
        {footer && (
          <div className="px-4 py-3 bg-[#121212] border-t border-[#414141]/50 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
