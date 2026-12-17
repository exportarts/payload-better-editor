'use client'

import React, { createContext, useContext, useMemo, useState } from 'react'
import type { PendingBlock } from '../preview/protocol.js'

type PendingBlockValue = {
  /** Block selected in the add-block drawer, not part of the document. */
  pendingBlock: PendingBlock | null
  setPendingBlock: (block: PendingBlock | null) => void
}

const Ctx = createContext<PendingBlockValue>({ pendingBlock: null, setPendingBlock: () => {} })

export const usePendingBlock = (): PendingBlockValue => useContext(Ctx)

/** Takes the drawer's selection from the sidebar to the preview frame. */
export const PendingBlockProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendingBlock, setPendingBlock] = useState<PendingBlock | null>(null)
  const value = useMemo(() => ({ pendingBlock, setPendingBlock }), [pendingBlock])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
