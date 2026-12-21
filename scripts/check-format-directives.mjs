import { spawnSync } from 'node:child_process'

const check = spawnSync(
  'git',
  [
    'grep',
    '--untracked',
    '-nE',
    '(//|/\\*|<!--|^[[:space:]]*\\*)[[:space:]]*prettier-ignore([[:space:]]|[-*]|$)',
    '--',
    'src',
    'scripts',
    'landing',
    ':(exclude)*.md',
  ],
  { stdio: 'inherit' }
)

if (check.status !== 1) {
  throw new Error('Formatting directive check failed. Remove Prettier ignore comments.')
}
