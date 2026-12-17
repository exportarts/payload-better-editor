import { getContext, setContext } from 'svelte'
import type { PendingBlock } from '@exportarts/payload-better-editor/preview'

const EDITOR = Symbol('better-editor')

class EditorContext {
  pendingBlock = $state.raw<PendingBlock | null>(null)
}

const getEditor = () => getContext<EditorContext | undefined>(EDITOR)

/**
 * Marks the subtree as editable, e.g. in your preview route. Block renderers
 * check `areBlocksEditable()` and only then add `data-better-editor-id`, so
 * the attribute never ends up on the public site.
 */
export const setBlocksEditable = (): void => {
  setContext(EDITOR, new EditorContext())
}

export const areBlocksEditable = (): boolean => getEditor() !== undefined

/**
 * The block selected in the add-block drawer, to show an example of it before
 * it is added. `current` is reactive and stays null outside
 * `setBlocksEditable()`. Call during component initialization.
 */
export const getPendingBlock = (): { readonly current: PendingBlock | null } => {
  const editor = getEditor()
  return {
    get current() {
      return editor?.pendingBlock ?? null
    },
  }
}

/** For `BetterEditor`: returns a setter for what the admin reports. */
export const connectPendingBlock = () => {
  const editor = getEditor()
  return (block: PendingBlock | null): void => {
    if (editor) editor.pendingBlock = block
  }
}
