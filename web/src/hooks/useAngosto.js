// true cuando la pantalla es angosta (celular), y se actualiza si cambia el tamaño
import { useEffect, useState } from 'react'

export function useAngosto(px = 640) {
  const consulta = `(max-width: ${px}px)`
  const [angosto, setAngosto] = useState(() => window.matchMedia(consulta).matches)
  useEffect(() => {
    const mq = window.matchMedia(consulta)
    const cambiar = () => setAngosto(mq.matches)
    mq.addEventListener('change', cambiar)
    return () => mq.removeEventListener('change', cambiar)
  }, [consulta])
  return angosto
}
