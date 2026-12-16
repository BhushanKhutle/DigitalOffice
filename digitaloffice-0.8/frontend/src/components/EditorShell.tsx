import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Full-screen chrome shared by Sheet, Writer and PDF. Works without login. */
export function EditorShell({ product, color, fileName, onFileNameChange, status, actions, toolbar, children }: {
  product: string;
  color: string;
  fileName?: string;
  onFileNameChange?: (name: string) => void;
  status?: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-[100dvh] min-h-0 flex-col bg-slate-100">
      <header className="no-print flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:h-14 sm:flex-nowrap sm:gap-3 sm:px-3 sm:py-0">
        <Link to="/" title="DigitalOffice home" className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
          DO
        </Link>
        <span className={`rounded-md px-2 py-1 text-xs font-semibold text-white ${color}`}>{product}</span>
        {onFileNameChange ? (
          <input
            value={fileName}
            onChange={(e) => onFileNameChange(e.target.value)}
            className="min-w-0 max-w-xs flex-1 rounded border border-transparent px-2 py-1 text-sm font-medium hover:border-slate-300 focus:border-indigo-500 focus:outline-none"
            aria-label="File name"
          />
        ) : (
          <span className="truncate text-sm font-medium">{fileName}</span>
        )}
        <span className="hidden min-w-0 truncate text-xs text-slate-400 lg:inline">{status}</span>
        <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          <Link to="/files" className="min-h-9 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">My Files</Link>
          {actions}
        </div>
      </header>
      {toolbar && <div className="no-print shrink-0 border-b border-slate-200 bg-white">{toolbar}</div>}
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
