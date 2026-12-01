// =====================================================================
//  TemaContext · Modo oscuro / claro
//  Guarda la preferencia en el navegador y, la primera vez, respeta la
//  configuración del sistema operativo (prefers-color-scheme).
// =====================================================================
import { createContext, useContext, useEffect, useState } from 'react'

// Colores para los gráficos (ECharts no lee variables CSS por sí solo)
export const PALETAS = {
  oscuro: {
    texto: '#ededf3', tenue: '#a1a1b5', borde: '#ffffff24', grid: '#ffffff0d', fondo: '#09090f',
    tooltip: '#171722', tooltipBorde: '#ffffff1f',
    acento: '#8b5cf6', acentoClaro: '#a78bfa', acentoOscuro: '#6d28d9', acento2: '#22d3ee', acento2Oscuro: '#0e7490',
    ok: '#34d399', mal: '#f87171', aviso: '#fbbf24',
    calor: ['#171722', '#4c1d95', '#a78bfa'],
    divergente: ['#f87171', '#171722', '#a78bfa'], // correlación: −1 rojo · 0 neutro · +1 violeta
  },
  claro: {
    texto: '#15151f', tenue: '#5a5a6e', borde: '#0f0f1a26', grid: '#0f0f1a12', fondo: '#f5f5fa',
    tooltip: '#ffffff', tooltipBorde: '#0f0f1a1f',
    acento: '#7c3aed', acentoClaro: '#a78bfa', acentoOscuro: '#5b21b6', acento2: '#0891b2', acento2Oscuro: '#155e75',
    ok: '#059669', mal: '#dc2626', aviso: '#d97706',
    calor: ['#f5f3ff', '#c4b5fd', '#6d28d9'],
    divergente: ['#dc2626', '#f5f5fa', '#6d28d9'],
  },
}

const leerInicial = () => {
  try {
    const guardado = localStorage.getItem('tema')
    if (guardado === 'claro' || guardado === 'oscuro') return guardado
  } catch {
    /* el navegador no permite guardar: se usa la preferencia del sistema */
  }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'claro' : 'oscuro'
}

const Ctx = createContext({ tema: 'oscuro', c: PALETAS.oscuro, alternar: () => {} })
export const useTema = () => useContext(Ctx)

export function TemaProvider({ children }) {
  const [tema, setTema] = useState(leerInicial)

  useEffect(() => {
    document.documentElement.dataset.tema = tema
    try {
      localStorage.setItem('tema', tema)
    } catch {
      /* sin almacenamiento: el tema dura solo esta visita */
    }
  }, [tema])

  const alternar = () => setTema((t) => (t === 'oscuro' ? 'claro' : 'oscuro'))
  return <Ctx.Provider value={{ tema, c: PALETAS[tema], alternar }}>{children}</Ctx.Provider>
}
