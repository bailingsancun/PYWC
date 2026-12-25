import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { AppearanceProvider } from './appearance/AppearanceContext'
import { MagneticCursorProvider } from './appearance/MagneticCursor'
import { AuthProvider } from './auth/AuthContext'
import { GlobalSnackbarProvider } from './components/GlobalSnackbar'
import { router } from './router'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppearanceProvider>
          <GlobalSnackbarProvider>
            <MagneticCursorProvider>
              <RouterProvider router={router} />
            </MagneticCursorProvider>
          </GlobalSnackbarProvider>
        </AppearanceProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
