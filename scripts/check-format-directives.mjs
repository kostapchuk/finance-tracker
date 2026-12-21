import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const check = spawnSync(
  'git',
  [
    'grep',
    '--untracked',
    '-IlzF',
    'prettier-ignore',
    '--',
    'src',
    'scripts',
    'landing',
    ':(exclude)*.md',
  ],
  { encoding: 'utf8' }
)

if (check.error) throw check.error
if (check.status !== 0 && check.status !== 1) {
  throw new Error(`Could not search for formatting directives. ${check.stderr}`)
}

const directive = /(?:\/\/[^\S\r\n]*|(?:\/\*|<!--)\s*(?:\*[^\S\r\n]*)?)prettier-ignore\b/
for (const path of check.stdout.split('\0').filter(Boolean)) {
  if (directive.test(readFileSync(path, 'utf8'))) {
    console.error(`${path}: Remove the Prettier ignore directive.`)
    process.exitCode = 1
  }
}
