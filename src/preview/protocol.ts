import type { HoverToolbarPosition } from '../internal/constants.js'

/**
 * postMessage protocol between the editor (Payload admin) and the preview
 * iframe (your frontend). The admin never touches the iframe's DOM, so the
 * preview may live on any origin.
 *
 * Handshake: the frontend posts `better-editor:ready` to `window.parent`.
 * The admin answers with `better-editor:state` and re-sends it whenever the
 * selection, settings, interact mode or pending block change. The frontend renders hover
 * outlines and the block toolbar itself and reports clicks back with
 * `focus-block` / `block-action`.
 *
 * Document data is not part of this protocol: the admin additionally sends
 * Payload's standard `payload-live-preview` messages, so a frontend using
 * `@payloadcms/live-preview` (`subscribe` + `ready`) re-renders unsaved edits.
 */

export const PROTOCOL_VERSION = 1

export const BLOCK_ACTIONS = [
  'move-up',
  'move-down',
  'duplicate',
  'add-above',
  'add-below',
  'delete',
] as const
export type BlockAction = (typeof BLOCK_ACTIONS)[number]

/** Where a new block goes, relative to an existing one. */
export type InsertPosition = 'above' | 'below'

/** Attribute the frontend puts on every block wrapper (value: the block row id). */
export const BLOCK_ID_ATTR = 'data-better-editor-id'

// --- frontend → admin ---------------------------------------------------

export type ReadyMessage = { type: 'better-editor:ready'; version: number }
export type FocusBlockMessage = { type: 'focus-block'; id: string }
export type BlockActionMessage = { type: 'block-action'; id: string; action: BlockAction }

export type PreviewToAdminMessage = ReadyMessage | FocusBlockMessage | BlockActionMessage
/** Messages that target a block row in the form. */
export type ParentInboundMessage = FocusBlockMessage | BlockActionMessage

// --- admin → frontend ---------------------------------------------------

/**
 * A block the editor selected in the add-block drawer but did not add yet. The
 * frontend may show an example of it where it would go.
 */
export type PendingBlock = {
  blockType: string
  /** Row id of the block it goes next to, null when there are no blocks yet. */
  targetId: string | null
  position: InsertPosition
}

export type PreviewState = {
  /** Row id of the selected block, or null. */
  selectedId: string | null
  /** While true the frontend must not intercept clicks or show affordances. */
  interact: boolean
  hoverColorTopLevel: string
  hoverColorNested: string
  hoverOutlineWidth: number
  showToolbar: boolean
  toolbarPosition: HoverToolbarPosition
  /** Localized labels for the toolbar and insert buttons. */
  labels: Record<BlockAction, string>
  /**
   * Optional to support: where the example content comes from is up to the
   * frontend, the document never contains it.
   */
  pendingBlock?: PendingBlock | null
}

export type StateMessage = { type: 'better-editor:state'; version: number; state: PreviewState }

export type AdminToPreviewMessage = StateMessage

// --- guards -------------------------------------------------------------

/**
 * Hover colors end up in CSS on the frontend: hex or rgb()/rgba() only, no
 * newlines or nested parens, so a value can't break out of its declaration.
 * The settings global validates with the same expression.
 */
export const HOVER_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\([^()\n\r]*\))$/i

export const isValidHoverColor = (value: unknown): value is string =>
  typeof value === 'string' && HOVER_COLOR_RE.test(value.trim())

const BLOCK_ACTION_SET: ReadonlySet<string> = new Set(BLOCK_ACTIONS)

const isRecord = (data: unknown): data is Record<string, unknown> =>
  typeof data === 'object' && data !== null

export const isPreviewToAdminMessage = (data: unknown): data is PreviewToAdminMessage => {
  if (!isRecord(data)) return false
  if (data.type === 'better-editor:ready') return typeof data.version === 'number'
  if (typeof data.id !== 'string' || data.id.length === 0) return false
  if (data.type === 'focus-block') return true
  if (data.type === 'block-action') {
    return typeof data.action === 'string' && BLOCK_ACTION_SET.has(data.action)
  }
  return false
}

export const isParentInboundMessage = (data: unknown): data is ParentInboundMessage =>
  isPreviewToAdminMessage(data) && data.type !== 'better-editor:ready'

/** Frontend side: a state message of the protocol version this build speaks. */
export const isStateMessage = (data: unknown): data is StateMessage =>
  isRecord(data) &&
  data.type === 'better-editor:state' &&
  data.version === PROTOCOL_VERSION &&
  isRecord(data.state)

/** A hover color safe to put into CSS, or `fallback`. */
export const safeColor = (value: unknown, fallback: string): string =>
  isValidHoverColor(value) ? value.trim() : fallback
