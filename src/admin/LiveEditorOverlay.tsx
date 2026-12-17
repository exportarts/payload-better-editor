'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useLivePreviewContext } from '@payloadcms/ui'
import { PreviewFrame } from './PreviewFrame.js'
import { PreviewToolbar } from './PreviewToolbar.js'
import { Sidebar } from './sidebar/Sidebar.js'
import { BETTER_EDITOR_SETTINGS as settings } from '../internal/constants.js'
import { useEditorHistory } from '../state/useEditorHistory.js'
import { useSidebarResize } from '../hooks/useSidebarResize.js'
import { useViewportState } from '../hooks/useViewportState.js'
import { useFullscreenOverlay } from '../hooks/useFullscreenOverlay.js'
import { useBlockActionMessages } from '../hooks/useBlockActionMessages.js'
import { useOverlayKeyboard } from '../hooks/useOverlayKeyboard.js'
import { useFocusTrap } from '../hooks/useFocusTrap.js'
import { OverlayProviders } from '../providers/OverlayProviders.js'
import { useBetterEditorT } from '../i18n/useBetterEditorT.js'
import '../styles/overlay.css'
import '../styles/preview.css'
import '../styles/sidebar.css'
import '../styles/blocks-tab.css'

export type LiveEditorOverlayProps = {
  onClose: () => void
  blocksField: string
  storageNamespace?: string
  adminPortalSelector?: string
}

const RESIZE_HANDLE_PX = 6
const SIDEBAR_WIDTH_VAR = '--better-editor-sidebar-width'

const classes = (...parts: Array<string | false | null | undefined>): string =>
  parts.filter(Boolean).join(' ')

export const LiveEditorOverlay: React.FC<LiveEditorOverlayProps> = ({
  onClose,
  blocksField,
  storageNamespace,
  adminPortalSelector,
}) => {
  // Selection state lives outside OverlayProviders so the error boundary's
  // onReset can clear it without remounting providers.
  const [selectedBlockPath, setSelectedBlockPath] = useState<string | null>(null)
  const clearSelection = useCallback(() => setSelectedBlockPath(null), [])

  return (
    <OverlayProviders
      onClose={onClose}
      onReset={clearSelection}
      storageNamespace={storageNamespace}
      adminPortalSelector={adminPortalSelector}
    >
      <LiveEditorOverlayInner
        blocksField={blocksField}
        selectedBlockPath={selectedBlockPath}
        setSelectedBlockPath={setSelectedBlockPath}
      />
    </OverlayProviders>
  )
}

type InnerProps = Omit<LiveEditorOverlayProps, 'onClose'> & {
  selectedBlockPath: string | null
  setSelectedBlockPath: React.Dispatch<React.SetStateAction<string | null>>
}

