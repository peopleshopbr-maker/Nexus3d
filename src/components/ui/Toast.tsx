import React from 'react';
import { useProjectStore } from '../../store/projectStore';

export type ToastKind = 'info' | 'success' | 'warn' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  kind?: ToastKind;
  title?: string;
  detail?: string;
  message?: string;
}

interface ToastStackProps {
  toasts?: ToastItem[];
  onDismiss?: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts: propToasts, onDismiss: propDismiss }) => {
  const storeToasts = useProjectStore(s => s.toasts ?? []);
  const dismissToast = useProjectStore(s => s.dismissToast);

  const items = propToasts ?? storeToasts;
  const handleDismiss = propDismiss ?? dismissToast;

  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {items.map((toast) => (
        <div
          key={toast.id}
          onClick={() => handleDismiss?.(toast.id)}
          className="pointer-events-auto cursor-pointer rounded-lg border border-white/10 bg-[#1C1C1E]/95 px-3.5 py-2.5 text-xs text-[#F2F2F2] shadow-xl backdrop-blur-md transition-all hover:border-white/20"
        >
          {toast.title && <div className="font-semibold text-white">{toast.title}</div>}
          {(toast.detail || toast.message) && (
            <div className="text-[#A1A1AA] mt-0.5">{toast.detail || toast.message}</div>
          )}
        </div>
      ))}
    </div>
  );
};
