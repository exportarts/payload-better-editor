'use client'

import { useEffect, useState } from 'react'
import { useModal } from '@payloadcms/ui'
import type { InsertPosition } from '../preview/protocol.js'

export type UseAddBlockDrawerArgs = {
  drawerSlug: string
  /** Set to open the drawer, for a new block above or below the selected one. */
  request: InsertPosition | null
  onRequestHandled: () => void
  /** Drawer should only open when a block is currently selected. */
  selectedBlockPath: string | null
}

/**
 * Opens the drawer on request and returns the position it was opened for.
 * Deferred to the next paint so the drawer is mounted before we open it (the
 * sidebar may have just switched to the Blocks tab). The request is cleared
 * once handled, so mounting the tab again doesn't reopen the drawer.
 */
export const useAddBlockDrawer = ({
  drawerSlug,
  request,
  onRequestHandled,
  selectedBlockPath,
}: UseAddBlockDrawerArgs): InsertPosition => {
  const { openModal } = useModal()
  const [position, setPosition] = useState<InsertPosition>('below')

  useEffect(() => {
    if (!request || !selectedBlockPath) return
    const raf = requestAnimationFrame(() => {
      setPosition(request)
      openModal(drawerSlug)
      onRequestHandled()
    })
    return () => cancelAnimationFrame(raf)
  }, [request, onRequestHandled, selectedBlockPath, openModal, drawerSlug])

  return position
}
