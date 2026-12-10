'use client'

import { useEffect, useState, type RefObject } from 'react'
import {
  useAllFormFields,
  useDocumentEvents,
  useDocumentInfo,
  useLocale,
} from '@payloadcms/ui'
import { getDataFromFormState } from 'payload/shared'
import { isFromPreview, usePreviewOrigin } from './usePreviewBridge.js'

export type UseLivePreviewSyncArgs = {
  iframeRef: RefObject<HTMLIFrameElement | null>
  previewURL: string | undefined
}

const isLivePreviewReady = (data: unknown): boolean =>
  typeof data === 'object' &&
  data !== null &&
  (data as Record<string, unknown>).type === 'payload-live-preview' &&
  (data as Record<string, unknown>).ready === true

/**
 * Feeds the editor's iframe the same `payload-live-preview` messages Payload
 * sends to its own live-preview frame, so a frontend built on
 * `@payloadcms/live-preview` shows unsaved edits — including moved, duplicated
 * and deleted blocks — right away instead of only after a save.
 */
export const useLivePreviewSync = ({ iframeRef, previewURL }: UseLivePreviewSyncArgs): void => {
  const previewOrigin = usePreviewOrigin(previewURL)
  const [formState] = useAllFormFields()
  const { id, collectionSlug, globalSlug } = useDocumentInfo()
  const { mostRecentUpdate } = useDocumentEvents()
  const locale = useLocale()
  // Set when the frontend's live-preview client calls `ready()`; also used
  // to re-send the current data after a reload of the iframe.
  const [readyAt, setReadyAt] = useState(0)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isFromPreview(event, iframeRef.current, previewOrigin)) return
      if (isLivePreviewReady(event.data)) setReadyAt(Date.now())
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [iframeRef, previewOrigin])

  useEffect(() => {
    const target = iframeRef.current?.contentWindow
    if (!readyAt || !target || !previewOrigin || !formState) return
    const data = getDataFromFormState(formState, true)
    if (!data.id) data.id = id
    target.postMessage(
      {
        type: 'payload-live-preview',
        collectionSlug,
        data,
        externallyUpdatedRelationship: mostRecentUpdate,
        globalSlug,
        locale: locale?.code,
      },
      previewOrigin,
    )
  }, [
    iframeRef,
    previewOrigin,
    readyAt,
    formState,
    id,
    collectionSlug,
    globalSlug,
    mostRecentUpdate,
    locale,
  ])

  // Server-rendered frontends (RefreshRouteOnSave) refetch on this event.
  useEffect(() => {
    if (!mostRecentUpdate || !previewOrigin) return
    if (id != null && mostRecentUpdate.id !== id) return
    iframeRef.current?.contentWindow?.postMessage({ type: 'payload-document-event' }, previewOrigin)
  }, [iframeRef, mostRecentUpdate, id, previewOrigin])
}
