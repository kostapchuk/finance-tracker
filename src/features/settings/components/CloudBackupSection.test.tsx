import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CloudBackupSection } from './CloudBackupSection'

import { writeCloudSyncAnchor } from '@/database/backupStorage'
import { accountRepo, settingsRepo } from '@/database/repositories'
import { resetDbAndStore } from '@/test/db'

const api = vi.hoisted(() => ({
  auth: {
    initialize: vi.fn(),
    onAuthStateChange: vi.fn(),
    getSession: vi.fn(),
    signInWithOAuth: vi.fn(),
  },
  from: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('../cloudBackup/client', () => ({
  cloudBackupClient: api,
  signOutDeletedCloudAccount: api.signOut,
}))

vi.mock('../cloudBackup/translations', () => ({
  useCloudBackupLanguage: () => ({ language: 'en', t: (key: string) => key }),
}))

interface CloudRow {
  id: number
  created_at: string
  snapshot?: unknown
}

const session = { user: { id: 'alice', user_metadata: { name: 'Alice' } } }
const timestamp = (hours = 0) => new Date(Date.now() - hours * 3_600_000).toISOString()
const account = { type: 'cash' as const, currency: 'USD', color: '#000000', balance: 25 }
let rows: CloudRow[]
let queryError: Error | undefined
let emitSession: (event: string, value?: typeof session) => void
let popup: { closed: boolean; opener?: object; location: { href: string }; close: () => void }

beforeEach(async () => {
  vi.resetAllMocks()
  await resetDbAndStore()
  localStorage.setItem('finance-tracker-onboarding-completed', 'true')
  history.replaceState(undefined, '', '/')
  rows = []
  queryError = undefined
  popup = {
    closed: false,
    opener: {},
    location: { href: 'about:blank' },
    close: vi.fn(),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false }))
  )
  vi.stubGlobal(
    'open',
    vi.fn(() => popup)
  )
  vi.stubGlobal('close', vi.fn())
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    value: vi.fn(),
    configurable: true,
  })
  api.auth.onAuthStateChange.mockImplementation((subscriber: typeof emitSession) => {
    emitSession = subscriber
    subscriber('INITIAL_SESSION', session)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  api.auth.initialize.mockResolvedValue({ error: undefined })
  api.auth.getSession.mockResolvedValue({ data: { session } })
  api.auth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://telegram.example' } })
  api.signOut.mockImplementation(async () => {})
  api.from.mockImplementation(() => {
    let count = rows.length
    let rowId: number | undefined
    const result = () =>
      rows.filter((row) => rowId === undefined || row.id === rowId).slice(0, count)
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn((column: string, value: number) => {
        if (column === 'id') rowId = value
        return query
      }),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn((limit: number) => {
        count = limit
        return query
      }),
      maybeSingle: vi.fn(async () => ({ data: result()[0], error: queryError })),
      returns: vi.fn(async () => ({ data: result(), error: queryError })),
    }
    return query
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
})

function show(overrides: Partial<Parameters<typeof CloudBackupSection>[0]> = {}) {
  const importTarget = document.createElement('div')
  const dangerZone = document.createElement('div')
  const onImported = vi.fn()
  const onImportBusy = vi.fn()
  const rendered = render(
    <CloudBackupSection
      importTarget={importTarget}
      dangerZone={dangerZone}
      onImported={onImported}
      onImportBusy={onImportBusy}
      localImportBusy={false}
      localDataGeneration={0}
      {...overrides}
    />
  )
  return {
    ...rendered,
    imports: within(importTarget),
    danger: within(dangerZone),
    onImported,
    onImportBusy,
  }
}

async function clickSync() {
  const sync = screen.getByRole('button', { name: 'cloudBackupSave' })
  await waitFor(() => expect(sync).toBeEnabled())
  fireEvent.click(sync)
}

describe('Telegram connection', () => {
  it('navigates the popup without giving Telegram an opener and updates after the popup closes', async () => {
    api.auth.onAuthStateChange.mockImplementationOnce((subscriber: typeof emitSession) => {
      subscriber('INITIAL_SESSION')
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    show()
    fireEvent.click(screen.getByRole('button', { name: 'cloudBackupSignIn' }))
    expect(globalThis.open).toHaveBeenCalledWith(
      'about:blank',
      '_blank',
      'popup,width=440,height=680'
    )
    expect(popup.opener).toBeNull()
    await waitFor(() => expect(popup.location.href).toBe('https://telegram.example'))
    expect(api.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'custom:telegram',
      options: {
        redirectTo: expect.stringContaining('cloud-backup=popup'),
        skipBrowserRedirect: true,
      },
    })
    popup.closed = true
    expect(await screen.findByText('Alice · cloudBackupLinked')).toBeVisible()
  })

  it('lets the user try again after Telegram rejects sign-in', async () => {
    api.auth.onAuthStateChange.mockImplementationOnce((subscriber: typeof emitSession) => {
      subscriber('INITIAL_SESSION')
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    api.auth.signInWithOAuth.mockResolvedValueOnce({ error: new Error('Rejected') })
    show()
    fireEvent.click(screen.getByRole('button', { name: 'cloudBackupSignIn' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('cloudBackupSignInFailed')
    expect(popup.close).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'cloudBackupSignIn' })).toBeEnabled()
  })

  it('cleans the callback URL and closes the popup after completing the exchange', async () => {
    history.replaceState(undefined, '', '/?cloud-backup=popup&code=temporary&keep=1#error')
    show()
    await waitFor(() => expect(globalThis.close).toHaveBeenCalledOnce())
    expect(api.auth.initialize).toHaveBeenCalledOnce()
    expect(location.search).toBe('?keep=1')
    expect(location.hash).toBe('')
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('reports callback errors without treating the browser as authenticated', async () => {
    history.replaceState(undefined, '', '/?cloud-backup=1&error=access_denied')
    api.auth.onAuthStateChange.mockImplementationOnce((subscriber: typeof emitSession) => {
      subscriber('INITIAL_SESSION')
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    api.auth.initialize.mockRejectedValueOnce(new Error('Invalid callback'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('cloudBackupSignInFailed')
    await waitFor(() => expect(location.search).toBe(''))
    expect(globalThis.close).not.toHaveBeenCalled()
  })
})

describe('cloud sync', () => {
  it('saves finance data and records the cloud revision on this device', async () => {
    await accountRepo.create({ ...account, name: 'Wallet' })
    const saved = { id: 8, created_at: timestamp() }
    api.rpc.mockReturnValue({ single: async () => ({ data: saved }) })
    show()
    expect(await screen.findByText('cloudBackupEmpty')).toBeVisible()
    await clickSync()

    expect(await screen.findByText('cloudBackupFresh')).toHaveClass('text-success')
    expect(api.rpc).toHaveBeenCalledWith('save_cloud_backup', {
      p_expected_user: 'alice',
      p_snapshot: expect.objectContaining({
        accounts: [expect.objectContaining({ name: 'Wallet' })],
      }),
    })
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor).toEqual({ userId: 'alice', backupId: 8 })
  })

  it('marks an old copy as stale and includes the expected revision on sync', async () => {
    await accountRepo.create({ ...account, name: 'Wallet' })
    await writeCloudSyncAnchor({ userId: 'alice', backupId: 7 })
    rows = [{ id: 7, created_at: timestamp(25) }]
    api.rpc.mockReturnValue({ single: async () => ({ error: { code: 'offline' } }) })
    show()
    expect(await screen.findByText('cloudBackupStale')).toHaveClass('text-destructive')
    await clickSync()
    expect(await screen.findByRole('alert')).toHaveTextContent('cloudBackupFailed')
    expect(api.rpc).toHaveBeenCalledWith(
      'save_cloud_backup',
      expect.objectContaining({ p_expected_backup: 7 })
    )
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor?.backupId).toBe(7)
  })

  it('blocks empty uploads and displays that there is no finance data to sync', async () => {
    show()
    await clickSync()
    expect(await screen.findByText('cloudBackupNothingToSync')).toBeVisible()
    expect(api.rpc).not.toHaveBeenCalled()
  })

  it('refreshes after a conflicting upload instead of overwriting newer cloud data', async () => {
    await accountRepo.create({ ...account, name: 'Wallet' })
    displayConflict()
    const { imports } = show()
    expect(await imports.findByText('backupImportNoCloud')).toHaveTextContent('backupImportNoCloud')
    await clickSync()
    expect(await screen.findByText('cloudBackupDeviceNotSynced')).toBeVisible()
    expect(screen.getByRole('button', { name: 'cloudBackupSave' })).toBeDisabled()
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor).toBeUndefined()
  })

  it('keeps the local anchor invalidated when an import replaces data during a save', async () => {
    await accountRepo.create({ ...account, name: 'Wallet' })
    api.rpc.mockReturnValue({
      single: async () => {
        await writeCloudSyncAnchor()
        return { data: { id: 8, created_at: timestamp() } }
      },
    })
    show()
    await clickSync()
    expect(await screen.findByText('cloudBackupDeviceNotSynced')).toBeVisible()
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor).toBeUndefined()
  })

  it('shows an unknown status when the cloud cannot be queried', async () => {
    queryError = new Error('Unavailable')
    show({ importTarget: undefined })
    expect(await screen.findByText('cloudBackupUnknown')).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('cloudBackupFailed')
  })
})

function displayConflict() {
  api.rpc.mockReturnValue({
    single: async () => {
      rows = [{ id: 8, created_at: timestamp() }]
      return { error: { code: 'P0002' } }
    },
  })
}

describe('cloud restore and deletion', () => {
  it('restores a selected older copy after confirmation and preserves the current remote head as the sync base', async () => {
    await accountRepo.create({ ...account, name: 'Temporary local data' })
    rows = [
      { id: 9, created_at: timestamp() },
      {
        id: 8,
        created_at: timestamp(2),
        snapshot: {
          version: 1,
          accounts: [{ ...account, id: 10, name: 'Recovered' }],
          transactions: [],
        },
      },
    ]
    const { imports, onImported, onImportBusy } = show()
    const [, older] = await imports.findAllByRole('button')
    fireEvent.click(older)
    fireEvent.click(imports.getByRole('button', { name: 'cancel' }))
    expect(onImported).not.toHaveBeenCalled()
    const [, olderCopy] = await imports.findAllByRole('button')
    fireEvent.click(olderCopy)
    fireEvent.click(imports.getByRole('button', { name: 'cloudBackupRestore' }))

    expect(await screen.findByText('cloudBackupOlderRestored')).toBeVisible()
    expect(screen.getByText('cloudBackupRestored')).toBeVisible()
    expect(await accountRepo.getAll()).toMatchObject([{ id: 10, name: 'Recovered' }])
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor).toEqual({
      userId: 'alice',
      backupId: 9,
      restoredOlderCopy: true,
    })
    expect(onImported).toHaveBeenCalledOnce()
    expect(onImportBusy.mock.calls).toEqual([[true], [false]])
  })

  it('requires selecting again when cloud data changes before confirming', async () => {
    rows = [{ id: 8, created_at: timestamp(2) }]
    const { imports, onImported } = show()
    fireEvent.click(await imports.findByRole('button'))
    rows = [{ id: 9, created_at: timestamp() }, ...rows]
    fireEvent.click(imports.getByRole('button', { name: 'cloudBackupRestore' }))

    expect(await imports.findByRole('alert')).toHaveTextContent('cloudBackupRestoreChanged')
    expect(imports.getAllByRole('button')).toHaveLength(2)
    expect(onImported).not.toHaveBeenCalled()
  })

  it('blocks cloud restoration during a local import', async () => {
    rows = [{ id: 8, created_at: timestamp() }]
    const { imports } = show({ localImportBusy: true })
    expect(await imports.findByRole('button')).toBeDisabled()
  })

  it('keeps local data when the user confirms account deletion', async () => {
    await accountRepo.create({ ...account, name: 'Wallet' })
    await writeCloudSyncAnchor({ userId: 'alice', backupId: 8 })
    rows = [{ id: 8, created_at: timestamp() }]
    api.rpc.mockResolvedValue({ error: undefined })
    const { danger } = show()
    await screen.findByText('cloudBackupFresh')
    fireEvent.click(danger.getByRole('button', { name: 'cloudBackupDelete' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('button', { name: 'cloudBackupDeleteConfirm' })).toBeDisabled()
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'wrong phrase' } })
    expect(dialog.getByRole('button', { name: 'cloudBackupDeleteConfirm' })).toBeDisabled()
    fireEvent.click(dialog.getByRole('button', { name: 'cancel' }))
    expect(api.rpc).not.toHaveBeenCalled()
    fireEvent.click(danger.getByRole('button', { name: 'cloudBackupDelete' }))
    const confirmation = within(screen.getByRole('dialog'))
    expect(confirmation.getByRole('textbox')).toHaveValue('')
    fireEvent.change(confirmation.getByRole('textbox'), {
      target: { value: 'cloudBackupDeletePhrase' },
    })
    fireEvent.click(confirmation.getByRole('button', { name: 'cloudBackupDeleteConfirm' }))

    expect(await screen.findByText('cloudBackupDeleted')).toBeVisible()
    expect(api.rpc).toHaveBeenCalledWith('delete_cloud_account', { p_expected_user: 'alice' })
    expect(api.signOut).toHaveBeenCalledWith('alice')
    const settings = await settingsRepo.get()
    expect(settings?.cloudSyncAnchor).toBeUndefined()
    expect(await accountRepo.getAll()).toMatchObject([{ name: 'Wallet' }])
  })

  it('does not sign out or clear local state when account deletion fails', async () => {
    api.rpc.mockResolvedValue({ error: new Error('Unavailable') })
    const { danger } = show()
    await screen.findByText('cloudBackupEmpty')
    fireEvent.click(danger.getByRole('button', { name: 'cloudBackupDelete' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'cloudBackupDeletePhrase' } })
    fireEvent.click(dialog.getByRole('button', { name: 'cloudBackupDeleteConfirm' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('cloudBackupFailed')
    expect(api.signOut).not.toHaveBeenCalled()
    expect(screen.getByText('Alice · cloudBackupLinked')).toBeVisible()
    act(() => emitSession('SIGNED_OUT'))
    expect(screen.getByRole('button', { name: 'cloudBackupSignIn' })).toBeEnabled()
  })
})
