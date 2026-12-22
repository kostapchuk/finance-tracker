import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './index.css'
import { App } from './app/App'
import { isCloudBackupCallback } from './features/settings/cloudBackup/callback'
import { initAnalytics } from './utils/analytics'

createRoot(document.querySelector('#root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)

// OAuth callbacks can contain a short-lived authorization code in the URL.
if (!isCloudBackupCallback(new URL(location.href))) {
  void initAnalytics()
}
