import React from 'react';
import { FullScreenMessage, primaryButton } from './FullScreenMessage';

/**
 * Catches a crash while drawing a page, and a page whose file could not be loaded: offline, or
 * because a newer version was deployed while this tab was open. A reload solves the last two.
 * Give it a `key` that changes with the route, so another page can still be opened.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <FullScreenMessage title="This page could not be shown.">
        <p className="text-sm text-outline">Everything you saved is safe. Check your connection and reload the page.</p>
        <button type="button" onClick={() => window.location.reload()} className={primaryButton}>Reload</button>
      </FullScreenMessage>
    );
  }
}
