import {
  BLOCK_ID_ATTR,
  PROTOCOL_VERSION,
  isStateMessage,
  safeColor,
  type BlockAction,
  type InsertPosition,
  type PreviewState,
  type PreviewToAdminMessage,
} from './protocol.js'

/**
 * Framework-agnostic preview side of the editor. Runs in your frontend when
 * the page is shown in the editor's iframe: handshakes with the admin, takes
 * over clicks on blocks, tracks the hovered block and measures the frames to
 * draw. Rendering is up to you (see `@exportarts/payload-better-editor/svelte`
 * for a ready-made component); the bridge only reports snapshots.
 *
 * Mark every block wrapper with `data-better-editor-id="<row id>"` and every
 * element you render for the editor (toolbar, frames) with
 * `data-better-editor-ui`, so the bridge ignores clicks and hovers on it.
 */

/** Put this attribute on the editor UI you render (toolbar, frames). */
export const UI_ATTR = 'data-better-editor-ui'
/** Set on `<html>` while the editor owns clicks; use it for a pointer cursor. */
export const ACTIVE_ATTR = 'data-better-editor'

const BLOCK_SELECTOR = `[${BLOCK_ID_ATTR}]`
const UI_SELECTOR = `[${UI_ATTR}]`
/** Gap between the outline's inner edge and the toolbar. */
const TOOLBAR_GAP = 4
/** How close the pointer has to be to an edge of the selected block, in px. */
const EDGE_INSIDE = 40
const EDGE_OUTSIDE = 20

/** Viewport rect of a block, for `position: fixed` overlays. */
export type BlockBox = {
  top: number
  left: number
  width: number
  height: number
  /** The block sits inside another block. */
  nested: boolean
}

export type PreviewSnapshot = {
  /** Latest state from the admin, null until the handshake completed. */
  state: PreviewState | null
  /** The editor owns clicks and frames should be drawn (not in interact mode). */
  active: boolean
  /** Frame of the selected block. */
  selected: BlockBox | null
  /** Frame of the hovered block, unless it is the selected one. */
  hovered: BlockBox | null
  /**
   * The pointer is close to the upper or lower edge of the selected block: show a
   * button there that inserts a block (`add-above` / `add-below`).
   */
  insertEdge: InsertPosition | null
  /** Outline width in px, clamped. */
  outline: number
  colors: { topLevel: string; nested: string }
}

export type PreviewBridgeOptions = {
  /** URL or origin of the Payload admin; messages from other origins are ignored. */
  adminOrigin: string
  /** Called whenever the snapshot changes. */
  onChange: (snapshot: PreviewSnapshot) => void
}

export type PreviewBridge = {
  getSnapshot: () => PreviewSnapshot
  /** Runs a toolbar or insert action on the selected block. */
  action: (action: BlockAction) => void
  destroy: () => void
}

const EMPTY: PreviewSnapshot = {
  state: null,
  active: false,
  selected: null,
  hovered: null,
  insertEdge: null,
  outline: 2,
  colors: { topLevel: '#3b82f6', nested: '#f59e0b' },
}

const sameBox = (a: BlockBox | null, b: BlockBox | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height &&
    a.nested === b.nested)

const boxOf = (el: Element): BlockBox => {
  const rect = el.getBoundingClientRect()
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    nested: el.parentElement?.closest(BLOCK_SELECTOR) != null,
  }
}

/** Position for a toolbar of the given size inside `box`, per the admin's settings. */
export const placeToolbar = (
  snapshot: PreviewSnapshot,
  box: BlockBox,
  size: { width: number; height: number },
): { top: number; left: number } => {
  const inset = snapshot.outline + TOOLBAR_GAP
  const position = snapshot.state?.toolbarPosition ?? 'top-right'
  return {
    top: position.startsWith('top') ? box.top + inset : box.top + box.height - size.height - inset,
    left: position.endsWith('right') ? box.left + box.width - size.width - inset : box.left + inset,
  }
}

/** Position for a square insert button of the given size, centered on an edge of `box`. */
export const placeInsertButton = (
  box: BlockBox,
  position: InsertPosition,
  size: number,
): { top: number; left: number } => {
  const edge = position === 'above' ? box.top : box.top + box.height
  const left = box.left + (box.width - size) / 2
  // Fully visible at the very top and bottom of the page, but not stuck there
  // while the edge is scrolled out of view
  if (edge < 0 || edge > window.innerHeight) return { top: edge - size / 2, left }
  return { top: Math.min(Math.max(edge - size / 2, 0), window.innerHeight - size), left }
}

const edgeAt = (box: BlockBox, pointer: { x: number; y: number }): InsertPosition | null => {
  if (pointer.x < box.left || pointer.x > box.left + box.width) return null
  // Distance into the block, negative outside of it
  const above = pointer.y - box.top
  const below = box.top + box.height - pointer.y
  const nearest = Math.min(above, below)
  if (nearest < -EDGE_OUTSIDE || nearest > EDGE_INSIDE) return null
  return above <= below ? 'above' : 'below'
}

