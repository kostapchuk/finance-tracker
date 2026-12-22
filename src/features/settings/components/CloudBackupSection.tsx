import type { Provider, Session, SupabaseClient } from '@supabase/supabase-js'
import { ChevronRight, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  clearCloudBackupCallback,
  cloudBackupRedirectUrl,
  isCloudBackupCallback,
} from '../cloudBackup/callback'
import { cloudBackupClient, signOutDeletedCloudAccount } from '../cloudBackup/client'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  readBackupSnapshot,
  restoreBackupSnapshot,
  writeCloudSyncAnchor,
} from '@/database/backupStorage'
import { settingsRepo } from '@/database/repositories'
import { useLanguage } from '@/hooks/useLanguage'
import { useAppStore } from '@/store/useAppStore'

interface CloudBackup {
  id: number
  created_at: string
}

export function CloudBackupSection({ dangerZone }: { dangerZone?: HTMLDivElement }) {
  const { t } = useLanguage()
  const [session, setSession] = useState<Session | undefined>()
  const [loading, setLoading] = useState(true)

  const [callbackFailed, setCallbackFailed] = useState(false)
  const [accountDeleted, setAccountDeleted] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!cloudBackupClient) return

    const auth = cloudBackupClient.auth
    const listener = auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? undefined)
      if (nextSession) setAccountDeleted(false)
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
        {accountDeleted && !session && <p role="status">{t('cloudBackupDeleted')}</p>}
        {!loading && session && (
          <CloudProtection
            key={session.user.id}
            client={cloudBackupClient}
            session={session}
            dangerZone={dangerZone}
            onAccountDeleted={() => {
              setAccountDeleted(true)
              setSession((current) => (current?.user.id === session.user.id ? undefined : current))
            }}
          />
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

interface CloudState {
  latest?: CloudBackup
  anchorId?: number
}

async function readCloudState(client: SupabaseClient, userId: string): Promise<CloudState> {
  const [{ data, error }, settings] = await Promise.all([
    client
      .from('cloud_backups')
      .select('id, created_at')
      .eq('user_id', userId)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<CloudBackup>(),
    settingsRepo.get(),
  ])
  if (error) throw error
  const anchor = settings?.cloudSyncAnchor
  return {
    latest: data ?? undefined,
    anchorId: anchor?.userId === userId ? anchor.backupId : undefined,
  }
}

function CloudProtection({
  client,
  session,
  dangerZone,
  onAccountDeleted,
}: {
  client: SupabaseClient
  session: Session
  dangerZone?: HTMLDivElement
  onAccountDeleted: () => void
}) {
  const { language, t } = useLanguage()
  const userId = session.user.id
  const profileName: unknown = session.user.user_metadata.name
  const displayName =
    typeof profileName === 'string' && profileName.trim()
      ? profileName
      : t('cloudBackupTelegramAccount')
  const [cloud, setCloud] = useState<CloudState>()
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [notice, setNotice] = useState<'saved' | 'restored' | 'empty' | 'changed' | 'failed'>()
  const [dialog, setDialog] = useState<'restore' | 'delete'>()
  const [confirmation, setConfirmation] = useState('')

  const latest = cloud?.latest
  const mustRestore = Boolean(latest && latest.id !== cloud?.anchorId)
  const deletePhrase = t('cloudBackupDeletePhrase')

  useEffect(() => {
    let active = true
    void readCloudState(client, userId)
      .then((state) => {
        if (active) setCloud(state)
      })
      .catch(() => {
        if (active) setNotice('failed')
      })
      .finally(() => {
        if (active) setLoaded(true)
      })
    return () => {
      active = false
    }
  }, [client, userId])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setNotice(undefined)
    try {
      await action()
    } catch {
      setNotice('failed')
    } finally {
      setBusy(false)
    }
  }

  async function sync() {
    const expected = await readCloudState(client, userId)
    const { snapshot, anchor, generation } = await readBackupSnapshot()
    const anchorId = anchor?.userId === userId ? anchor.backupId : undefined
    setCloud({ latest: expected.latest, anchorId })
    if (expected.latest && expected.latest.id !== anchorId) return

    if (
      [
        snapshot.accounts,
        snapshot.transactions,
        snapshot.categories,
        snapshot.loans,
        snapshot.incomeSources,
        snapshot.customCurrencies,
      ].every((records) => records.length === 0)
    ) {
      setNotice('empty')
      return
    }

    const { data: saved, error } = await client
      .rpc('save_cloud_backup', {
        p_snapshot: snapshot,
        p_expected_user: userId,
        ...(expected.latest && { p_expected_backup: expected.latest.id }),
      })
      .single<CloudBackup>()
    if (error?.code === 'P0002') {
      setCloud(await readCloudState(client, userId))
      return
    }
    if (error) throw error
    const anchored = await writeCloudSyncAnchor({ userId, backupId: saved.id }, generation)
    setCloud({ latest: saved, anchorId: anchored ? saved.id : undefined })
    setNotice('saved')
  }

  async function restore() {
    if (!latest) return
    const { data, error } = await client
      .from('cloud_backups')
      .select('id, created_at, snapshot')
      .eq('user_id', userId)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<CloudBackup & { snapshot: unknown }>()
    if (error) throw error
    if (!data) {
      setCloud({ latest: undefined })
      setDialog(undefined)
      return
    }
    const current = { id: data.id, created_at: data.created_at }
    if (latest.id !== current.id) {
      setCloud({ latest: current, anchorId: cloud?.anchorId })
      setNotice('changed')
      return
    }
    const { data: auth } = await client.auth.getSession()
    if (auth.session?.user.id !== userId) throw new Error('Account changed')

    await restoreBackupSnapshot(data.snapshot, { userId, backupId: latest.id })
    await useAppStore.getState().loadAllData()
    setCloud({ latest, anchorId: latest.id })
    setDialog(undefined)
    setNotice('restored')
  }

  async function deleteAccount() {
    const { error } = await client.rpc('delete_cloud_account', { p_expected_user: userId })
    if (error) throw error

    try {
      const settings = await settingsRepo.get()
      if (settings?.cloudSyncAnchor?.userId === userId) {
        await writeCloudSyncAnchor(undefined, settings.cloudSyncGeneration ?? 0)
      }
    } finally {
      try {
        await signOutDeletedCloudAccount(userId)
      } finally {
        onAccountDeleted()
      }
    }
  }

  function closeDialog() {
    setDialog(undefined)
    setConfirmation('')
    setNotice(undefined)
  }

  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <>
      <p className="text-sm text-muted-foreground">{t('cloudBackupLinked')}</p>
      <p className="break-all font-medium">{displayName}</p>
      {latest && (
        <p className="text-sm text-muted-foreground">
          {t('cloudBackupLastSync')}{' '}
          <time dateTime={latest.created_at}>{dateFormat.format(new Date(latest.created_at))}</time>
        </p>
      )}
      {!loaded && <p role="status">{t('cloudBackupLoading')}</p>}
      {cloud && !latest && <p className="text-sm text-muted-foreground">{t('cloudBackupEmpty')}</p>}
      {mustRestore && (
        <p className="text-sm text-muted-foreground">{t('cloudBackupRestoreFirst')}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {cloud && !mustRestore && (
          <Button type="button" disabled={busy} onClick={() => void run(sync)}>
            {t('cloudBackupSave')}
          </Button>
        )}
        {latest && (
          <Button
            type="button"
            variant={mustRestore ? 'default' : 'outline'}
            disabled={busy}
            onClick={() => {
              setDialog('restore')
              setNotice(undefined)
            }}
          >
            {t('cloudBackupRestore')}
          </Button>
        )}
        {loaded && !cloud && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setCloud(await readCloudState(client, userId))
              })
            }
          >
            {t('cloudBackupRefresh')}
          </Button>
        )}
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
      {busy && <p role="status">{t('processing')}</p>}
      {notice === 'saved' && <p role="status">{t('cloudBackupSaved')}</p>}
      {notice === 'restored' && <p role="status">{t('cloudBackupRestored')}</p>}
      {notice === 'empty' && <p role="status">{t('cloudBackupNothingToSync')}</p>}
      {!dialog && notice === 'failed' && <p role="alert">{t('cloudBackupFailed')}</p>}
      {dangerZone &&
        createPortal(
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDialog('delete')
              setNotice(undefined)
            }}
            className="mt-2 w-full flex items-center justify-between gap-2 p-4 bg-destructive/10 border border-destructive/30 rounded-xl text-destructive disabled:opacity-50"
          >
            <span className="flex items-center gap-3 text-left">
              <Trash2 className="h-5 w-5 shrink-0" />
              {t('cloudBackupDelete')}
            </span>
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>,
          dangerZone
        )}

      <Dialog
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open && !busy) closeDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t(dialog === 'delete' ? 'cloudBackupDelete' : 'cloudBackupRestore')}
            </DialogTitle>
            <DialogDescription>
              {t(dialog === 'delete' ? 'cloudBackupDeleteWarning' : 'cloudBackupRestoreWarning')}
            </DialogDescription>
          </DialogHeader>
          {dialog === 'delete' && (
            <label className="block space-y-2">
              <span>
                {t('cloudBackupDeleteType')} <strong>{deletePhrase}</strong>
              </span>
              <Input
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
                disabled={busy}
              />
            </label>
          )}
          {dialog === 'restore' && latest && (
            <p className="text-sm">{dateFormat.format(new Date(latest.created_at))}</p>
          )}
          {notice === 'changed' && <p role="alert">{t('cloudBackupRestoreChanged')}</p>}
          {notice === 'failed' && <p role="alert">{t('cloudBackupFailed')}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={closeDialog}>
              {t('cancel')}
            </Button>
            <Button
              type="button"
              variant={dialog === 'delete' ? 'destructive' : 'default'}
              disabled={busy || (dialog === 'delete' && confirmation.trim() !== deletePhrase)}
              onClick={() => void run(dialog === 'delete' ? deleteAccount : restore)}
            >
              {busy
                ? t('processing')
                : t(dialog === 'delete' ? 'cloudBackupDeleteConfirm' : 'cloudBackupRestore')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
