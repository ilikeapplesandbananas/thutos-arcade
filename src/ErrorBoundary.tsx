import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  fallbackTitle?: string
  fallbackText?: string
  onReset?: () => void
  resetLabel?: string
}

type State = {
  hasError: boolean
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Arcade UI Error]', error, info.componentStack)
  }

  private handleReset = () => {
    this.setState({ hasError: false })
    if (this.props.onReset) {
      this.props.onReset()
    } else {
      window.location.reload()
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const title = this.props.fallbackTitle ?? 'Something went wrong'
    const text = this.props.fallbackText ?? 'An unexpected error interrupted this screen. You can recover safely without losing saved high scores.'
    const label = this.props.resetLabel ?? (this.props.onReset ? 'Back to arcade' : 'Reload page')

    return (
      <div className="mx-auto my-12 w-[min(30rem,calc(100%-2rem))] rounded-3xl border border-line bg-white p-6 text-center text-ink shadow-sm sm:p-8">
        <p className="font-mono text-xs font-bold uppercase tracking-[.12em] text-[#5045b5]">Recovery mode</p>
        <h2 className="mt-2 font-display text-2xl font-bold tracking-[-.04em]">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
        <button
          type="button"
          onClick={this.handleReset}
          className="mt-5 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#33315d]"
        >
          {label}
        </button>
      </div>
    )
  }
}
