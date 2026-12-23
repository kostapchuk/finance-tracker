const callbackParam = 'cloud-backup'

export function isCloudBackupCallback(url: URL) {
  return url.searchParams.get(callbackParam) === '1' || isCloudBackupPopupCallback(url)
}

export function isCloudBackupPopupCallback(url: URL) {
  return url.searchParams.get(callbackParam) === 'popup'
}

export function cloudBackupRedirectUrl(popup: boolean) {
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set(callbackParam, popup ? 'popup' : '1')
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

export function openCloudBackupPopup() {
  const popup = globalThis.open('about:blank', '_blank', 'popup,width=440,height=680')
  // Disown the opener before this page visits an external authentication provider.
  if (popup) popup.opener = null
  return popup ?? undefined
}
