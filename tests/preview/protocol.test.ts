import { describe, expect, it } from 'vitest'
import {
  isParentInboundMessage,
  isPreviewToAdminMessage,
  isValidHoverColor,
} from '../../src/preview/protocol'

describe('isPreviewToAdminMessage', () => {
  it('accepts the ready handshake', () => {
    expect(isPreviewToAdminMessage({ type: 'better-editor:ready', version: 1 })).toBe(true)
    expect(isPreviewToAdminMessage({ type: 'better-editor:ready' })).toBe(false)
  })

  it('accepts focus and known block actions', () => {
    expect(isPreviewToAdminMessage({ type: 'focus-block', id: 'a1' })).toBe(true)
    expect(isPreviewToAdminMessage({ type: 'block-action', id: 'a1', action: 'delete' })).toBe(true)
  })

  it('rejects unknown actions, empty ids and foreign messages', () => {
    expect(isPreviewToAdminMessage({ type: 'block-action', id: 'a1', action: 'nuke' })).toBe(false)
    expect(isPreviewToAdminMessage({ type: 'focus-block', id: '' })).toBe(false)
    expect(isPreviewToAdminMessage({ type: 'payload-live-preview', ready: true })).toBe(false)
    expect(isPreviewToAdminMessage('focus-block')).toBe(false)
    expect(isPreviewToAdminMessage(null)).toBe(false)
  })
})

describe('isParentInboundMessage', () => {
  it('excludes the handshake', () => {
    expect(isParentInboundMessage({ type: 'better-editor:ready', version: 1 })).toBe(false)
    expect(isParentInboundMessage({ type: 'focus-block', id: 'a1' })).toBe(true)
  })
})

describe('isValidHoverColor', () => {
  it('allows hex and rgb(a)', () => {
    expect(isValidHoverColor('#3b82f6')).toBe(true)
    expect(isValidHoverColor('rgba(0, 0, 0, 0.5)')).toBe(true)
  })

  it('rejects values that could escape a CSS declaration', () => {
    expect(isValidHoverColor('red; background: url(x)')).toBe(false)
    expect(isValidHoverColor('rgb(0,0,0)) ; x')).toBe(false)
    expect(isValidHoverColor(42)).toBe(false)
  })
})
