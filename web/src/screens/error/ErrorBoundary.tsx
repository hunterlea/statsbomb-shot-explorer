import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorScreen } from './ErrorScreen'

/** Catches a crash anywhere in the app and shows the error page instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('app crashed', error, info.componentStack)
  }

  override render() {
    const { error } = this.state
    if (!error) return this.props.children
    const details = [error.name + ': ' + error.message, error.stack?.split('\n').slice(1, 6).join('\n')]
      .filter(Boolean)
      .join('\n')
    return <ErrorScreen title="Something went wrong" details={details} />
  }
}
