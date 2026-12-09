import { Component, Fragment, type ReactNode } from "react";
import { ErrorState } from "@/ui/states";

type State = { error: Error | null; attempt: number };

/**
 * Per-page safety net: a render error replaces only that page with a retry
 * screen. Without it React unmounts the whole app and leaves a blank screen
 * the remote can't do anything with.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  render() {
    const { error, attempt } = this.state;
    if (error) {
      return (
        <ErrorState
          message={error.message}
          onRetry={() => this.setState({ error: null, attempt: attempt + 1 })}
        />
      );
    }
    // Remounting on retry gives the page fresh state.
    return <Fragment key={attempt}>{this.props.children}</Fragment>;
  }
}
