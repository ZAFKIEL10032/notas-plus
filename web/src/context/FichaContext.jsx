// Permite abrir la ficha de un alumno desde cualquier lugar:
//   const { abrirFicha } = useFicha();  abrirFicha('MAT-000001')
// La ficha (con su gráfico) se descarga recién la primera vez que se abre.
import { createContext, lazy, Suspense, useContext, useState } from 'react'

const FichaAlumno = lazy(() => import('@/components/FichaAlumno'))
const Ctx = createContext({ abrirFicha: () => {} })
export const useFicha = () => useContext(Ctx)

export function FichaProvider({ children }) {
  const [matricula, setMatricula] = useState(null)
  const [usada, setUsada] = useState(false)
  const abrirFicha = (m) => {
    setUsada(true)
    setMatricula(m)
  }
  return (
    <Ctx.Provider value={{ abrirFicha }}>
      {children}
      {usada && (
        <Suspense fallback={null}>
          <FichaAlumno matricula={matricula} onCerrar={() => setMatricula(null)} />
        </Suspense>
      )}
    </Ctx.Provider>
  )
}
