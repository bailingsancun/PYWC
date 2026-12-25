import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QueryState } from './components'

describe('QueryState', () => {
  it('renders loading, empty and error states without hiding their meaning', () => {
    const { rerender } = render(<QueryState loading error={null} empty={false}><div>content</div></QueryState>)
    expect(screen.getByText('正在读取 V2 档案')).toBeInTheDocument()
    rerender(<QueryState loading={false} error={null} empty><div>content</div></QueryState>)
    expect(screen.getByText('没有找到匹配的条目')).toBeInTheDocument()
    rerender(<QueryState loading={false} error={new Error('network failed')} empty={false}><div>content</div></QueryState>)
    expect(screen.getByText('network failed')).toBeInTheDocument()
  })
})
