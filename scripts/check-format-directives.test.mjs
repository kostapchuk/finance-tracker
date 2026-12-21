// @vitest-environment node

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, expect, it } from 'vitest'

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-format-directives.mjs')
const directive = 'prettier-ignore'
let repo

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'finance-format-'))
  execFileSync('git', ['init', '-q'], { cwd: repo })
  mkdirSync(join(repo, 'src'))
  mkdirSync(join(repo, 'landing'))
})

afterEach(() => {
  rmSync(repo, { recursive: true, force: true })
})

it.each([
  ['src/example.ts', `// ${directive}`],
  ['src/example.ts', `/*\n${directive}\n*/`],
  ['src/example.ts', `/*\n * ${directive}\n */`],
  ['landing/index.html', `<!--\n${directive}\n-->`],
  ['landing/index.html', `<!-- ${directive}-attribute -->`],
])('rejects a formatter directive in %s', (path, comment) => {
  writeFileSync(join(repo, path), comment)
  const result = spawnSync(process.execPath, [script], { cwd: repo, encoding: 'utf8' })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain(`${path}: Remove the Prettier ignore directive.`)
})

it('allows mentions that are not directives and ignores Markdown', () => {
  writeFileSync(join(repo, 'src/example.ts'), `export const name = "${directive}"\n`)
  writeFileSync(join(repo, 'src/example.md'), `<!-- ${directive} -->\n`)
  const result = spawnSync(process.execPath, [script], { cwd: repo, encoding: 'utf8' })
  expect(result.status).toBe(0)
})
