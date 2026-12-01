// Si un componente falla, muestra el error en pantalla en vez de dejar la página en blanco
import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="relative z-10 mx-auto mt-24 max-w-xl rounded-2xl border border-mal/30 bg-panel p-6">
        <h1 className="text-lg font-semibold text-mal">Algo falló al mostrar esta página</h1>
        <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-black/40 p-3 text-xs text-texto/80">{String(this.state.error?.message || this.state.error)}</pre>
        <button onClick={() => location.reload()} className="mt-4 rounded-xl bg-acento px-4 py-2 text-sm text-white cursor-pointer">
          Recargar
        </button>
      </div>
    )
  }
}
