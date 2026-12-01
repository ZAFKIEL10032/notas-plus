import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './components/Toast'
import ErrorBoundary from './components/ErrorBoundary'
import { AuthProvider } from './context/AuthContext'
import { TemaProvider } from './context/TemaContext'
import { FichaProvider } from './context/FichaContext'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": si el sistema pide menos movimiento, las animaciones se reducen */}
    <MotionConfig reducedMotion="user">
      <TemaProvider>
        <AuthProvider>
          <BrowserRouter>
            <ToastProvider>
              <ErrorBoundary>
                <FichaProvider>
                  <App />
                </FichaProvider>
              </ErrorBoundary>
            </ToastProvider>
          </BrowserRouter>
        </AuthProvider>
      </TemaProvider>
    </MotionConfig>
  </StrictMode>,
)
