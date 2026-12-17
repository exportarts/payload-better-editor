/**
 * `@exportarts/payload-better-editor/svelte`: the preview side as a Svelte 5
 * component. Built on `@exportarts/payload-better-editor/preview`.
 */
export { default as BetterEditor } from './BetterEditor.svelte'
export {
  areBlocksEditable,
  getPendingBlock,
  setBlocksEditable,
} from './context.svelte.js'
export { BLOCK_ID_ATTR } from '@exportarts/payload-better-editor/preview'
