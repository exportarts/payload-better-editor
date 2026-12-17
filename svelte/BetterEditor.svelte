<!--
	Preview side of the editor: when the page runs inside the editor's iframe, it
	outlines blocks on hover, marks the selected block with a toolbar and reports
	clicks and toolbar actions to the admin. Renders nothing anywhere else.

	Usage (preview route only):
	  <BetterEditor adminOrigin="https://cms.example.com" />
	and wrap each block in `<div data-better-editor-id={block.id}>`.
-->
<script lang="ts">
	import { onMount } from 'svelte'
	import {
		createPreviewBridge,
		placeToolbar,
		type BlockAction,
		type BlockBox,
		type PreviewBridge,
		type PreviewSnapshot,
	} from '@exportarts/payload-better-editor/preview'
	import { connectPendingBlock } from './context.svelte.js'

	type Props = {
		/** URL or origin of the Payload admin. */
		adminOrigin: string
	}

	let { adminOrigin }: Props = $props()

	const setPendingBlock = connectPendingBlock()

	const ACTIONS: { action: BlockAction; path: string }[] = [
		{ action: 'move-up', path: 'm18 15-6-6-6 6' },
		{ action: 'move-down', path: 'm6 9 6 6 6-6' },
		{
			action: 'duplicate',
			path: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
		},
		{ action: 'add', path: 'M5 12h14M12 5v14' },
		{
			action: 'delete',
			path: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
		},
	]

	let snapshot = $state<PreviewSnapshot | null>(null)
	let bridge: PreviewBridge | undefined
	let toolbarWidth = $state(0)
	let toolbarHeight = $state(0)

	const colorOf = (box: BlockBox) =>
		box.nested ? snapshot!.colors.nested : snapshot!.colors.topLevel

	const toolbarPos = $derived(
		snapshot?.selected
			? placeToolbar(snapshot, snapshot.selected, { width: toolbarWidth, height: toolbarHeight })
			: null,
	)

	onMount(() => {
		bridge = createPreviewBridge({
			adminOrigin,
			onChange: (next) => {
				snapshot = next
				setPendingBlock(next.state?.pendingBlock ?? null)
			},
		})
		return () => bridge?.destroy()
	})
</script>

{#if snapshot?.active}
	{#if snapshot.hovered}
		{@const box = snapshot.hovered}
		<div
			data-better-editor-ui
			class="bee-frame"
			style:top="{box.top}px"
			style:left="{box.left}px"
			style:width="{box.width}px"
			style:height="{box.height}px"
			style:--bee-color={colorOf(box)}
			style:--bee-outline="{snapshot.outline}px"
			aria-hidden="true"
		></div>
	{/if}

	{#if snapshot.selected}
		{@const box = snapshot.selected}
		<div
			data-better-editor-ui
			class="bee-frame bee-frame--selected"
			style:top="{box.top}px"
			style:left="{box.left}px"
			style:width="{box.width}px"
			style:height="{box.height}px"
			style:--bee-color={colorOf(box)}
			style:--bee-outline="{snapshot.outline}px"
			aria-hidden="true"
		></div>

		{#if snapshot.state?.showToolbar && toolbarPos}
			{@const labels = snapshot.state.labels}
			<div
				data-better-editor-ui
				bind:offsetWidth={toolbarWidth}
				bind:offsetHeight={toolbarHeight}
				class="bee-toolbar"
				style:top="{toolbarPos.top}px"
				style:left="{toolbarPos.left}px"
				style:--bee-color={colorOf(box)}
				role="toolbar"
			>
				{#each ACTIONS as { action, path } (action)}
					<button
						type="button"
						aria-label={labels[action]}
						title={labels[action]}
						data-action={action}
						onclick={() => bridge?.action(action)}
					>
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d={path} />
						</svg>
					</button>
				{/each}
			</div>
		{/if}
	{/if}
{/if}

<style>
	/* Pointer cursor on blocks while the editor owns clicks (ACTIVE_ATTR, BLOCK_ID_ATTR) */
	:global(html[data-better-editor] [data-better-editor-id]) {
		cursor: pointer;
	}

	.bee-frame {
		position: fixed;
		z-index: 2147483646;
		pointer-events: none;
		box-shadow: inset 0 0 0 var(--bee-outline) var(--bee-color);
		background: color-mix(in srgb, var(--bee-color) 6%, transparent);
	}

	.bee-frame--selected {
		background: color-mix(in srgb, var(--bee-color) 10%, transparent);
	}

	.bee-toolbar {
		position: fixed;
		z-index: 2147483647;
		display: inline-flex;
		gap: 2px;
		padding: 3px;
		border-radius: 4px;
		background: var(--bee-color);
		color: #fff;
		box-shadow: 0 4px 12px rgb(0 0 0 / 0.18);
	}

	.bee-toolbar button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: 0;
		border-radius: 3px;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.bee-toolbar button:hover {
		background: rgb(255 255 255 / 0.18);
	}

	.bee-toolbar button[data-action='delete']:hover {
		background: rgb(0 0 0 / 0.25);
	}
</style>
