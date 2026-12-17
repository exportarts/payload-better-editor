// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

let oneModalIsOpen = false
const closeAllModals = vi.fn()
vi.mock('@payloadcms/ui', () => ({
  useAllFormFields: () => [{ 'content.0.id': { value: 'a' } }],
  useForm: () => ({ dispatchFields: vi.fn() }),
  useModal: () => ({ closeAllModals, oneModalIsOpen }),
}))
vi.mock('../../src/state/useEditorHistory', () => ({ useEditorHistory: () => ({ commit: vi.fn() }) }))

const { useBlockActionMessages } = await import('../../src/hooks/useBlockActionMessages')

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('useBlockActionMessages', () => {
  it.each([false, true])('clicking a block, drawer open: %s', (open) => {
    oneModalIsOpen = open
    const setSelectedBlockPath = vi.fn()
    const { result } = renderHook(() =>
      useBlockActionMessages({ selectedBlockPath: null, setSelectedBlockPath }),
    )
    act(() => result.current.handleMessage({ type: 'focus-block', id: 'a' }))
    expect(closeAllModals).toHaveBeenCalledTimes(open ? 1 : 0)
    expect(setSelectedBlockPath).toHaveBeenCalledTimes(open ? 0 : 1)
  })

  it.each(['above', 'below'] as const)('asks for a new block %s the clicked one', (position) => {
    oneModalIsOpen = false
    const setSelectedBlockPath = vi.fn()
    const { result } = renderHook(() =>
      useBlockActionMessages({ selectedBlockPath: null, setSelectedBlockPath }),
    )
    act(() =>
      result.current.handleMessage({ type: 'block-action', id: 'a', action: `add-${position}` }),
    )
    expect(setSelectedBlockPath).toHaveBeenCalledWith('content.0')
    expect(result.current.addRequest).toBe(position)
    act(() => result.current.clearAddRequest())
    expect(result.current.addRequest).toBeNull()
  })
})
