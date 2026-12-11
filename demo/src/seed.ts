import type { Payload } from 'payload'

export const DEMO_USER = { email: 'demo@example.com', password: 'demo' }

const DOCS = 'https://github.com/scorpio-99/payload-better-editor/blob/main/DEVELOPERS.md'

type Link = { label: string; url: string }

const hero = (heading: string, subheading: string) => ({ blockType: 'hero', heading, subheading })
const text = (heading: string, body: string, links: Link[] = []) => ({ blockType: 'text', heading, body, links })
const recording = (name: string, caption: string) => ({ blockType: 'recording', recording: name, caption })
const columns = (...cards: ReturnType<typeof text>[]) => ({ blockType: 'columns', columns: cards })

// Gives a run of blocks the same background, so they read as one section.
const on = (background: 'grey' | 'white', ...blocks: object[]) => blocks.map((block) => ({ ...block, background }))

const pages = [
  {
    title: 'Home',
    slug: 'home',
    layout: [
      hero('Welcome to the Better Editor demo', 'Edit this page visually: click a block, change it, watch it update.'),
      ...on(
        'white',
        text(
          'Start here',
          [
            '1. Press "Open admin" at the top right and open the page "Home".',
            '2. The editor opens by itself. Click any block in the preview.',
            '3. Change it in the sidebar and watch the preview update.',
          ].join('\n'),
        ),
      ),
      ...on(
        'grey',
        columns(
          text('Nothing can break', 'This demo runs only on your computer. Delete the file demo.db to start over.'),
          text('See what it can do', 'The page "Features" in the menu gives a short tour.'),
        ),
      ),
    ],
  },
  {
    title: 'Features',
    slug: 'features',
    layout: [
      hero('What you can do', 'A short tour. Open this page in the editor and try each one.'),

      ...on(
        'white',
        text(
          'Pick a block, edit just that block',
          'The preview shows your real page. Click a block and its fields open next to it, instead of one long form.',
        ),
        recording('overview', 'The editor: preview on the left, the fields of the selected block on the right.'),
      ),

      ...on(
        'grey',
        text('Working with blocks', 'Select a block and a small toolbar appears on it. The same buttons are also in the sidebar.'),
        recording('toolbar', 'The toolbar on a selected block.'),
        columns(
          text('Click to edit', 'Click a block in the preview. Its fields open in the sidebar.'),
          text('Move, copy, delete', 'The toolbar moves a block up or down, duplicates it, adds a block below or deletes it.'),
          text('Undo and redo', 'Made a mistake? Use the two arrows at the top left, or Ctrl+Z (Cmd+Z on a Mac).'),
        ),
      ),

      ...on(
        'white',
        text('See it on every screen', 'Switch between desktop, tablet and phone, or drag the preview to any width.'),
        recording('viewports', 'Switching between screen sizes.'),
        columns(
          text('Phone, tablet, desktop', 'The device buttons above the preview show the page on smaller screens.'),
          text('Use the page like a visitor', 'Switch to interact mode to click links and buttons inside the preview.'),
          text('More room', 'Go fullscreen, hide the sidebar, or drag its edge to make it wider or narrower.'),
        ),
      ),

      ...on(
        'grey',
        text(
          'Options in the code',
          'A few things are decided once by the developer who sets up the site. In this demo they live in the file demo/src/payload.config.ts.',
          [{ label: 'All options in the documentation', url: `${DOCS}#plugin-options` }],
        ),
        columns(
          text('Where the editor shows up', 'Pick which kinds of content get the "Open Better Editor" button. Here it is the pages.'),
          text('Open automatically', 'The editor can open by itself when someone opens a page, instead of waiting for a click. This demo does that.'),
          text('Who may change settings', 'Decide who is allowed to see and change the settings in the admin panel, for example only admins.'),
        ),
      ),

      ...on(
        'white',
        text(
          'Blocks inside blocks',
          'The cards on this page are text blocks inside a "Columns" block. They get a second outline colour, and you can click each one directly. Every block, cards included, also has a "Background" field: try white, grey, dark or blue.',
        ),
      ),
    ],
  },
]

/** Creates the demo user and pages once, on an empty database. */
export const seed = async (payload: Payload): Promise<void> => {
  const { totalDocs } = await payload.count({ collection: 'users' })
  if (totalDocs > 0) return

  await payload.create({ collection: 'users', data: DEMO_USER })
  for (const page of pages) {
    await payload.create({ collection: 'pages', data: { ...page, _status: 'published' } })
  }
  payload.logger.info(`Demo seeded. Login: ${DEMO_USER.email} / ${DEMO_USER.password}`)
}
