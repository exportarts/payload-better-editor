import { getContext, setContext } from 'svelte'

const EDITABLE = Symbol('better-editor-editable')

/**
 * Marks the subtree as editable, e.g. in your preview route. Block renderers
 * check `areBlocksEditable()` and only then add `data-better-editor-id`, so
 * the attribute never ends up on the public site.
 */
export const setBlocksEditable = (): void => {
  setContext(EDITABLE, true)
}

export const areBlocksEditable = (): boolean => getContext<boolean | undefined>(EDITABLE) === true
