import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { name: string; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Erro inesperado no painel' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 m-2 rounded-[10px] bg-[#161617] border border-[#E5484D]/45 text-xs space-y-2">
          <div className="flex items-center gap-2 text-[#E5484D] font-semibold">
            <AlertTriangle className="w-4 h-4" />
            <span>Erro no painel: {this.props.name}</span>
          </div>
          <p className="text-[#BDBDBD] font-mono text-[11px] break-words">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#222224] hover:bg-[#2c2c2f] text-[#F2F2F2] text-[11px] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Recarregar painel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