export const createPreviewBridge = ({ adminOrigin, onChange }: PreviewBridgeOptions): PreviewBridge => {
  let snapshot = EMPTY
  const inert: PreviewBridge = { getSnapshot: () => snapshot, action: () => {}, destroy: () => {} }

  // Only inside the editor's iframe (and never during SSR)
  if (typeof window === 'undefined' || window.parent === window) return inert

  const origin = new URL(adminOrigin).origin
  // Latest admin state; the snapshot picks it up on the next measure
  let state: PreviewState | null = null
  let hovered: Element | null = null
  let pointer: { x: number; y: number } | null = null
  let frame = 0

  const post = (message: PreviewToAdminMessage) => window.parent.postMessage(message, origin)

  const isUi = (el: Element) => el.closest(UI_SELECTOR) !== null

  const update = (next: PreviewSnapshot) => {
    if (
      next.state === snapshot.state &&
      next.active === snapshot.active &&
      sameBox(next.selected, snapshot.selected) &&
      sameBox(next.hovered, snapshot.hovered) &&
      next.insertEdge === snapshot.insertEdge
    ) {
      return
    }
    if (next.active !== snapshot.active) {
      if (next.active) document.documentElement.setAttribute(ACTIVE_ATTR, '')
      else document.documentElement.removeAttribute(ACTIVE_ATTR)
    }
    snapshot = next
    onChange(snapshot)
  }

  const measure = () => {
    const active = state !== null && !state.interact
    const id = state?.selectedId
    const selectedEl =
      active && id ? document.querySelector(`[${BLOCK_ID_ATTR}="${CSS.escape(id)}"]`) : null
    // Not selected, or the block is gone (e.g. deleted in the editor)
    const selected = selectedEl ? boxOf(selectedEl) : null
    update({
      state,
      active,
      selected,
      hovered: active && hovered?.isConnected && hovered !== selectedEl ? boxOf(hovered) : null,
      // Not while the drawer already shows where the new block goes
      insertEdge: selected && pointer && !state?.pendingBlock ? edgeAt(selected, pointer) : null,
      outline: Math.min(Math.max(state?.hoverOutlineWidth ?? EMPTY.outline, 0), 50),
      colors: {
        topLevel: safeColor(state?.hoverColorTopLevel, EMPTY.colors.topLevel),
        nested: safeColor(state?.hoverColorNested, EMPTY.colors.nested),
      },
    })
  }

  const scheduleMeasure = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      measure()
    })
  }

  const onMessage = (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== origin) return
    if (!isStateMessage(event.data)) return
    state = event.data.state
    measure()
  }

  const onClick = (event: MouseEvent) => {
    if (!snapshot.active) return
    const target = event.target instanceof Element ? event.target : null
    if (!target || isUi(target)) return
    const id = target.closest(BLOCK_SELECTOR)?.getAttribute(BLOCK_ID_ATTR)
    if (!id) return
    // The editor owns clicks on blocks: links and buttons inside don't fire
    event.preventDefault()
    event.stopPropagation()
    post({ type: 'focus-block', id })
  }

  const onPointerOver = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null
    const block = target && !isUi(target) ? target.closest(BLOCK_SELECTOR) : null
    if (block === hovered) return
    hovered = block
    scheduleMeasure()
  }

  const onPointerMove = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY }
    if (snapshot.selected) scheduleMeasure()
  }

  const onPointerLeave = () => {
    hovered = null
    pointer = null
    scheduleMeasure()
  }

  // Re-measure whenever the page changes: live data, scrolling, resizing
  const mutations = new MutationObserver(scheduleMeasure)
  mutations.observe(document.body, { childList: true, subtree: true, characterData: true })
  const resizes = new ResizeObserver(scheduleMeasure)
  resizes.observe(document.body)

  window.addEventListener('message', onMessage)
  document.addEventListener('click', onClick, true)
  document.addEventListener('pointerover', onPointerOver)
  document.addEventListener('pointermove', onPointerMove)
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  window.addEventListener('scroll', scheduleMeasure, true)
  window.addEventListener('resize', scheduleMeasure)

  // The admin answers with its state
  post({ type: 'better-editor:ready', version: PROTOCOL_VERSION })

  return {
    getSnapshot: () => snapshot,
    action: (action) => {
      const id = state?.selectedId
      if (id) post({ type: 'block-action', id, action })
    },
    destroy: () => {
      cancelAnimationFrame(frame)
      mutations.disconnect()
      resizes.disconnect()
      window.removeEventListener('message', onMessage)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('scroll', scheduleMeasure, true)
      window.removeEventListener('resize', scheduleMeasure)
      document.documentElement.removeAttribute(ACTIVE_ATTR)
    },
  }
}
