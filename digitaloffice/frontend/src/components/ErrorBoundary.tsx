import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Catches rendering errors in a page so one broken screen shows a message instead of a blank app.
 * Give it key={location.pathname} so navigating to another page clears the error.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-xl p-8">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6">
          <h2 className="text-lg font-semibold text-rose-800">Something went wrong on this page</h2>
          <p className="mt-2 text-sm text-rose-700">
            Your data is safe. Try again, or go to another page from the menu. If this keeps happening, send the
            message below to support.
          </p>
          <pre className="mt-4 overflow-auto rounded bg-white p-3 text-xs text-slate-700">{this.state.error.message}</pre>
          <button
            className="mt-4 rounded-md bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
}
