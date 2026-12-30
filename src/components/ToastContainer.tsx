import React from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useStore } from '../lib/storeContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] no-print" aria-live="polite">
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-blush-400 shrink-0" />
          ) : toast.tone === 'error' ? (
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-ash-300 shrink-0" />
          );
        return (
          <div
            key={toast.id}
            className="bg-ash-900 text-white border border-ash-700 px-4 py-3 shadow-lg flex items-start gap-3 text-sm"
          >
            {icon}
            <p className="flex-1 leading-snug">{toast.text}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-ash-400 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
