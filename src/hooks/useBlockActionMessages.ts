'use client'

import { useCallback, useMemo, useState } from 'react'
import { useAllFormFields, useForm, useModal } from '@payloadcms/ui'
import type { InsertPosition, ParentInboundMessage } from '../preview/protocol.js'
import { splitFieldPath } from '../internal/path.js'
import type { FormState } from 'payload'
import { useEditorHistory } from '../state/useEditorHistory.js'
import { useLatestRef } from './useLatestRef.js'

const ID_SUFFIX = '.id'

const buildIdIndex = (fields: FormState): Map<string, string> => {
  const map = new Map<string, string>()
  for (const key of Object.keys(fields)) {
    if (!key.endsWith(ID_SUFFIX)) continue
    const value = fields[key]?.value
    if (typeof value === 'string' && value.length > 0) {
      map.set(value, key.slice(0, -ID_SUFFIX.length))
    }
  }
  return map
}

export type UseBlockActionMessagesArgs = {
  selectedBlockPath: string | null
  setSelectedBlockPath: (path: string | null) => void
}

export type UseBlockActionMessagesReturn = {
  /** The preview asked to add a block next to the selected one. */
  addRequest: InsertPosition | null
  clearAddRequest: () => void
  /** Applies a click / toolbar action reported by the preview. */
  handleMessage: (message: ParentInboundMessage) => void
}

export const useBlockActionMessages = ({
  setSelectedBlockPath,
}: UseBlockActionMessagesArgs): UseBlockActionMessagesReturn => {
  const [addRequest, setAddRequest] = useState<InsertPosition | null>(null)
  const clearAddRequest = useCallback(() => setAddRequest(null), [])

  const [allFields] = useAllFormFields()
  const idIndex = useMemo(() => buildIdIndex(allFields as FormState), [allFields])
  const { dispatchFields } = useForm()
  const history = useEditorHistory()

  const { closeAllModals, oneModalIsOpen } = useModal()

  // Refs let the postMessage listener stay bound across renders without
  // missing the latest form state, dispatcher, or history commit.
  const allFieldsRef = useLatestRef(allFields)
  const idIndexRef = useLatestRef(idIndex)
  const dispatchFieldsRef = useLatestRef(dispatchFields)
  const historyRef = useLatestRef(history)
  const modalRef = useLatestRef({ closeAllModals, oneModalIsOpen })
  const setSelectedBlockPathRef = useLatestRef(setSelectedBlockPath)

  // Stable callback: all state inputs flow through refs (above). The preview
  // bridge only hands over messages it verified to come from the iframe.
  const handleMessage = useCallback(
    (data: ParentInboundMessage) => {
      // The preview stays usable next to the add-block drawer: a click closes it
      if (modalRef.current.oneModalIsOpen) {
        modalRef.current.closeAllModals()
        return
      }

      const fields = allFieldsRef.current as FormState
      const path = idIndexRef.current.get(data.id) ?? null
      if (!path) return

      const select = setSelectedBlockPathRef.current
      const dispatch = dispatchFieldsRef.current
      const { commit } = historyRef.current

      if (data.type === 'focus-block') {
        select(path)
        return
      }

      if (data.action === 'add-above' || data.action === 'add-below') {
        select(path)
        setAddRequest(data.action === 'add-above' ? 'above' : 'below')
        return
      }

      const split = splitFieldPath(path)
      if (!split) return
      const { parent: parentPath, index: rowIndex } = split
      const rows = fields[parentPath]?.rows
      const rowCount = Array.isArray(rows) ? rows.length : 0
      if (rowIndex < 0 || rowIndex >= rowCount) return

      switch (data.action) {
        case 'move-up':
          if (rowIndex === 0) return
          commit(() =>
            dispatch({
              type: 'MOVE_ROW',
              path: parentPath,
              moveFromIndex: rowIndex,
              moveToIndex: rowIndex - 1,
            }),
          )
          select(`${parentPath}.${rowIndex - 1}`)
          break
        case 'move-down':
          if (rowIndex >= rowCount - 1) return
          commit(() =>
            dispatch({
              type: 'MOVE_ROW',
              path: parentPath,
              moveFromIndex: rowIndex,
              moveToIndex: rowIndex + 1,
            }),
          )
          select(`${parentPath}.${rowIndex + 1}`)
          break
        case 'duplicate':
          commit(() => dispatch({ type: 'DUPLICATE_ROW', path: parentPath, rowIndex }))
          select(`${parentPath}.${rowIndex + 1}`)
          break
        case 'delete':
          commit(() => dispatch({ type: 'REMOVE_ROW', path: parentPath, rowIndex }))
          select(null)
          break
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
    [],
  )

  return { addRequest, clearAddRequest, handleMessage }
}
