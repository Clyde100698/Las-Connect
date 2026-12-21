import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { FeedbackProvider } from './components/feedback'
import { AuthProvider } from './features/auth/AuthProvider'
import { SetupPage } from './features/auth/SetupPage'
import './index.css'
import { isPermissionError } from './lib/errors'
import './lib/install'
import { isConfigured } from './lib/supabase'
import { router } from './routes/router'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // "always": while offline, queries fail fast and show a Retry state instead of loading forever.
      networkMode: 'always',
      refetchOnReconnect: true,
      staleTime: 15_000,
      retry: (failures, error) => navigator.onLine && failures < 2 && !isPermissionError(error),
    },
    mutations: { networkMode: 'always' },
  },
})

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    {isConfigured ? (
      <QueryClientProvider client={queryClient}>
        <FeedbackProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </FeedbackProvider>
      </QueryClientProvider>
    ) : (
      <SetupPage />
    )}
  </StrictMode>,
)
