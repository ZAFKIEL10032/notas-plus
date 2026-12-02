import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import { Skeleton } from './components/ui'

// Carga diferida: cada página se descarga recién cuando el usuario entra a ella
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Alumnos = lazy(() => import('./pages/Alumnos'))
const Evaluaciones = lazy(() => import('./pages/Evaluaciones'))
const Catalogo = lazy(() => import('./pages/Catalogo'))
const Modelo = lazy(() => import('./pages/Modelo'))
const Analisis = lazy(() => import('./pages/Analisis'))
const Prediccion = lazy(() => import('./pages/Prediccion'))
const LabSQL = lazy(() => import('./pages/LabSQL'))
const Login = lazy(() => import('./pages/Login'))

const Cargando = () => (
  <div className="flex flex-col gap-4">
    <Skeleton className="h-10 w-64" />
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
    </div>
    <Skeleton className="h-80" />
  </div>
)

const conCarga = (Pagina) => (
  <Suspense fallback={<Cargando />}>
    <Pagina />
  </Suspense>
)

export default function App() {
  return (
    <Routes>
      <Route path="login" element={conCarga(Login)} />
      <Route element={<Layout />}>
        <Route index element={conCarga(Dashboard)} />
        <Route path="alumnos" element={conCarga(Alumnos)} />
        <Route path="evaluaciones" element={conCarga(Evaluaciones)} />
        <Route path="catalogo" element={conCarga(Catalogo)} />
        <Route path="modelo" element={conCarga(Modelo)} />
        {/* rutas del modelo anterior: siguen funcionando si alguien guardó el enlace */}
        <Route path="estudiantes" element={<Navigate to="/alumnos" replace />} />
        <Route path="notas" element={<Navigate to="/evaluaciones" replace />} />
        <Route path="analisis" element={conCarga(Analisis)} />
        <Route path="prediccion" element={conCarga(Prediccion)} />
        <Route path="sql" element={conCarga(LabSQL)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
