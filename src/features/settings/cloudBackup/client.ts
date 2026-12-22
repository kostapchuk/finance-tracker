import { createClient } from '@supabase/supabase-js'

function createCloudBackupClient() {
  const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
  const publishableKey: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return

  try {
    return createClient(url, publishableKey, { auth: { flowType: 'pkce' } })
  } catch {
    console.warn('Cloud backup is unavailable. Check the Supabase configuration.')
    return
  }
}

export const cloudBackupClient = createCloudBackupClient()
