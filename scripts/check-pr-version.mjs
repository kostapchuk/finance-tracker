import { readFileSync } from 'node:fs'

function stableVersion(version) {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error(`Expected a stable version, received ${version}`)
  }
  return version.split('.').map((part) => BigInt(part))
}

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'))
const base = JSON.parse(readFileSync(0, 'utf8'))
const [major, minor, patch] = stableVersion(base.version)
stableVersion(manifest.version)

const allowed = [`${major}.${minor}.${patch + 1n}`, `${major}.${minor + 1n}.0`, `${major + 1n}.0.0`]
if (!allowed.includes(manifest.version)) {
  throw new Error(
    `Expected one version bump from ${base.version}. Allowed versions are ${allowed.join(', ')}.`
  )
}
if (lock.version !== manifest.version || lock.packages?.['']?.version !== manifest.version) {
  throw new Error('The package-lock.json root version must match package.json.')
}
