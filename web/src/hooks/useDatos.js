// Hook para pedir datos a la API y volver a pedirlos solos cuando la base cambia.
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/services/api'

export function useDatos(fn, deps = []) {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cargar = useCallback(() => fn(), deps)

  useEffect(() => {
    let vivo = true
    const pedir = (inicial) => {
      if (inicial) setCargando(true)
      cargar()
        .then((d) => vivo && (setDatos(d), setError(null)))
        .catch((e) => vivo && setError(e.message))
        .finally(() => vivo && setCargando(false))
    }
    pedir(true)
    const desuscribir = api.suscribir(() => pedir(false))   // tiempo real
    return () => {
      vivo = false
      desuscribir()
    }
  }, [cargar])

  return { datos, cargando, error }
}
