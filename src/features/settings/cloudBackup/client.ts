import { createClient } from '@supabase/supabase-js'

function createCloudBackupConnection() {
  const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
  const publishableKey: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return

  try {
    const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
    return {
      storageKey,
      client: createClient(url, publishableKey, { auth: { flowType: 'pkce', storageKey } }),
    }
  } catch {
    console.warn('Cloud backup is unavailable. Check the Supabase configuration.')
    return
  }
}

const connection = createCloudBackupConnection()

export const cloudBackupClient = connection?.client

export async function signOutDeletedCloudAccount(userId: string) {
  if (!connection) return
  const { client, storageKey } = connection
  try {
    const { data } = await client.auth.getSession()
    if (data.session?.user.id !== userId) return
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (!error) return
  } catch {
    // The server already deleted the identity. Clear its local session if logout was unreachable.
  }

  const stored = localStorage.getItem(storageKey)
  if (!stored) return
  const session: { user?: { id?: string } } = JSON.parse(stored)
  if (session.user?.id === userId) {
    localStorage.removeItem(storageKey)
    localStorage.removeItem(`${storageKey}-code-verifier`)
  }
}