const LiveEditorOverlayInner: React.FC<InnerProps> = ({
  blocksField,
  selectedBlockPath,
  setSelectedBlockPath,
}) => {
  const t = useBetterEditorT()
  const history = useEditorHistory()
  const { previewURL } = useLivePreviewContext()

  const { sidebarWidth, isResizing, onResizeStart, onResizeKeyDown } = useSidebarResize(
    settings.sidebarPosition,
  )
  // On the root: Payload renders the add-block drawer outside the overlay
  useEffect(() => {
    const { style } = document.documentElement
    style.setProperty(SIDEBAR_WIDTH_VAR, `${sidebarWidth}px`)
    return () => {
      style.removeProperty(SIDEBAR_WIDTH_VAR)
    }
  }, [sidebarWidth])
  const {
    viewport,
    setViewport,
    setResponsiveWidth,
    viewportWidth,
  } = useViewportState(settings)
  // Shared with the toolbar's width chip, which measures the iframe directly.
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const [isFullscreen, setIsFullscreen] = useState(false)
  const toggleFullscreen = useCallback(() => setIsFullscreen((v) => !v), [])
  const exitFullscreen = useCallback(() => setIsFullscreen(false), [])
  const overlayRef = useFullscreenOverlay(isFullscreen, exitFullscreen)
  useFocusTrap(overlayRef)

  const clearSelection = useCallback(
    () => setSelectedBlockPath(null),
    [setSelectedBlockPath],
  )

  const { addRequest, clearAddRequest, handleMessage } = useBlockActionMessages({
    selectedBlockPath,
    setSelectedBlockPath,
  })

  useOverlayKeyboard({ history })

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  // The add-block drawer lives in the sidebar
  useEffect(() => {
    if (addRequest) setSidebarCollapsed(false)
  }, [addRequest])
  const toggleSidebar = useCallback(() => setSidebarCollapsed((v) => !v), [])

  const [interactMode, setInteractMode] = useState(false)
  const toggleInteractMode = useCallback(() => setInteractMode((v) => !v), [])

  const isLeft = settings.sidebarPosition === 'left'
  const showSidebar = !sidebarCollapsed
  const gridTemplateColumns = !showSidebar
    ? '1fr'
    : isLeft
      ? `${sidebarWidth}px ${RESIZE_HANDLE_PX}px 1fr`
      : `1fr ${RESIZE_HANDLE_PX}px ${sidebarWidth}px`

  return (
    <div
      ref={overlayRef}
      className={classes(
        'better-editor',
        isResizing && 'better-editor--resizing',
        isFullscreen && 'better-editor--fullscreen',
      )}
      role="dialog"
      aria-modal="true"
      aria-label={t.overlay.dialogLabel}
      tabIndex={-1}
    >
      <div className="better-editor__body" style={{ gridTemplateColumns }}>
        <div className="better-editor__preview" style={{ order: isLeft ? 2 : 0 }}>
          <PreviewToolbar
            history={history}
            viewport={viewport}
            onViewportChange={setViewport}
            iframeRef={iframeRef}
            isFullscreen={isFullscreen}
            onFullscreenToggle={toggleFullscreen}
            interactMode={interactMode}
            onInteractToggle={toggleInteractMode}
            sidebarCollapsed={sidebarCollapsed}
            onSidebarToggle={toggleSidebar}
          />
          <div className="better-editor__preview-stage">
            <PreviewFrame
              iframeRef={iframeRef}
              previewURL={previewURL}
              hoverColorTopLevel={settings.hoverColorTopLevel}
              hoverColorNested={settings.hoverColorNested}
              hoverOutlineWidth={settings.hoverOutlineWidth}
              showHoverToolbar={settings.showHoverToolbar}
              hoverToolbarPosition={settings.hoverToolbarPosition}
              selectedBlockPath={selectedBlockPath}
              interactMode={interactMode}
              viewport={viewport}
              viewportWidth={viewportWidth}
              resizable={viewport === 'responsive'}
              onResize={setResponsiveWidth}
              onPreviewMessage={handleMessage}
            />
          </div>
        </div>
        {showSidebar ? (
          <>
            <div
              className="better-editor__resize-handle"
              style={{ order: 1 }}
              role="separator"
              aria-orientation="vertical"
              aria-label={t.overlay.resizeSidebar}
              aria-valuenow={sidebarWidth}
              tabIndex={0}
              onMouseDown={onResizeStart}
              onKeyDown={onResizeKeyDown}
            />
            <aside
              className="better-editor__sidebar"
              style={{ order: isLeft ? 0 : 2 }}
            >
              <Sidebar
                selectedBlockPath={selectedBlockPath}
                onClearSelection={clearSelection}
                onSelectPath={setSelectedBlockPath}
                forceFullWidthFields={settings.forceFullWidthFields}
                blocksField={blocksField}
                addRequest={addRequest}
                onAddRequestHandled={clearAddRequest}
              />
            </aside>
          </>
        ) : null}
      </div>
    </div>
  )
}

