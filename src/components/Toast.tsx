import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div
      className="no-print fixed right-5 bottom-5 z-50 max-w-sm animate-toast"
      role="status"
      aria-live="polite"
    >
      <div
        className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
          isError
            ? 'border-red-200 bg-red-50 text-red-800'
            : 'border-slate-800 bg-slate-900 text-white'
        }`}
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <span className="leading-snug">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          className={`ml-1 rounded p-0.5 transition-colors ${
            isError
              ? 'text-red-500 hover:bg-red-100'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
          aria-label="Dismiss notification"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
