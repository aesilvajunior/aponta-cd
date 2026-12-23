import React from "react";
import { reportError } from "./lib/errorReporter";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "", showDetails: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Erro desconhecido." };
  }

  componentDidCatch(error, info) {
    console.error("Erro não tratado no Aponta CD:", error, info);
    reportError(error, {
      type: "react.boundary",
      componentStack: String(info?.componentStack || "").slice(0, 1500),
    });
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: "", showDetails: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="err-boundary-wrap" role="alert">
          <div className="card err-boundary-card">
            <div className="err-boundary-badge">Interrupção inesperada</div>
            <h2 className="err-boundary-title">Esta tela encontrou um erro</h2>
            <p className="err-boundary-desc">
              Seus dados já enviados permanecem salvos. Você pode tentar recuperar a tela agora ou
              recarregar o aplicativo.
            </p>

            <div className="err-boundary-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={this.handleRecover}>
                Tentar novamente
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.location.reload()}
              >
                Recarregar aplicativo
              </button>
            </div>

            <button
              type="button"
              className="err-boundary-toggle"
              onClick={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
            >
              {this.state.showDetails ? "Ocultar detalhes técnicos" : "Ver detalhes técnicos"}
            </button>

            {this.state.showDetails && (
              <pre className="err-boundary-pre">{this.state.message}</pre>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
