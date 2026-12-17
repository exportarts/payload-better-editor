// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ACTIVE_ATTR,
  createPreviewBridge,
  placeInsertButton,
  placeToolbar,
  type PreviewSnapshot,
} from '../../src/preview/bridge.js'
import { PROTOCOL_VERSION, type PreviewState } from '../../src/preview/protocol.js'

const ADMIN = 'https://cms.example.com'

const state = (overrides: Partial<PreviewState> = {}): PreviewState => ({
  selectedId: null,
  interact: false,
  hoverColorTopLevel: '#112233',
  hoverColorNested: 'rgb(1, 2, 3)',
  hoverOutlineWidth: 3,
  showToolbar: true,
  toolbarPosition: 'top-right',
  labels: { 'move-up': 'Up', 'move-down': 'Down', duplicate: 'Dup', 'add-above': 'Above', 'add-below': 'Below', delete: 'Del' },
  ...overrides,
})

let parent: { postMessage: ReturnType<typeof vi.fn> }

const fromAdmin = (data: unknown, origin = ADMIN, source: unknown = parent) => {
  const event = new MessageEvent('message', { data, origin })
  Object.defineProperty(event, 'source', { value: source })
  window.dispatchEvent(event)
}

const sendState = (overrides: Partial<PreviewState> = {}) =>
  fromAdmin({ type: 'better-editor:state', version: PROTOCOL_VERSION, state: state(overrides) })

beforeEach(() => {
  parent = { postMessage: vi.fn() }
  Object.defineProperty(window, 'parent', { value: parent, configurable: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('CSS', { escape: (value: string) => value })
  document.body.innerHTML = `
    <div data-better-editor-id="a"><a href="#x" id="link">Link</a>
      <div data-better-editor-id="b"><span id="inner">Inner</span></div>
    </div>
    <div data-better-editor-ui><button id="ui">UI</button></div>`
})

afterEach(() => {
  Object.defineProperty(window, 'parent', { value: window, configurable: true })
  vi.unstubAllGlobals()
})

describe('createPreviewBridge', () => {
  it('is inert outside an iframe', () => {
    Object.defineProperty(window, 'parent', { value: window, configurable: true })
    const onChange = vi.fn()
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange })
    expect(bridge.getSnapshot().state).toBeNull()
    bridge.destroy()
  })

  it('announces itself to the admin origin', () => {
    const bridge = createPreviewBridge({ adminOrigin: `${ADMIN}/admin`, onChange: () => {} })
    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: 'better-editor:ready', version: PROTOCOL_VERSION },
      ADMIN,
    )
    bridge.destroy()
  })

  it('accepts state only from the admin', () => {
    const onChange = vi.fn()
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange })

    fromAdmin({ type: 'better-editor:state', version: PROTOCOL_VERSION, state: state() }, 'https://evil.example')
    fromAdmin({ type: 'better-editor:state', version: PROTOCOL_VERSION, state: state() }, ADMIN, {})
    fromAdmin({ type: 'better-editor:state', version: 99, state: state() })
    expect(onChange).not.toHaveBeenCalled()

    sendState()
    expect(onChange).toHaveBeenCalledOnce()
    const snapshot: PreviewSnapshot = onChange.mock.calls[0][0]
    expect(snapshot.active).toBe(true)
    expect(snapshot.outline).toBe(3)
    expect(snapshot.colors).toEqual({ topLevel: '#112233', nested: 'rgb(1, 2, 3)' })
    expect(document.documentElement.hasAttribute(ACTIVE_ATTR)).toBe(true)
    bridge.destroy()
    expect(document.documentElement.hasAttribute(ACTIVE_ATTR)).toBe(false)
  })

  it('reports setting changes that move no frame', () => {
    const onChange = vi.fn()
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange })
    sendState()
    sendState({ hoverColorTopLevel: '#abcdef' })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(bridge.getSnapshot().colors.topLevel).toBe('#abcdef')
    bridge.destroy()
  })

  it('falls back to defaults for unsafe colors', () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    sendState({ hoverColorTopLevel: 'red; background: url(x)' })
    expect(bridge.getSnapshot().colors.topLevel).toBe('#3b82f6')
    bridge.destroy()
  })

  it('turns clicks on blocks into focus-block, innermost block wins', () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    sendState()
    parent.postMessage.mockClear()

    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.getElementById('inner')!.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    expect(parent.postMessage).toHaveBeenCalledWith({ type: 'focus-block', id: 'b' }, ADMIN)
    bridge.destroy()
  })

  it('leaves clicks alone in interact mode and on editor UI', () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    sendState({ interact: true })
    parent.postMessage.mockClear()

    const onLink = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.getElementById('link')!.dispatchEvent(onLink)
    expect(onLink.defaultPrevented).toBe(false)

    sendState()
    const onUi = new MouseEvent('click', { bubbles: true, cancelable: true })
    document.getElementById('ui')!.dispatchEvent(onUi)
    expect(onUi.defaultPrevented).toBe(false)
    expect(parent.postMessage).not.toHaveBeenCalled()
    bridge.destroy()
  })

  it('measures the selected block and sends actions for it', () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    sendState({ selectedId: 'b' })
    expect(bridge.getSnapshot().selected).toMatchObject({ nested: true })

    bridge.action('delete')
    expect(parent.postMessage).toHaveBeenLastCalledWith(
      { type: 'block-action', id: 'b', action: 'delete' },
      ADMIN,
    )

    // Deleted in the editor: no frame for a block that is gone
    document.querySelector('[data-better-editor-id="b"]')!.remove()
    sendState({ selectedId: 'b', hoverOutlineWidth: 4 })
    expect(bridge.getSnapshot().selected).toBeNull()
    bridge.destroy()
  })
})

