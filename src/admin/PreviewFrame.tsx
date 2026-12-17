'use client'

import React, { useEffect, useMemo, useState, type RefObject } from 'react'
import type { HoverToolbarPosition } from '../internal/constants.js'
import type { ParentInboundMessage } from '../preview/protocol.js'
import type { Viewport } from './ViewportToggle.js'
import { usePreviewHandleDrag } from '../hooks/usePreviewHandleDrag.js'
import { usePreviewBridge } from '../hooks/usePreviewBridge.js'
import { useLivePreviewSync } from '../hooks/useLivePreviewSync.js'
import { usePendingBlock } from '../state/usePendingBlock.js'
import { useBetterEditorT } from '../i18n/useBetterEditorT.js'

export type PreviewFrameProps = {
  iframeRef: RefObject<HTMLIFrameElement | null>
  previewURL: string | undefined
  hoverColorTopLevel: string
  hoverColorNested: string
  hoverOutlineWidth: number
  showHoverToolbar: boolean
  hoverToolbarPosition: HoverToolbarPosition
  selectedBlockPath: string | null
  /** When true, clicks pass through to the consumer page and the
   * hover/selection affordances are suppressed so users can interact
   * with forms, accordions, links inside the preview. */
  interactMode: boolean
  viewport?: Viewport
  viewportWidth?: number | null
  resizable?: boolean
  onResize?: (next: number) => void
  /** Clicks and toolbar actions reported by the preview frontend. */
  onPreviewMessage: (message: ParentInboundMessage) => void
}

// Memoized so resize-drag re-renders of the overlay skip the frame.
export const PreviewFrame = React.memo(function PreviewFrame({
  iframeRef,
  previewURL,
  hoverColorTopLevel,
  hoverColorNested,
  hoverOutlineWidth,
  showHoverToolbar,
  hoverToolbarPosition,
  selectedBlockPath,
  interactMode,
  viewport,
  viewportWidth,
  resizable = false,
  onResize,
  onPreviewMessage,
}: PreviewFrameProps) {
  const t = useBetterEditorT()
  const [isLoading, setIsLoading] = useState(true)

  const { isResizing, onHandleMouseDown } = usePreviewHandleDrag({
    resizable,
    viewportWidth,
    onResize,
  })

  useEffect(() => {
    setIsLoading(true)
  }, [previewURL])

  const { actions } = t.blocks
  const { pendingBlock } = usePendingBlock()
  const state = useMemo(
    () => ({
      interact: interactMode,
      hoverColorTopLevel,
      hoverColorNested,
      hoverOutlineWidth,
      showToolbar: showHoverToolbar,
      toolbarPosition: hoverToolbarPosition,
      labels: {
        'move-up': actions.moveUp,
        'move-down': actions.moveDown,
        duplicate: actions.duplicate,
        'add-above': actions.addAbove,
        'add-below': actions.addBelow,
        delete: actions.delete,
      },
      pendingBlock,
    }),
    [
      interactMode,
      hoverColorTopLevel,
      hoverColorNested,
      hoverOutlineWidth,
      showHoverToolbar,
      hoverToolbarPosition,
      actions,
      pendingBlock,
    ],
  )

  usePreviewBridge({
    iframeRef,
    previewURL,
    selectedBlockPath,
    state,
    onMessage: onPreviewMessage,
    onLoadingChange: setIsLoading,
  })

  useLivePreviewSync({ iframeRef, previewURL })

  const constrained = typeof viewportWidth === 'number' && viewportWidth > 0
  const viewportClassName = [
    'better-editor-frame__viewport',
    constrained && 'better-editor-frame__viewport--constrained',
    constrained && viewport === 'tablet' && 'better-editor-frame__viewport--tablet',
    constrained && viewport === 'mobile' && 'better-editor-frame__viewport--mobile',
    resizable && 'better-editor-frame__viewport--resizable',
    isResizing && 'better-editor-frame__viewport--resizing',
  ]
    .filter(Boolean)
    .join(' ')
  const iframeStyle = constrained
    ? { width: `${viewportWidth}px`, maxWidth: '100%' as const }
    : undefined

  // The iframe stays in the same wrapper across viewport modes so React
  // doesn't remount it — that would reload the page and drop the
  // ResizeObserver.
  return (
    <div className={viewportClassName}>
      {resizable ? (
        <div
          className="better-editor-frame__handle better-editor-frame__handle--left"
          role="separator"
          aria-orientation="vertical"
          aria-label={t.preview.resizeLeft}
          onMouseDown={onHandleMouseDown('left')}
        />
      ) : null}
      <iframe
        ref={iframeRef}
        className="better-editor-frame"
        src={previewURL}
        title={t.preview.title}
        style={iframeStyle}
      />
      {isLoading ? (
        <div
          className="better-editor-frame__skeleton"
          role="status"
          aria-label={t.preview.loading}
        >
          <div className="better-editor-frame__skeleton-bar better-editor-frame__skeleton-bar--lg" />
          <div className="better-editor-frame__skeleton-bar" />
          <div className="better-editor-frame__skeleton-bar better-editor-frame__skeleton-bar--sm" />
          <div className="better-editor-frame__skeleton-block" />
        </div>
      ) : null}
      {resizable ? (
        <div
          className="better-editor-frame__handle better-editor-frame__handle--right"
          role="separator"
          aria-orientation="vertical"
          aria-label={t.preview.resizeRight}
          onMouseDown={onHandleMouseDown('right')}
        />
      ) : null}
    </div>
  )
})
