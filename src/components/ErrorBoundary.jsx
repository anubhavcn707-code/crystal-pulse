import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected application error occurred.'
    };
  }

  componentDidCatch() {
    // Intentionally avoid noisy console output in production
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="main-container">
          <section className="card" role="alert">
            <h1>Something went wrong</h1>
            <p className="muted-text">{this.state.errorMessage}</p>
            <button type="button" className="btn btn-primary" onClick={this.handleReset}>
              Try Again
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
