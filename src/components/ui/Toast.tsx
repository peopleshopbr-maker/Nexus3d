import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'warn' | 'error' | 'info';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  detail?: string;
}

export const ToastStack: React.FC<{ toasts: ToastItem[]; onDismiss: (id: string) => void }> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-9 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {toasts.map(toast => {
        const icon =
          toast.kind === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#4169E1] shrink-0" />
          ) : toast.kind === 'warn' ? (
            <AlertTriangle className="w-4 h-4 text-[#E0A93B] shrink-0" />
          ) : toast.kind === 'error' ? (
            <XCircle className="w-4 h-4 text-[#E5484D] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#BDBDBD] shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto mixar-glass rounded-[10px] p-3 flex items-start gap-2.5 text-xs"
          >
            {icon}
            <div className="flex-1 min-w-0">
              <div className="font-medium text-[#F2F2F2]">{toast.title}</div>
              {toast.detail && <div className="text-[11px] text-[#8A8A8A] mt-0.5 break-words">{toast.detail}</div>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[#8A8A8A] hover:text-[#F2F2F2] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
