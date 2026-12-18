import * as React from "react"

type ErrorBoundaryProps = {
  fallback: (error: unknown, retry: () => void) => React.ReactNode
  children: React.ReactNode
}

type ErrorBoundaryState = {
  failure: { error: unknown } | null
}

class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { failure: null }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { failure: { error } }
  }

  retry = () => {
    this.setState({ failure: null })
  }

  render() {
    const { failure } = this.state
    return failure
      ? this.props.fallback(failure.error, this.retry)
      : this.props.children
  }
}

export { ErrorBoundary }
