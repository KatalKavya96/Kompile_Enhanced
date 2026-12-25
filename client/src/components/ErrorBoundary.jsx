import { Component } from "react";

// React removes the whole page when a component throws while rendering. This
// catches it, so one broken page shows a message instead of a blank screen.
// Opening another page (a new path) clears the error.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.path !== this.props.path) this.setState({ failed: false });
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
        <h1 className="text-2xl font-bold">Something went wrong on this page</h1>
        <p className="text-muted-foreground">Your progress is saved. Reload, or go back to the home page.</p>
        <div className="flex gap-3">
          <button onClick={() => window.location.reload()} className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary-hover">
            Reload
          </button>
          <a href="/" className="rounded-lg border border-input px-4 py-2 hover:border-brand">Home</a>
        </div>
      </main>
    );
  }
}
