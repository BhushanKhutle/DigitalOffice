import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';

/**
 * Short, auto-dismissing notifications for successful actions ("Payment saved").
 * Errors that need attention stay as <Alert> on the page.
 *   const toast = useToast();  toast.success('Invoice saved');
 */
type Kind = 'success' | 'error' | 'info';
interface Item { id: number; kind: Kind; text: string }

const ToastContext = createContext<{ success: (t: string) => void; error: (t: string) => void; info: (t: string) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((i) => i.id !== id)), []);
  const push = useCallback((kind: Kind, text: string) => {
    const id = next.current++;
    setItems((l) => [...l.slice(-3), { id, kind, text }]); // keep at most 4
    window.setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
  }, [dismiss]);

  const api = {
    success: useCallback((t: string) => push('success', t), [push]),
    error: useCallback((t: string) => push('error', t), [push]),
    info: useCallback((t: string) => push('info', t), [push]),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end"
        role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-lg border px-4 py-3 text-sm shadow-lg ${
              t.kind === 'success' ? 'border-emerald-200 bg-white text-emerald-800'
                : t.kind === 'error' ? 'border-rose-200 bg-white text-rose-700' : 'border-slate-200 bg-white text-slate-700'}`}>
            <Icon name={t.kind === 'success' ? 'check' : t.kind === 'error' ? 'alert' : 'info'} className="mt-0.5 h-4 w-4" />
            <span className="min-w-0 flex-1">{t.text}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-slate-400 hover:text-slate-600">
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

