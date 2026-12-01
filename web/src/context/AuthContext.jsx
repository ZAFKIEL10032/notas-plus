// =====================================================================
//  AuthContext · Sesión del docente (Supabase Auth)
//  Cualquier componente puede preguntar: ¿hay sesión? ¿puede editar?
//  En MODO DEMO no hay base real, así que se puede editar sin iniciar sesión.
// =====================================================================
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, MODO_DEMO } from '@/lib/supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

// Mensajes de Supabase Auth traducidos
const traducir = (msg = '') => {
  if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.'
  if (/email not confirmed/i.test(msg)) return 'Esta cuenta todavía no confirmó su correo.'
  if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Espera un momento y vuelve a probar.'
  return msg
}

export function AuthProvider({ children }) {
  const [sesion, setSesion] = useState(null)
  const [cargando, setCargando] = useState(!MODO_DEMO)

  useEffect(() => {
    if (MODO_DEMO) return
    // 1) ¿Ya había una sesión guardada en el navegador?
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session)
      setCargando(false)
    })
    // 2) Escuchar cuando alguien inicia o cierra sesión
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const iniciarSesion = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(traducir(error.message))
  }

  const cerrarSesion = () => supabase.auth.signOut()

  const valor = {
    modoDemo: MODO_DEMO,
    cargando,
    usuario: MODO_DEMO ? { email: 'docente@demo' } : sesion?.user ?? null,
    puedeEditar: MODO_DEMO || !!sesion,
    iniciarSesion,
    cerrarSesion,
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
