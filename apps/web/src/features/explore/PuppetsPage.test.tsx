import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PuppetsPage } from './PuppetsPage'
import { PuppetArchiveLayout } from './PuppetArchiveLayout'

vi.mock('./api', () => ({
  useArchiveVisibility: () => 'public',
  useInfiniteEntities: () => {
    const items = [
      { id: '01900000-0000-7000-8000-000000000001', type: 'cultural_object', name: '武将影偶', summary: '十九世纪馆藏影偶。', visibility: 'public', reviewStatus: 'reviewed', media: [], dataGaps: ['traditionCode'] },
      { id: '01900000-0000-7000-8000-000000000002', type: 'cultural_object', name: '诙谐官员影偶', visibility: 'public', reviewStatus: 'reviewed', media: [], dataGaps: [] },
    ]
    return {
      data: { pages: [{ items, total: items.length, page: 1, pageSize: 50 }], pageParams: [1] },
      isLoading: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    }
  },
}))

function LocationProbe() {
  const location = useLocation()
  const state = location.state as { galleryScrollPosition?: number; returnTo?: string } | null
  return <div>{location.pathname}|{String(state?.returnTo)}|{String(state?.galleryScrollPosition)}</div>
}

function DialogProbe() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>关闭测试档案</button>
}

describe('PuppetsPage', () => {
  it('renders image-first archive links and preserves the filtered return location', async () => {
    const user = userEvent.setup()
    const scrollY = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(640)
    render(
      <MemoryRouter initialEntries={['/explore/puppets?q=武将']}>
        <Routes>
          <Route path="/explore/puppets" element={<PuppetsPage />} />
          <Route path="/archive/:entityId" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByRole('region', { name: '图鉴影像瀑布流' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: '查看档案：武将影偶' })
    await user.click(link)
    expect(screen.getByText('/archive/01900000-0000-7000-8000-000000000001|/explore/puppets?q=武将|640')).toBeInTheDocument()
    scrollY.mockRestore()
  })

  it('keeps the gallery DOM mounted while a detail route opens and closes', async () => {
    const user = userEvent.setup()
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    render(
      <MemoryRouter initialEntries={['/explore/puppets']}>
        <Routes>
          <Route element={<PuppetArchiveLayout />}>
            <Route path="/explore/puppets" />
            <Route path="/archive/:entityId" element={<DialogProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    const gallery = document.querySelector('.puppet-masonry')
    expect(gallery).toBeTruthy()
    await user.click(screen.getByRole('link', { name: '查看档案：武将影偶' }))
    expect(document.querySelector('.puppet-masonry')).toBe(gallery)
    await user.click(screen.getByRole('button', { name: '关闭测试档案' }))
    expect(document.querySelector('.puppet-masonry')).toBe(gallery)
    expect(scrollTo).toHaveBeenCalled()
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
    scrollTo.mockRestore()
  })
})
