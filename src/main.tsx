import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app/App'
import { AuthProvider } from './core/auth/AuthContext'
import { LanguageProvider, preloadInitialLanguage } from './core/i18n/LanguageContext'
import { TenantProvider } from './core/tenant/TenantContext'
import { FeedbackProvider } from './core/feedback/FeedbackContext'
import { NotificationProvider } from './core/notifications/NotificationContext'
import { LabProposalProvider } from './features/laboratory/proposals/LabProposalContext'
import { DataAccessStatus } from './core/data/DataAccessStatus'
import { PrintPreviewHost } from './design-system/PrintPreviewHost'
import { AppErrorBoundary } from './core/errors/AppErrorBoundary'
import { installChunkRecovery, lazyPage } from './core/errors/chunkRecovery'
import { applyDocumentBrand } from './core/brand/brand'
import './styles/tokens.css'
import './styles/foundation.css'
import './styles/features.css'
import './styles/design-system.css'
import './styles/workspaces.css'
import './styles/print.css'
import './styles/responsive.css'

// LIRA (assistant panel + analysis engine) is not needed for first paint; load it
// after the shell so it stays out of the initial bundle.
const LiraAssistantLauncher = lazyPage(() => import('./features/lira/LiraAssistantLauncher'), 'LiraAssistantLauncher')
installChunkRecovery()
applyDocumentBrand()
// A returning English user gets the English chunk before the first paint.
preloadInitialLanguage().then(() => ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <AppErrorBoundary>
          <AuthProvider>
            <TenantProvider><FeedbackProvider><LabProposalProvider><NotificationProvider><><App /><Suspense fallback={null}><LiraAssistantLauncher/></Suspense><DataAccessStatus /><PrintPreviewHost /></></NotificationProvider></LabProposalProvider></FeedbackProvider></TenantProvider>
          </AuthProvider>
        </AppErrorBoundary>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>,
))
