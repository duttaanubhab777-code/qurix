import { Component } from "react";
import Button from "./Button.jsx";
import { AlertTriangleIcon, RefreshIcon } from "./Icons.jsx";

/**
 * Root & per-route React ErrorBoundary (§6.2).
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    if (typeof this.props.onError === "function") {
      this.props.onError(error, info);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onReset === "function") {
      this.props.onReset();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.title || "Something went wrong";
    const description =
      this.props.description ||
      "This screen ran into an unexpected error. Your saved work is safe — tap below to reload.";

    return (
      <div
        role="alert"
        className="mx-auto my-10 flex max-w-md flex-col items-center rounded-3xl border border-danger/30 bg-surface p-7 text-center text-fg shadow-sm"
      >
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/12 text-danger">
          <AlertTriangleIcon className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-extrabold text-brand">{title}</h2>
        <p className="mt-1.5 text-sm text-muted leading-relaxed">{description}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Button variant="primary" size="sm" icon={RefreshIcon} onClick={this.handleReset}>
            Try Again
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            Reload App
          </Button>
        </div>
      </div>
    );
  }
}
