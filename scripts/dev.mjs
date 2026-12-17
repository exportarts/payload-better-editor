// Rebuilds the package into the existing dist after every change
import { spawnSync } from 'node:child_process'
import { watch } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
let timer

function build() {
  const { status } = spawnSync('pnpm', ['build'], { cwd: root, encoding: 'utf8', stdio: 'pipe' })
  console.log(status === 0 ? 'Rebuilt' : 'Build failed, run `pnpm build` for the errors')
}

for (const dir of ['src', 'svelte']) {
  watch(path.join(root, dir), { recursive: true }, () => {
    clearTimeout(timer)
    timer = setTimeout(build, 200)
  })
}
console.log('Watching for changes')
