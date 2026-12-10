'use client'

import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useAllFormFields } from '@payloadcms/ui'
import {
  PROTOCOL_VERSION,
  isPreviewToAdminMessage,
  type ParentInboundMessage,
  type PreviewState,
  type StateMessage,
} from '../preview/protocol.js'
import { useLatestRef } from './useLatestRef.js'

/** Origin of the preview URL, resolved against the admin for relative URLs. */
export const usePreviewOrigin = (previewURL: string | undefined): string | null =>
  useMemo(() => {
    if (!previewURL) return null
    try {
      return new URL(previewURL, window.location.origin).origin
    } catch {
      return null
    }
  }, [previewURL])

/**
 * True for a message that really comes from our preview iframe: right window
 * and right origin. Everything else (other frames, extensions, the admin
 * itself) is ignored.
 */
export const isFromPreview = (
  event: MessageEvent,
  iframe: HTMLIFrameElement | null,
  previewOrigin: string | null,
): boolean =>
  Boolean(
    iframe?.contentWindow &&
      previewOrigin &&
      event.source === iframe.contentWindow &&
      event.origin === previewOrigin,
  )

export type UsePreviewBridgeArgs = {
  iframeRef: RefObject<HTMLIFrameElement | null>
  previewURL: string | undefined
  selectedBlockPath: string | null
  /** Everything of PreviewState except the selection, which is resolved here. */
  state: Omit<PreviewState, 'selectedId'>
  onMessage: (message: ParentInboundMessage) => void
  onLoadingChange: (loading: boolean) => void
}

const MISSING_BRIDGE_WARN_MS = 4000

/**
 * Connects the admin to the preview frontend via postMessage. The frontend
 * announces itself with `better-editor:ready`; from then on it receives the
 * editor state (selection, settings, labels) and reports clicks and toolbar
 * actions back. Works across origins: the iframe DOM is never accessed.
 */
export const usePreviewBridge = ({
  iframeRef,
  previewURL,
  selectedBlockPath,
  state,
  onMessage,
  onLoadingChange,
}: UsePreviewBridgeArgs): void => {
  const previewOrigin = usePreviewOrigin(previewURL)

  const [allFields] = useAllFormFields()
  const selectedId = useMemo<string | null>(() => {
    if (!selectedBlockPath) return null
    const v = allFields[`${selectedBlockPath}.id`]?.value
    return typeof v === 'string' ? v : null
  }, [allFields, selectedBlockPath])

  const message = useMemo<StateMessage>(
    () => ({ type: 'better-editor:state', version: PROTOCOL_VERSION, state: { ...state, selectedId } }),
    [state, selectedId],
  )
  const messageRef = useLatestRef(message)
  const onMessageRef = useLatestRef(onMessage)
  const onLoadingChangeRef = useLatestRef(onLoadingChange)
  const connectedRef = useRef(false)

  const post = (msg: StateMessage) => {
    const target = iframeRef.current?.contentWindow
    if (target && previewOrigin) target.postMessage(msg, previewOrigin)
  }
  const postRef = useLatestRef(post)

  // Inbound: handshake, clicks and toolbar actions from the frontend.
  useEffect(() => {
    const onWindowMessage = (event: MessageEvent) => {
      if (!isFromPreview(event, iframeRef.current, previewOrigin)) return
      if (!isPreviewToAdminMessage(event.data)) return
      if (event.data.type === 'better-editor:ready') {
        connectedRef.current = true
        onLoadingChangeRef.current(false)
        postRef.current(messageRef.current)
        return
      }
      onMessageRef.current(event.data)
    }
    window.addEventListener('message', onWindowMessage)
    return () => window.removeEventListener('message', onWindowMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [iframeRef, previewOrigin])

  // Outbound: push every state change. A page that isn't listening (yet)
  // just ignores it; it asks for the state with `ready` once it is.
  useEffect(() => {
    post(message)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- post only reads refs/props
  }, [message, previewOrigin])

  // The load event fires cross-origin too: stop the skeleton, and warn in dev
  // if the page never connects (no bridge component on the frontend).
  useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const onLoad = () => {
      onLoadingChangeRef.current(false)
      if (process.env.NODE_ENV === 'production') return
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (connectedRef.current) return
        console.warn(
          '[better-editor] the preview never sent `better-editor:ready` — click-to-edit, hover outlines and the block toolbar need the preview bridge in your frontend (see DEVELOPERS.md).',
        )
      }, MISSING_BRIDGE_WARN_MS)
    }
    iframe.addEventListener('load', onLoad)
    return () => {
      iframe.removeEventListener('load', onLoad)
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [iframeRef])
}