describe('placeToolbar', () => {
  const box = { top: 100, left: 50, width: 400, height: 200, nested: false }
  const size = { width: 80, height: 20 }
  const at = (toolbarPosition: PreviewState['toolbarPosition']) =>
    placeToolbar(
      { state: state({ toolbarPosition }), outline: 2 } as PreviewSnapshot,
      box,
      size,
    )

  it('insets the toolbar by outline plus gap', () => {
    expect(at('top-right')).toEqual({ top: 106, left: 364 })
    expect(at('top-left')).toEqual({ top: 106, left: 56 })
    expect(at('bottom-right')).toEqual({ top: 274, left: 364 })
    expect(at('bottom-left')).toEqual({ top: 274, left: 56 })
  })
})

describe('insert buttons', () => {
  const box = { top: 100, left: 50, width: 400, height: 200, nested: false }

  it('reports the edge of the selected block the pointer is close to', async () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    const block = document.querySelector('[data-better-editor-id="b"]')!
    block.getBoundingClientRect = () => box as unknown as DOMRect
    const edgeAt = async (clientX: number, clientY: number) => {
      document.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY }))
      await new Promise((resolve) => requestAnimationFrame(resolve))
      return bridge.getSnapshot().insertEdge
    }

    sendState()
    expect(await edgeAt(200, 105)).toBeNull() // nothing selected
    sendState({ selectedId: 'b' })
    expect(await edgeAt(200, 105)).toBe('above')
    expect(await edgeAt(200, 85)).toBe('above') // just outside
    expect(await edgeAt(200, 200)).toBeNull() // middle
    expect(await edgeAt(200, 310)).toBe('below')
    expect(await edgeAt(200, 330)).toBeNull() // too far
    expect(await edgeAt(20, 105)).toBeNull() // next to the block
    expect(await edgeAt(200, 105)).toBe('above')
    document.documentElement.dispatchEvent(new Event('pointerleave'))
    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(bridge.getSnapshot().insertEdge).toBeNull()
    bridge.destroy()
  })

  it('centers the button on the edge and keeps it inside the viewport', () => {
    expect(placeInsertButton(box, 'above', 20)).toEqual({ top: 90, left: 240 })
    expect(placeInsertButton(box, 'below', 20)).toEqual({ top: 290, left: 240 })
    expect(placeInsertButton({ ...box, top: 0 }, 'above', 20).top).toBe(0)
    expect(placeInsertButton({ ...box, top: -100 }, 'above', 20).top).toBe(-110)
  })
})

describe('pending block', () => {
  it('reaches the snapshot and is cleared again', () => {
    const bridge = createPreviewBridge({ adminOrigin: ADMIN, onChange: () => {} })
    const pendingBlock = { blockType: 'hero', targetId: 'a', position: 'below' as const }
    sendState({ pendingBlock })
    expect(bridge.getSnapshot().state?.pendingBlock).toEqual(pendingBlock)
    sendState({ pendingBlock: null })
    expect(bridge.getSnapshot().state?.pendingBlock).toBeNull()
    bridge.destroy()
  })
})
