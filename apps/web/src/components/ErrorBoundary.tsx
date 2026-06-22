import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches render-time failures (e.g. an invalid MRZ character thrown by
 * charValue() in run.ts) and renders a branded console error card instead of
 * a blank white screen. The check-digit recompute logic is intentionally left
 * untouched — this only changes how a thrown error surfaces to the operator.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Surface in the console for the operator / debugging; no PII is logged.
    // eslint-disable-next-line no-console
    console.error('[ID-Verify] render fault:', error, info.componentStack);
  }

  private handleReset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="errwrap" role="alert">
        <div className="panel errcard">
          <div className="panel-head">
            <h2>Render Fault · Pipeline View Halted</h2>
            <span className="sub">client-side · no data written</span>
          </div>
          <div className="errbody">
            <div className="verdict bad">
              <span className="verdict-dot" />
              FAULT — the console caught an exception while rendering the run
            </div>
            <p className="err-detail">
              A value in the committed run could not be rendered. The extraction
              pipeline and the MRZ check-digit recompute were not affected — this
              is a view-layer guard, shown instead of a blank screen.
            </p>
            <pre className="err-trace">{error.message}</pre>
            <button type="button" className="err-retry" onClick={this.handleReset}>
              Retry render
            </button>
          </div>
        </div>
      </div>
    );
  }
}
