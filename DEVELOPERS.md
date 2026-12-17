# @exportarts/payload-better-editor — Developer Guide
Full installation and configuration reference. For a feature overview see the [README](./README.md).

## Installation
```bash
pnpm add @exportarts/payload-better-editor
# or
npm install @exportarts/payload-better-editor
```

## Setup
### 1. Register the plugin
```ts
// payload.config.ts
import { betterEditor } from '@exportarts/payload-better-editor'

export default buildConfig({
  plugins: [
    betterEditor({
      collections: ['pages'], // collection slugs where the toggle appears
    }),
  ],
})
```

Configure `admin.preview` on each enabled collection/global so the toggle has a URL to load:

```ts
// collections/Pages.ts
import type { CollectionConfig } from 'payload'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    // The toggle appears once this returns a non-empty URL.
    preview: (doc) => (doc?.slug ? `/${doc.slug}` : ''),
  },
  // ...
}
```

The plugin reads the preview URL from the collection/global's `admin.preview`. Without it the toggle button stays hidden. (Payload's separate `admin.livePreview` feature does **not** drive the toggle.)

### 2. Regenerate the import map

Payload resolves the toggle button through its admin import map. After installing or updating the plugin, regenerate it once:

```bash
pnpm payload generate:importmap
```

(Use `npx payload generate:importmap` if you're not on pnpm.) Skipping this step results in `getFromImportMap: PayloadComponent not found in importMap` errors and a missing toggle button.

### 3. Add `data-better-editor-id` to your block wrappers
Each rendered block needs a unique `data-better-editor-id` so the editor can resolve clicks back to a form-state path. Spread `getBlockProps(block)` on the wrapper; it sets the attribute from the block row's `id`:

```tsx
import { getBlockProps } from '@exportarts/payload-better-editor/client'

export function RenderBlocks({ blocks }) {
  return blocks.map((block) => (
    <div key={block.id} {...getBlockProps(block)}>
      {/* block content */}
    </div>
  ))
}
```

Setting the attribute by hand works just as well: `<div data-better-editor-id={block.id}>`.

Works at arbitrary nesting depth — a click on a block inside a Columns block walks up to the innermost `[data-better-editor-id]` and selects that block.

**Lexical-embedded blocks** — if a block-typed field appears inside a Lexical RichText, wrap each JSX converter the same way:

```tsx
const jsxConverters: JSXConvertersFunction = ({ defaultConverters }) => ({
  ...defaultConverters,
  blocks: {
    banner: ({ node }) => (
      <div data-better-editor-id={node.fields.id}>
        <BannerBlock {...node.fields} />
      </div>
    ),
    // …same for every block type registered in the editor
  },
})
```

> **`blocksField` is unrelated to RichText blocks.** It names only the *top-level document field* the sidebar's Blocks tab targets — your RichText field can be named anything and need not match `blocksField`. Blocks embedded in a RichText are made selectable purely by the `data-better-editor-id` you add in their converters (above); they don't live under `blocksField` or share its name.

**Scope** — the editor resolves `blocks`-field rows. `array`-field rows (e.g. an array of column objects inside a Content block) are not selectable; mark only the rows that live inside a `blocks` field.

### 4. Add the preview bridge to your frontend

The admin never reaches into the iframe. Your frontend renders the hover outlines and the block toolbar itself and talks to the admin via `postMessage`, so the preview may run on a different origin than Payload.

Wrap every top-level and nested block in an element with `data-better-editor-id="<block row id>"`, in your preview route only.

#### Svelte 5

`@exportarts/payload-better-editor/svelte` ships a ready-made component. Install the package in the frontend too; `payload` and `react` are optional peers and stay out of it.

```svelte
<!-- routes/preview/[...path]/+page.svelte -->
<script lang="ts">
  import { PAYLOAD_URL } from '$app/env/public'
  import { BetterEditor, setBlocksEditable } from '@exportarts/payload-better-editor/svelte'

  // Lets block renderers below add their wrapper attribute
  setBlocksEditable()
</script>

<RenderBlocks blocks={doc.content} />
<BetterEditor adminOrigin={PAYLOAD_URL} />
```

```svelte
<!-- RenderBlocks.svelte -->
<script lang="ts">
  import { areBlocksEditable } from '@exportarts/payload-better-editor/svelte'
  const editable = areBlocksEditable()
</script>

{#each blocks as block (block.id)}
  {#if editable}
    <div data-better-editor-id={block.id}><Block {block} /></div>
  {:else}
    <Block {block} />
  {/if}
{/each}
```

`BetterEditor` renders nothing outside the editor's iframe, so it is safe to keep in the route.

#### Example of a block before adding it

When an editor selects a block in the add-block drawer, the preview can show it right where it would go, filled with example data of your frontend. Adding the block or closing the drawer ends it. The example is display only and never ends up in the document.

```svelte
<script lang="ts">
  import { getPendingBlock } from '@exportarts/payload-better-editor/svelte'
  const pending = getPendingBlock()
</script>

{#snippet example(targetId, position)}
  {#if pending.current?.targetId === targetId && pending.current.position === position}
    <Block block={exampleData[pending.current.blockType]} />
  {/if}
{/snippet}

{#each blocks as block (block.id)}
  {@render example(block.id, 'above')}
  <div data-better-editor-id={block.id}><Block {block} /></div>
  {@render example(block.id, 'below')}
{:else}
  {@render example(null, 'below')}
{/each}
```

`targetId` is the block the new one goes next to, null while the blocks field is empty (`position` is `below` then). Leave `data-better-editor-id` off the example, scroll it into view (with `window.scrollTo()`, `scrollIntoView()` would scroll the admin too), and set it apart from the real content, e.g. with a dashed outline. In any other framework, `snapshot.state.pendingBlock` holds the same. Without support for it, nothing is shown until the block is added.

#### Any other framework

`@exportarts/payload-better-editor/preview` has no dependencies and is safe during SSR. `createPreviewBridge()` handles the handshake, origin checks, clicks on blocks, hover tracking and measuring; you render frames and toolbar from its snapshots:

```ts
import { createPreviewBridge, placeToolbar } from '@exportarts/payload-better-editor/preview'

const bridge = createPreviewBridge({
  adminOrigin: 'https://cms.example.com',
  onChange: (snapshot) => {
    // snapshot.active: draw anything at all (false in interact mode)
    // snapshot.selected / snapshot.hovered: viewport boxes for position: fixed frames
    // snapshot.colors, snapshot.outline, snapshot.state.labels / showToolbar
    // snapshot.insertEdge: 'above' | 'below' while the mouse is close to that edge of the selected block
    // placeInsertButton(snapshot.selected, snapshot.insertEdge, size) positions a plus button there
    // placeToolbar(snapshot, snapshot.selected, toolbarSize) positions the toolbar
  },
})

toolbarButton.onclick = () => bridge.action('delete')
insertButton.onclick = () => bridge.action('add-above') // or 'add-below'
// on unmount
bridge.destroy()
```

Mark everything you render for the editor with `data-better-editor-ui`, so the bridge ignores clicks and hovers on it. While the editor owns clicks, `<html>` carries `data-better-editor`, e.g. for a pointer cursor on blocks.

#### Protocol

The bridge implements protocol version 1; types and guards are exported from `/preview` as well:

1. On load, the page posts `{ type: 'better-editor:ready', version: 1 }` to `window.parent` (target origin: the admin's origin).
2. The admin answers with `{ type: 'better-editor:state', version: 1, state }` and re-sends it whenever the selection, the interact mode or the pending block change. `state` holds `selectedId`, `interact`, the hover colours and outline width, `showToolbar`, `toolbarPosition`, the localized button `labels` and the optional `pendingBlock` (`{ blockType, targetId, position }` or null, see above).
3. A click on a block posts `{ type: 'focus-block', id }`; a toolbar or plus button posts `{ type: 'block-action', id, action }` with `action` one of `move-up`, `move-down`, `duplicate`, `add-above`, `add-below`, `delete`.

When implementing it yourself, accept `better-editor:state` only from `window.parent` with the admin's origin (`isStateMessage()`), and pass hover colours through `safeColor()` before they reach CSS. While `state.interact` is true, don't intercept clicks or show affordances.

**Unsaved edits**: the admin also sends Payload's standard `payload-live-preview` messages to the editor iframe. A frontend that subscribes with `@payloadcms/live-preview` (`subscribe()` + `ready()`) therefore re-renders immediately when fields change or blocks are moved, duplicated or deleted.

## Plugin options
Passed to `betterEditor({ … })`:

| Option | Type | Default | Description |
|---|---|---|---|
| `disabled` | `boolean` | `false` | Disable the plugin entirely |
| `collections` | `string[]` \| `Record<slug, { blocksField?: string; defaultOpen?: boolean }>` | `[]` | Collection slugs — or a slug → options record for per-collection settings (e.g. a different `blocksField`) — where the toggle should appear |
| `globals` | `string[]` \| `Record<slug, { blocksField?: string; defaultOpen?: boolean }>` | `[]` | Global slugs, or a slug → options record, where the toggle should appear |
| `blocksField` | `string` | `'layout'` | Default name of the document field holding the top-level blocks array; per-collection overrides in the `collections`/`globals` record take precedence |
| `adminPortalSelector` | `string` | Payload `__main-wrapper` | CSS selector for the admin element the overlay portals into. Override only if the default selector breaks against a future Payload version. Falls back to `<main>` then `<body>`. |
| `storageNamespace` | `string` | `'better-editor'` | Prefix for `localStorage` keys (sidebar width, responsive viewport width) and for the toggle's open/closed Payload preference. Set if multiple instances on the same origin would otherwise collide. |
| `hideToggleLabel` | `boolean` | `false` | Hide the "Open/Close Better Editor" text next to the toggle button's icon, leaving an icon-only button. The accessible `aria-label`/`title` is kept either way. |

### Open the editor by default

The editor's open/closed state is saved per user and per collection/global as a Payload preference, so it survives reloads and new sessions. To open it automatically for users who haven't toggled it yet, set `defaultOpen` on the entity:

```ts
betterEditor({
  collections: { pages: { defaultOpen: true } },
})
```

Once a user opens or closes the editor, their saved choice wins over the default. The editor still only appears when a preview URL resolves. For a new document whose preview URL depends on a slug, the regular edit view shows until the slug is saved, then the editor opens.

### Translations

The plugin ships with these built-in languages:

- English (`en`)
- German (`de`)
- French (`fr`)
- Spanish (`es`)
- Italian (`it`)
- Portuguese (`pt`)
- Dutch (`nl`)
- Polish (`pl`)
- Czech (`cs`)
- Swedish (`sv`)
- Danish (`da`)
- Norwegian Bokmål (`nb`)
- Ukrainian (`uk`)
- Turkish (`tr`)
- Romanian (`ro`)

English is the fallback for any locale without a translation object. A built-in language shows up only when the host app enables that locale in `i18n.supportedLanguages`. All locales except English and German are machine-translated and may contain errors — corrections via PR are welcome.

#### Override individual strings

Set your overrides in `config.i18n.translations` before the plugin entry in `plugins: []`. The plugin deep-merges them so your values take precedence - you only need to supply the keys you want to change:

```ts
import type { BetterEditorTranslations } from '@exportarts/payload-better-editor'

export default buildConfig({
  i18n: {
    translations: {
      en: {
        betterEditor: {
          toggle: { open: 'Open live preview' },
        } satisfies Partial<BetterEditorTranslations>,
      },
    },
  },
  plugins: [betterEditor({ collections: ['pages'] })],
})
```

#### Add a new language

Provide the complete translation object for the new locale under `config.i18n.translations.<locale>.betterEditor`. The plugin leaves all other locales untouched:

```ts
import type { BetterEditorTranslations } from '@exportarts/payload-better-editor'

const fr: BetterEditorTranslations = {
  toggle: { open: 'Ouvrir Better Editor', close: 'Fermer Better Editor' },
  // ... all other keys
}

export default buildConfig({
  i18n: {
    translations: { fr: { betterEditor: fr } },
  },
  plugins: [betterEditor({ collections: ['pages'] })],
})
```

### CSS variable overrides

The overlay and the in-iframe hover toolbar expose two z-index custom properties so consumers can keep their own modals on top:

| Variable | Default | Scope |
|---|---|---|
| `--better-editor-z-overlay` | `50` | Overlay shell (admin document) |
| `--better-editor-z-toolbar` | `2147483647` | Hover-action toolbar (preview iframe document) |

## Editor settings
Editor-wide settings are fixed in code (`BETTER_EDITOR_SETTINGS` in `src/internal/constants.ts`, also exported from the package). There is no admin UI and no global for them.

| Setting | Type | Value | Description |
|---|---|---|---|
| `sidebarPosition` | `'left' \| 'right'` | `'right'` | Side of the overlay the sidebar sits on |
| `forceFullWidthFields` | `boolean` | `true` | Stack sidebar fields vertically by overriding `admin.width` |
| `tabletWidth` | `number` | `800` | Tablet viewport width in px |
| `mobileWidth` | `number` | `400` | Mobile viewport width in px |
| `hoverColorTopLevel` | `string` | `'#3b82f6'` | Outline + tint color for top-level block hover |
| `hoverColorNested` | `string` | `'#f59e0b'` | Outline + tint color for nested block hover |
| `hoverOutlineWidth` | `number` | `2` | Outline width in px |
| `showHoverToolbar` | `boolean` | `true` | Show the floating action toolbar on hovered blocks |
| `hoverToolbarPosition` | `'top-right' \| 'top-left' \| 'bottom-right' \| 'bottom-left'` | `'top-right'` | Toolbar anchor corner |

## Module layout
The plugin source lives under `src/` with the following top-level split:

| Folder | Purpose |
|---|---|
| `admin/` | All Payload admin UI components (`'use client'`). Holds the overlay shell, sidebar tabs, the preview frame, viewport controls, and the block-action UI. |
| `preview/` | Iframe-side bridge — installed into the consumer's preview document. Click-to-focus, hover styles, the hover toolbar controller, and the parent-postMessage protocol. |
| `hooks/` | React hooks shared between admin components (resize, viewport state, focus trap, preview binding/sync, block actions, …). |
| `state/` | Long-lived state contexts (undo/redo history). |
| `providers/` | Top-level overlay provider tree, including the runtime config context (storage namespace, labels). |
| `internal/` | Private utilities: storage, postMessage, path helpers, DOM constants. Not part of the public API. |
| `styles/` | Plain CSS, opted in via `import` side-effects. |
| `index.ts` / `client.ts` | Public entry points (server plugin factory + client UI). |

## Security: iframe trust boundary

The plugin renders the consumer's `admin.preview` URL in an unsandboxed `<iframe>` so the preview can run scripts, render forms, and apply styles normally. That means the preview origin is part of the editor's trust boundary:

- Serve the preview from an origin you control. The admin only accepts messages from the editor iframe's window and the preview URL's origin, and never touches the iframe's DOM. If the preview shares the admin's origin, a compromised preview can still read whatever the admin can read.
- Consider a strong Content-Security-Policy on the preview frontend (`frame-ancestors`, `script-src`).
- Hover colours sent to the preview are validated against a strict regex, so arbitrary CSS can't reach the preview document.

## Troubleshooting

### Clicking blocks in the preview does nothing

The iframe loaded but no `[data-better-editor-id]` elements were found. Spread `getBlockProps(block)` on each block wrapper in your frontend (see step 3 of Setup above), and on each Lexical block converter if you embed blocks in rich text. In dev mode the browser console prints a `[better-editor]` warning when this happens.

### The "Open Better Editor" toggle button is missing

The toggle only renders once `previewURL` resolves through Payload's `useLivePreviewContext`. Two common causes:

- The collection or global has no `admin.preview` configured. Add one (see Setup above).
- The page is brand-new and your `admin.preview(doc => …)` callback returns nothing because required fields like `slug` aren't set yet. Save the document with the required fields first; the toggle appears once it returns a value.

### Click-to-edit, hover styles, and the toolbar do nothing

The preview never connected: your frontend has no preview bridge, or its `better-editor:ready` message didn't reach the admin (wrong target origin). See step 4 of Setup. In dev mode the admin logs a `[better-editor]` warning when the iframe loaded but never sent `better-editor:ready`.

### Sidebar tab is empty when a block should be selected

The plugin walks form-state paths like `layout.0`. Check that:

- `blocksField` matches your document's blocks-field name (default is `'layout'`)
- The selected element's `data-better-editor-id` matches the row's `id` in form state

### The preview doesn't update when I move / duplicate / edit blocks

Block actions change the form state but don't save on their own, and the standard `RefreshRouteOnSave` live-preview helper only re-renders the iframe **on save** (it re-fetches the saved document from the database). So unsaved edits aren't reflected until the document is saved.

- **Recommended:** enable drafts + autosave on the collection (as Payload's website template does) so edits persist and the preview refreshes automatically:

  ```ts
  versions: { drafts: { autosave: { interval: 100 } } }
  ```

- Without autosave, the preview updates each time you save the document.
- To reflect *unsaved* edits without autosave, render the preview with Payload's `useLivePreview` (live data channel) instead of `RefreshRouteOnSave`.

### Multiple plugins are fighting over the document toggle

`betterEditor()` injects into `beforeDocumentControls`. If another plugin appends to the same array, both buttons render in insertion order. Adjust your `plugins: []` order if you want a specific layout.

## Contributing
See [CONTRIBUTING.md](./CONTRIBUTING.md).
