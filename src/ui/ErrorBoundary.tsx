// The root error boundary (ticket 76, D103). A render error would otherwise unmount the whole page and leave it blank; the
// usual cause is a tab opened before a deploy asking for a code chunk that is gone. It shows a short message and Reload.
import { Component, type ReactNode } from 'react'
import { PRIMARY } from './buttons'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (this.state.error === null) return this.props.children
    return (
      <main data-testid="page-error" role="alert" className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-lg font-semibold text-neutral-100">Something went wrong</h1>
        <p className="text-sm text-neutral-400">
          The page could not be drawn. If AlgoVisualizer was just updated, reloading picks up the new version.
        </p>
        <p className="max-w-full truncate font-mono text-xs text-neutral-500" title={this.state.error.message}>
          {this.state.error.message}
        </p>
        <button type="button" data-testid="page-reload" onClick={() => window.location.reload()} className={`${PRIMARY} h-9`}>
          Reload
        </button>
      </main>
    )
  }
}
