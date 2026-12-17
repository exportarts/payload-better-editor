'use client'

import React, { useEffect, useState } from 'react'
import { BlockSelector, Drawer, useModal } from '@payloadcms/ui'
import type { ClientBlock } from 'payload'
import type { InsertPosition } from '../../preview/protocol.js'
import { useBetterEditorT } from '../../i18n/useBetterEditorT.js'
import { usePendingBlock } from '../../state/usePendingBlock.js'

export type AddBlockDrawerProps = {
  slug: string
  blocks: ClientBlock[]
  addRow: (index: number, blockType?: string) => void
  addRowIndex: number
  /** Row id of the block the new one goes next to, null for an empty field. */
  targetId: string | null
  position: InsertPosition
}

const DRAWER_CLASS = 'better-editor-add-drawer'

/**
 * Payload's block picker in a drawer of our own: it reports the selected block
 * to the preview before it is added, and leaves the preview visible.
 */
export const AddBlockDrawer: React.FC<AddBlockDrawerProps> = ({
  slug,
  blocks,
  addRow,
  addRowIndex,
  targetId,
  position,
}) => {
  const t = useBetterEditorT()
  const { closeModal, modalState } = useModal()
  const { setPendingBlock } = usePendingBlock()
  const [selected, setSelected] = useState<string | null>(null)
  const isOpen = Boolean(modalState[slug]?.isOpen)

  useEffect(() => {
    if (!isOpen) setSelected(null)
  }, [isOpen])

  // The drawer lets the pointer through to scroll the preview. A click next to it
  // still only closes it. Clicks inside the iframe: see useBlockActionMessages.
  useEffect(() => {
    if (!isOpen) return
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest(`.${DRAWER_CLASS}`)) return
      event.preventDefault()
      event.stopPropagation()
      closeModal(slug)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [isOpen, closeModal, slug])

  useEffect(() => {
    if (!isOpen || !selected) return
    setPendingBlock({ blockType: selected, targetId, position })
    return () => setPendingBlock(null)
  }, [isOpen, selected, targetId, position, setPendingBlock])

  const insert = (blockType: string | null): void => {
    if (!blockType) return
    addRow(addRowIndex, blockType)
    closeModal(slug)
  }

  return (
    <Drawer
      className={DRAWER_CLASS}
      slug={slug}
      title={t.blocks.drawerPlural}
      headerActions={[
        {
          disabled: !selected,
          label: t.blocks.addBlock,
          onClick: () => insert(selected),
          style: 'primary',
        },
      ]}
    >
      <BlockSelector
        blocks={blocks}
        onDoubleClick={insert}
        onSelect={setSelected}
        selectedBlock={selected}
      />
    </Drawer>
  )
}
