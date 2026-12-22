import type { Provider, Session, SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'

import {
  clearCloudBackupCallback,
  cloudBackupRedirectUrl,
  isCloudBackupCallback,
} from '../cloudBackup/callback'
import { cloudBackupClient } from '../cloudBackup/client'

import { Button } from '@/components/ui/button'
import { readBackupSnapshot } from '@/database/backupStorage'
import { useLanguage } from '@/hooks/useLanguage'
import { downloadFile } from '@/utils/downloadFile'

interface BackupVersion {
  id: number
  created_at: string
}

function fetchVersions(client: SupabaseClient, userId: string) {
  return client
    .from('cloud_backups')
    .select('id, created_at')
    .eq('user_id', userId)
    .order('id', { ascending: false })
    .limit(3)
    .returns<BackupVersion[]>()
}

export function CloudBackupSection() {
  const { t } = useLanguage()
  const [session, setSession] = useState<Session | undefined>()
  const [loading, setLoading] = useState(true)

  const [callbackFailed, setCallbackFailed] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!cloudBackupClient) return

    const auth = cloudBackupClient.auth
    const listener = auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? undefined)
      setLoading(false)
    })

    let active = true
    if (isCloudBackupCallback(new URL(location.href))) {
      void (async () => {
        let failed = false
        try {
          const { error } = await auth.initialize()
          const { data } = await auth.getSession()
          failed = Boolean(error) || !data.session
        } catch {
          failed = true
        }
        if (!active) return
        setCallbackFailed(failed)
        setLoading(false)
        clearCloudBackupCallback()
        sectionRef.current?.scrollIntoView({ block: 'start' })
      })()
    }

    return () => {
      active = false
      listener.data.subscription.unsubscribe()
    }
  }, [])

  if (!cloudBackupClient) return

  return (
    <section ref={sectionRef} className="px-4 py-4">
      <h3 className="section-label mb-3">{t('cloudBackup')}</h3>
      <div className="space-y-3 rounded-xl bg-secondary/50 p-4">
        {loading && <p role="status">{t('cloudBackupLoading')}</p>}
        {!loading && !session && (
          <CloudBackupSignIn client={cloudBackupClient} callbackFailed={callbackFailed} />
        )}
        {!loading && session && (
          <CloudBackupVersions key={session.user.id} client={cloudBackupClient} session={session} />
        )}
      </div>
    </section>
  )
}

function CloudBackupSignIn({
  client,
  callbackFailed,
}: {
  client: SupabaseClient
  callbackFailed: boolean
}) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function signIn() {
    setBusy(true)
    setFailed(false)
    try {
      const { error } = await client.auth.signInWithOAuth({
        // Supabase Auth supports custom provider identifiers beyond the SDK's built-in union.
        provider: 'custom:telegram' as Provider,
        options: { redirectTo: cloudBackupRedirectUrl() },
      })
      if (error) throw error
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('cloudBackupSignInHint')}</p>
      <Button type="button" disabled={busy} onClick={() => void signIn()}>
        {t('cloudBackupSignIn')}
      </Button>
      {(failed || (callbackFailed && !busy)) && <p role="alert">{t('cloudBackupSignInFailed')}</p>}
    </div>
  )
}

function CloudBackupVersions({ client, session }: { client: SupabaseClient; session: Session }) {
  const { language, t } = useLanguage()
  const userId = session.user.id
  const profileName: unknown = session.user.user_metadata.name
  const displayName =
    typeof profileName === 'string' && profileName.trim()
      ? profileName
      : t('cloudBackupTelegramAccount')
  const [versions, setVersions] = useState<BackupVersion[]>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)

  async function listVersions() {
    const { data, error } = await fetchVersions(client, userId)
    if (error) throw error
    setVersions(data)
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    setSaved(false)
    setRefreshFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    const snapshot = await readBackupSnapshot()
    const { error } = await client.rpc('save_cloud_backup', {
      p_snapshot: snapshot,
      p_expected_user: userId,
    })
    if (error) throw error
    setSaved(true)
    try {
      await listVersions()
    } catch {
      setRefreshFailed(true)
    }
  }

  async function download(version: BackupVersion) {
    const { data, error } = await client
      .from('cloud_backups')
      .select('snapshot')
      .eq('user_id', userId)
      .eq('id', version.id)
      .single<{ snapshot: unknown }>()
    if (error) throw error
    const { data: auth } = await client.auth.getSession()
    if (auth.session?.user.id !== userId) return

    downloadFile(
      JSON.stringify(data.snapshot, undefined, 2),
      'application/json',
      `finance-tracker-backup-${version.created_at.slice(0, 10)}-${version.id}.json`
    )
  }

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data, error } = await fetchVersions(client, userId)
        if (error) throw error
        if (active) setVersions(data)
      } catch {
        if (active) setFailed(true)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [client, userId])

  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <>
      <p className="break-all text-sm text-muted-foreground">{displayName}</p>
      <p className="text-sm text-muted-foreground">{t('cloudBackupVersionsHint')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || loading} onClick={() => void run(save)}>
          {t('cloudBackupSave')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || loading}
          onClick={() => void run(listVersions)}
        >
          {t('cloudBackupRefresh')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const { error } = await client.auth.signOut({ scope: 'local' })
              if (error) throw error
            })
          }
        >
          {t('cloudBackupSignOut')}
        </Button>
      </div>
      {saved && <p role="status">{t('cloudBackupSaved')}</p>}
      {failed && <p role="alert">{t('cloudBackupFailed')}</p>}
      {refreshFailed && <p role="alert">{t('cloudBackupRefreshFailed')}</p>}
      {versions?.length === 0 && <p>{t('cloudBackupEmpty')}</p>}
      {versions && versions.length > 0 && (
        <ul className="space-y-2">
          {versions.map((version) => (
            <li key={version.id} className="flex flex-wrap items-center justify-between gap-2">
              <time dateTime={version.created_at}>
                {dateFormat.format(new Date(version.created_at))}
              </time>
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={() => void run(() => download(version))}
              >
                {t('downloadBackup')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
