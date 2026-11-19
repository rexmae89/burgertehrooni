import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import { StoreProvider } from './context/StoreContext.jsx'
import AdminPanel from './components/AdminPanel.jsx'

const backToSite = () => {
  window.location.assign('/')
}

ReactDOM.createRoot(document.getElementById('admin-root')).render(
  <React.StrictMode>
    <StoreProvider>
      <AdminPanel onExitAdmin={backToSite} />
    </StoreProvider>
  </React.StrictMode>,
)
