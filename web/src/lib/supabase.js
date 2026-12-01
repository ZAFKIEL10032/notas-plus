// Conexión con Supabase. Si no hay claves en .env.local, la app funciona en MODO DEMO.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const MODO_DEMO = !url || !key
export const supabase = MODO_DEMO ? null : createClient(url, key)
