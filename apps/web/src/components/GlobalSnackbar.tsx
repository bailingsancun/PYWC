import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'

type Severity = 'success' | 'info' | 'warning' | 'error'
type SnackbarContextValue = { showMessage: (message: string, severity?: Severity) => void }

const SnackbarContext = createContext<SnackbarContextValue | null>(null)

export function GlobalSnackbarProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const [severity, setSeverity] = useState<Severity>('info')
  const showMessage = useCallback((nextMessage: string, nextSeverity: Severity = 'info') => {
    setMessage(nextMessage)
    setSeverity(nextSeverity)
  }, [])
  const value = useMemo(() => ({ showMessage }), [showMessage])
  return (
    <SnackbarContext.Provider value={value}>
      {children}
      <Snackbar className="global-snackbar" open={Boolean(message)} autoHideDuration={4200} onClose={() => setMessage('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert className="global-snackbar__alert" severity={severity} variant="filled" closeText="关闭" onClose={() => setMessage('')}>{message}</Alert>
      </Snackbar>
    </SnackbarContext.Provider>
  )
}

export function useGlobalSnackbar() {
  const value = useContext(SnackbarContext)
  if (!value) throw new Error('useGlobalSnackbar must be used within GlobalSnackbarProvider')
  return value
}
