import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({ createClient: sdk.createClient }))

const storageKey = 'sb-backup-test-auth-token'

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://backup-test.example')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'publishable')
  sdk.createClient.mockReturnValue({
    auth: { getSession: sdk.getSession, signOut: sdk.signOut },
  })
  sdk.getSession.mockResolvedValue({ data: { session: { user: { id: 'alice' } } } })
  sdk.signOut.mockResolvedValue({ error: undefined })
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

function persistSession(userId: string) {
  localStorage.setItem(storageKey, JSON.stringify({ user: { id: userId } }))
  localStorage.setItem(`${storageKey}-code-verifier`, 'verifier')
}

describe('cloud backup client', () => {
  it('uses the project-specific storage key and PKCE', async () => {
    const { cloudBackupClient } = await import('./client')
    expect(cloudBackupClient).toBeDefined()
    expect(sdk.createClient).toHaveBeenCalledWith('https://backup-test.example', 'publishable', {
      auth: { flowType: 'pkce', storageKey },
    })
  })

  it('leaves cloud backup disabled without Supabase credentials', async () => {
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    const { cloudBackupClient, signOutDeletedCloudAccount } = await import('./client')
    expect(cloudBackupClient).toBeUndefined()
    await signOutDeletedCloudAccount('alice')
    expect(sdk.createClient).not.toHaveBeenCalled()
  })

  it('ignores a malformed project URL without breaking Settings', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubEnv('VITE_SUPABASE_URL', 'invalid')
    const { cloudBackupClient } = await import('./client')
    expect(cloudBackupClient).toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('signs out the deleted owner from the local browser', async () => {
    const { signOutDeletedCloudAccount } = await import('./client')
    await signOutDeletedCloudAccount('alice')
    expect(sdk.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('leaves a different active session alone', async () => {
    persistSession('bob')
    sdk.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'bob' } } } })
    const { signOutDeletedCloudAccount } = await import('./client')
    await signOutDeletedCloudAccount('alice')
    expect(sdk.signOut).not.toHaveBeenCalled()
    expect(localStorage.getItem(storageKey)).toContain('bob')
  })

  it.each(['error response', 'connection failure'])(
    'clears the deleted account credentials after a logout %s',
    async (failure) => {
      persistSession('alice')
      if (failure === 'error response') {
        sdk.signOut.mockResolvedValueOnce({ error: new Error('Rejected') })
      } else {
        sdk.signOut.mockRejectedValueOnce(new Error('Offline'))
      }
      const { signOutDeletedCloudAccount } = await import('./client')
      await signOutDeletedCloudAccount('alice')
      expect(localStorage.getItem(storageKey)).toBeNull()
      expect(localStorage.getItem(`${storageKey}-code-verifier`)).toBeNull()
    }
  )

  it('does not erase credentials if the stored account changed during logout', async () => {
    persistSession('alice')
    sdk.signOut.mockImplementationOnce(async () => {
      persistSession('bob')
      return { error: new Error('Offline') }
    })
    const { signOutDeletedCloudAccount } = await import('./client')
    await signOutDeletedCloudAccount('alice')
    expect(localStorage.getItem(storageKey)).toContain('bob')
  })
})
