import { existsSync, readdirSync } from 'node:fs'

const assets = new URL('./dist/assets/', import.meta.url)
const cloudBackup = 'dist/assets/CloudBackupSection-*.js'
const hasCloudBackup =
  existsSync(assets) &&
  readdirSync(assets).some((file) => file.startsWith('CloudBackupSection-') && file.endsWith('.js'))

export default [
  {
    name: 'JS',
    path: ['dist/assets/*.js', '!dist/assets/vendor-analytics-*.js', '!' + cloudBackup],
    gzip: true,
    limit: '200 kB',
  },
  {
    name: 'Analytics (lazy-loaded)',
    path: 'dist/assets/vendor-analytics-*.js',
    gzip: true,
    limit: '110 kB',
  },
  ...(hasCloudBackup
    ? [{ name: 'Cloud backup (optional)', path: cloudBackup, gzip: true, limit: '55 kB' }]
    : []),
  { name: 'CSS', path: 'dist/assets/*.css', gzip: true, limit: '10 kB' },
]
