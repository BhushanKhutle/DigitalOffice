import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';
import { Button, inputCls } from './ui';

/**
 * Accessible modal dialog: role="dialog", aria-modal, labelled by its title, Escape closes,
 * focus moves into the dialog and returns to the previously focused element on close, Tab stays inside.
 */
export function Dialog({ open, title, onClose, children, footer, size = 'md', dismissible = true }: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** false = no close on Escape / backdrop (e.g. while saving). */
  dismissible?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Keep the latest onClose without re-running the focus effect (callers often pass a new function each render;
  // re-running would move focus/caret while the user types).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const el = panel.current;
    // focus the first field, else the first button, else the panel
    const first = el?.querySelector<HTMLElement>('input, select, textarea') ?? el?.querySelector<HTMLElement>('button:not([data-dialog-close])');
    (first ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && el) {
        const items = Array.from(el.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ));
        if (!items.length) return;
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstItem) { e.preventDefault(); lastItem.focus(); }
        else if (!e.shiftKey && document.activeElement === lastItem) { e.preventDefault(); firstItem.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, dismissible]);

  if (!open) return null;
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible) onClose(); }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${width} flex-col rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">{title}</h2>
          {dismissible && (
            <button type="button" data-dialog-close onClick={onClose} aria-label="Close"
              className="-m-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
              <Icon name="close" className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * confirm() / prompt() replacements: `const { confirm, prompt } = useDialogs();`
 *   if (await confirm({ title: 'Cancel invoice?', message: '...', confirmLabel: 'Cancel invoice', danger: true })) ...
 *   const reason = await prompt({ title: 'Override reason', minLength: 5 });   // string or null
 * ------------------------------------------------------------------------------------------------ */

interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface PromptOptions extends ConfirmOptions {
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  /** Minimum trimmed length; the OK button stays disabled until met. */
  minLength?: number;
  maxLength?: number;
  multiline?: boolean;
}

type Request =
  | { kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: 'prompt'; opts: PromptOptions; resolve: (v: string | null) => void };

const DialogsContext = createContext<{
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  prompt: (o: PromptOptions) => Promise<string | null>;
} | null>(null);

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<Request | null>(null);
  const [value, setValue] = useState('');

  const confirm = useCallback((opts: ConfirmOptions) => new Promise<boolean>((resolve) => setReq({ kind: 'confirm', opts, resolve })), []);
  const prompt = useCallback((opts: PromptOptions) => new Promise<string | null>((resolve) => {
    setValue(opts.defaultValue ?? '');
    setReq({ kind: 'prompt', opts, resolve });
  }), []);

  const close = useCallback((ok: boolean) => {
    if (req?.kind === 'confirm') req.resolve(ok);
    if (req?.kind === 'prompt') req.resolve(ok ? value.trim() : null);
    setReq(null);
  }, [req, value]);
  const cancel = useCallback(() => close(false), [close]);

  const tooShort = req?.kind === 'prompt' && value.trim().length < (req.opts.minLength ?? 1);

  return (
    <DialogsContext.Provider value={{ confirm, prompt }}>
      {children}
      {req && (
        <Dialog
          open
          size="sm"
          title={req.opts.title}
          onClose={cancel}
          footer={
            <>
              <Button variant="secondary" onClick={cancel}>{req.opts.cancelLabel ?? 'Cancel'}</Button>
              <Button variant={req.opts.danger ? 'danger' : 'primary'} disabled={tooShort} onClick={() => close(true)}>
                {req.opts.confirmLabel ?? 'OK'}
              </Button>
            </>
          }
        >
          {req.opts.message && <div className="text-sm text-slate-600">{req.opts.message}</div>}
          {req.kind === 'prompt' && (
            <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (!tooShort) close(true); }}>
              <label className="block">
                {req.opts.label && <span className="mb-1 block text-xs font-medium text-slate-600">{req.opts.label}</span>}
                {req.opts.multiline ? (
                  <textarea className={inputCls} rows={3} value={value} maxLength={req.opts.maxLength ?? 500}
                    placeholder={req.opts.placeholder} onChange={(e) => setValue(e.target.value)} />
                ) : (
                  <input className={inputCls} value={value} maxLength={req.opts.maxLength ?? 500}
                    placeholder={req.opts.placeholder} onChange={(e) => setValue(e.target.value)} />
                )}
              </label>
              {(req.opts.minLength ?? 0) > 1 && (
                <p className={`mt-1 text-xs ${tooShort ? 'text-slate-400' : 'text-emerald-600'}`}>
                  At least {req.opts.minLength} characters.
                </p>
              )}
            </form>
          )}
        </Dialog>
      )}
    </DialogsContext.Provider>
  );
}

export function useDialogs() {
  const ctx = useContext(DialogsContext);
  if (!ctx) throw new Error('useDialogs must be used inside DialogsProvider');
  return ctx;
}

