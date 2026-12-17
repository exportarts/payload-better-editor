// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { InsertPosition } from '../../src/preview/protocol'

const openModal = vi.fn()
vi.mock('@payloadcms/ui', () => ({ useModal: () => ({ openModal }) }))

const { useAddBlockDrawer } = await import('../../src/hooks/useAddBlockDrawer')

afterEach(cleanup)

it('opens the drawer once per request and keeps its position', async () => {
  const onRequestHandled = vi.fn()
  const { result, rerender } = renderHook(
    ({ request }: { request: InsertPosition | null }) =>
      useAddBlockDrawer({
        drawerSlug: 'drawer',
        request,
        onRequestHandled,
        selectedBlockPath: 'content.0',
      }),
    { initialProps: { request: 'above' as InsertPosition | null } },
  )
  const nextFrame = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())))
  await nextFrame()
  expect(openModal).toHaveBeenCalledWith('drawer')
  expect(onRequestHandled).toHaveBeenCalledOnce()

  rerender({ request: null })
  await nextFrame()
  expect(openModal).toHaveBeenCalledOnce()
  expect(result.current).toBe('above')
})
