import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import '@fontsource/tiro-devanagari-hindi/400.css'
import '@fontsource/marcellus/latin-400.css'
import '@fontsource-variable/anek-devanagari/wght.css'
import './index.css'
import App from './App'
import { AppProvider } from './lib/app'

const client = new QueryClient({ defaultOptions: { queries: { retry: (n, e) => n < 2 && !(e.response?.status < 500), refetchOnWindowFocus: false, staleTime: 15_000 } } })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <AppProvider><App /></AppProvider>
        <Toaster position="top-center" toastOptions={{ duration: 5000, style: { background: 'var(--color-ink)', color: 'var(--color-moon)', border: '1px solid var(--color-line)' } }} />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
