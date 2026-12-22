const callbackParam = 'cloud-backup'

export function isCloudBackupCallback(url: URL) {
  return url.searchParams.get(callbackParam) === '1'
}

export function cloudBackupRedirectUrl() {
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set(callbackParam, '1')
  return url.href
}

export function clearCloudBackupCallback() {
  const url = new URL(location.href)
  if (!isCloudBackupCallback(url)) return

  for (const param of [callbackParam, 'code', 'error', 'error_code', 'error_description']) {
    url.searchParams.delete(param)
  }
  url.hash = ''
  history.replaceState(history.state, '', url.href)
}
