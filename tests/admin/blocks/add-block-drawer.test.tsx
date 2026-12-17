// @vitest-environment jsdom
import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let isOpen = true
const closeModal = vi.fn()

vi.mock('@payloadcms/ui', () => ({
  useModal: () => ({ closeModal, modalState: { drawer: { isOpen } } }),
  Drawer: ({
    children,
    className,
    headerActions,
  }: {
    children: React.ReactNode
    className: string
    headerActions: { label: string; disabled?: boolean; onClick: () => void }[]
  }) => (
    <div className={className}>
      {headerActions.map((a) => (
        <button key={a.label} disabled={a.disabled} onClick={a.onClick}>
          insert
        </button>
      ))}
      {children}
    </div>
  ),
  BlockSelector: ({ onSelect }: { onSelect: (slug: string) => void }) => (
    <button onClick={() => onSelect('hero')}>hero</button>
  ),
}))
vi.mock('../../../src/i18n/useBetterEditorT', async () => {
  const { en } = await import('../../../src/i18n/en')
  return { useBetterEditorT: () => en }
})

const { AddBlockDrawer } = await import('../../../src/admin/blocks/AddBlockDrawer')
const { PendingBlockProvider, usePendingBlock } = await import(
  '../../../src/state/usePendingBlock'
)

let pending: unknown
const Probe = () => {
  pending = usePendingBlock().pendingBlock
  return null
}
const addRow = vi.fn()
const ui = () => (
  <PendingBlockProvider>
    <Probe />
    <AddBlockDrawer slug="drawer" blocks={[]} addRow={addRow} addRowIndex={2} targetId="a" position="above" />
  </PendingBlockProvider>
)

beforeEach(() => {
  isOpen = true
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('AddBlockDrawer', () => {
  it('reports the selected block without adding it, until the drawer closes', () => {
    const { rerender } = render(ui())
    expect(pending).toBeNull()

    fireEvent.click(screen.getByText('hero'))
    expect(pending).toEqual({ blockType: 'hero', targetId: 'a', position: 'above' })
    expect(addRow).not.toHaveBeenCalled()

    isOpen = false
    act(() => rerender(ui()))
    expect(pending).toBeNull()
  })

  it('closes on a click next to it, without triggering what is there', () => {
    const onClick = vi.fn()
    render(
      <>
        <button onClick={onClick}>outside</button>
        {ui()}
      </>,
    )
    fireEvent.click(screen.getByText('hero'))
    expect(closeModal).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('outside'))
    expect(closeModal).toHaveBeenCalledWith('drawer')
    expect(onClick).not.toHaveBeenCalled()
  })

  it('adds the selected block and closes', () => {
    render(ui())
    fireEvent.click(screen.getByText('hero'))
    fireEvent.click(screen.getByText('insert'))
    expect(addRow).toHaveBeenCalledWith(2, 'hero')
    expect(closeModal).toHaveBeenCalledWith('drawer')
  })
})
