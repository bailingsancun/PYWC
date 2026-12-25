import { render, screen, waitFor } from '@testing-library/react'
import { Route, Routes, MemoryRouter } from 'react-router-dom'
import { vi, it, expect } from 'vitest'
import { AuthProvider } from './auth/AuthContext'
import { RequireAuth } from './router'

it('redirects anonymous users to login with an internal redirect', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })))
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/account']}>
        <Routes>
          <Route element={<RequireAuth />}><Route path="/account" element={<div>private account</div>} /></Route>
          <Route path="/auth" element={<div>login route</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  await waitFor(() => expect(screen.getByText('login route')).toBeInTheDocument())
  expect(screen.queryByText('private account')).not.toBeInTheDocument()
})
