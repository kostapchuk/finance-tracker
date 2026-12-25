import type { Provider, Session, SupabaseClient } from '@supabase/supabase-js'
import { ChevronRight, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  clearCloudBackupCallback,
  cloudBackupRedirectUrl,
  isCloudBackupCallback,
  isCloudBackupPopupCallback,
  openCloudBackupPopup,
} from '../cloudBackup/callback'
import { cloudBackupClient, signOutDeletedCloudAccount } from '../cloudBackup/client'
import { readBackupSnapshot } from '../cloudBackup/snapshot'
import { useCloudBackupLanguage } from '../cloudBackup/translations'

import { CloudBackupPlaceholder } from './CloudBackupPlaceholder'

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
import { restoreBackupSnapshot, writeCloudSyncAnchor } from '@/database/backupStorage'
import { settingsRepo } from '@/database/repositories'
import { useAppStore } from '@/store/useAppStore'
import { formatBackupVersionError } from '@/utils/backup'
import { cn } from '@/utils/cn'

interface CloudBackup {
  id: number
  created_at: string
}

export function CloudBackupSection({
  dangerZone,
  importTarget,
  onImported,
  onImportBusy,
  localImportBusy,
  localDataGeneration,
}: {
  dangerZone?: HTMLDivElement
  importTarget?: HTMLDivElement
  onImported: () => void
  onImportBusy: (busy: boolean) => void
  localImportBusy: boolean
  localDataGeneration: number
}) {
  const { t } = useCloudBackupLanguage()
  const [session, setSession] = useState<Session | undefined>()
  const [loading, setLoading] = useState(true)

  const [callbackFailed, setCallbackFailed] = useState(false)
  const [accountDeleted, setAccountDeleted] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [inlineRetry, setInlineRetry] = useState(false)
  const popupRef = useRef<Window | undefined>(undefined)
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
    const callback = new URL(location.href)
    if (isCloudBackupCallback(callback)) {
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
        if (isCloudBackupPopupCallback(callback)) globalThis.close()
        sectionRef.current?.scrollIntoView({ block: 'start' })
      })()
    }

    return () => {
      active = false
      listener.data.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!connecting || !popupRef.current || !cloudBackupClient) return

    const auth = cloudBackupClient.auth
    const timer = globalThis.setInterval(() => {
      if (!popupRef.current?.closed) return
      globalThis.clearInterval(timer)
      popupRef.current = undefined
      setConnecting(false)
      void (async () => {
        try {
          const { data } = await auth.getSession()
          if (data.session) {
            setSession(data.session)
            return
          }
        } catch {
          setCallbackFailed(true)
        }
        // If a browser isolated popup storage, retry in the current window.
        setInlineRetry(true)
        setCallbackFailed(true)
      })()
    }, 350)
    return () => globalThis.clearInterval(timer)
  }, [connecting])

  async function connect() {
    if (!cloudBackupClient || popupRef.current) return

    const standalone = matchMedia('(display-mode: standalone)').matches
    const popup = inlineRetry || standalone ? undefined : openCloudBackupPopup()
    popupRef.current = popup
    setConnecting(true)
    setCallbackFailed(false)
    try {
      const { data, error } = await cloudBackupClient.auth.signInWithOAuth({
        // Supabase Auth supports custom provider identifiers beyond the SDK's built-in union.
        provider: 'custom:telegram' as Provider,
        options: { redirectTo: cloudBackupRedirectUrl(Boolean(popup)), skipBrowserRedirect: true },
      })
      if (error) throw error
      if (popup) {
        if (!popup.closed) popup.location.href = data.url
      } else {
        location.assign(data.url)
      }
    } catch {
      popup?.close()
      popupRef.current = undefined
      setCallbackFailed(true)
      setConnecting(false)
    } finally {
      if (!popup) setConnecting(false)
    }
  }

  if (!cloudBackupClient) return

  return (
    <section ref={sectionRef} className="px-4 py-4">
      <h3 className="section-label mb-3">{t('cloudBackup')}</h3>
      <div className="min-h-40 space-y-2 rounded-xl bg-secondary/50 p-4">
        {loading && <CloudBackupPlaceholder label={t('cloudBackupLoading')} />}
        {!loading && !session && (
          <CloudBackupSignIn
            connecting={connecting}
            failed={callbackFailed}
            disabled={localImportBusy}
            onConnect={() => void connect()}
          />
        )}
        {accountDeleted && !session && <p role="status">{t('cloudBackupDeleted')}</p>}
        {!loading && session && (
          <CloudProtection
            key={session.user.id}
            client={cloudBackupClient}
            session={session}
            dangerZone={dangerZone}
            importTarget={importTarget}
            onImported={onImported}
            onImportBusy={onImportBusy}
            localImportBusy={localImportBusy}
            localDataGeneration={localDataGeneration}
            onAccountDeleted={() => {
              setAccountDeleted(true)
              setSession((current) => (current?.user.id === session.user.id ? undefined : current))
            }}
          />
        )}
      </div>
      {!loading &&
        !session &&
        importTarget &&
        createPortal(
          <div className="space-y-2 border-t border-border pt-3">
            <h4 className="font-medium">{t('backupImportCloud')}</h4>
            <CloudBackupSignIn
              connecting={connecting}
              failed={callbackFailed}
              disabled={localImportBusy}
              onConnect={() => void connect()}
            />
          </div>,
          importTarget
        )}
    </section>
  )
}

function CloudBackupSignIn({
  connecting,
  failed,
  disabled,
  onConnect,
}: {
  connecting: boolean
  failed: boolean
  disabled: boolean
  onConnect: () => void
}) {
  const { t } = useCloudBackupLanguage()

  return (
    <div className="space-y-3">
      <p className="text-sm">{t('cloudBackupSignInHint')}</p>
      <p className="text-sm text-muted-foreground">{t('cloudBackupPrivacy')}</p>
      <Button type="button" disabled={connecting || disabled} onClick={onConnect}>
        {t(connecting ? 'cloudBackupConnecting' : 'cloudBackupSignIn')}
      </Button>
      {failed && !connecting && <p role="alert">{t('cloudBackupSignInFailed')}</p>}
    </div>
  )
}

interface CloudState {
  latest?: CloudBackup
  anchorId?: number
  restoredOlderCopy?: boolean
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
    restoredOlderCopy: anchor?.userId === userId && anchor.restoredOlderCopy,
  }
}

type CloudNotice = 'saved' | 'restored' | 'empty' | 'failed'

function CloudProtection({
  client,
  session,
  dangerZone,
  importTarget,
  onImported,
  onImportBusy,
  localImportBusy,
  localDataGeneration,
  onAccountDeleted,
}: {
  client: SupabaseClient
  session: Session
  dangerZone?: HTMLDivElement
  importTarget?: HTMLDivElement
  onImported: () => void
  onImportBusy: (busy: boolean) => void
  localImportBusy: boolean
  localDataGeneration: number
  onAccountDeleted: () => void
}) {
  const { language, t } = useCloudBackupLanguage()
  const userId = session.user.id
  const profileName: unknown = session.user.user_metadata.name
  const displayName =
    typeof profileName === 'string' && profileName.trim()
      ? profileName
      : t('cloudBackupTelegramAccount')
  const [cloud, setCloud] = useState<CloudState>()
  const [busy, setBusy] = useState(false)
  const [checkedGeneration, setCheckedGeneration] = useState<number>()
  const [notice, setNotice] = useState<CloudNotice>()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [confirmation, setConfirmation] = useState('')

  const loaded = checkedGeneration === localDataGeneration
  const latest = loaded ? cloud?.latest : undefined
  const mustRestore = Boolean(latest && latest.id !== cloud?.anchorId)
  const isFresh = Boolean(
    latest &&
    !mustRestore &&
    !cloud?.restoredOlderCopy &&
    now - Date.parse(latest.created_at) < 86_400_000
  )
  const needsAttention = loaded && Boolean(latest) && !isFresh
  let syncStatus = t('cloudBackupLoading')
  if (loaded) {
    if (!cloud) syncStatus = t('cloudBackupUnknown')
    else if (mustRestore) syncStatus = t('cloudBackupDeviceNotSynced')
    else if (cloud.restoredOlderCopy) syncStatus = t('cloudBackupOlderRestored')
    else if (latest) syncStatus = t(isFresh ? 'cloudBackupFresh' : 'cloudBackupStale')
    else syncStatus = t('cloudBackupEmpty')
  }
  const deletePhrase = t('cloudBackupDeletePhrase')

  useEffect(() => {
    let active = true
    void readCloudState(client, userId)
      .then((state) => {
        if (active) setCloud(state)
      })
      .catch(() => {
        if (active) {
          setCloud(undefined)
          setNotice('failed')
        }
      })
      .finally(() => {
        if (active) setCheckedGeneration(localDataGeneration)
      })
    return () => {
      active = false
    }
  }, [client, userId, localDataGeneration])

  useEffect(() => {
    const timer = globalThis.setInterval(() => setNow(Date.now()), 60_000)
    return () => globalThis.clearInterval(timer)
  }, [])

  async function run(action: () => Promise<CloudNotice | void>) {
    setBusy(true)
    try {
      setNotice((await action()) ?? undefined)
    } catch {
      setNotice('failed')
    } finally {
      setBusy(false)
    }
  }

  async function sync(): Promise<CloudNotice | void> {
    const expected = await readCloudState(client, userId)
    const { snapshot, anchor, generation } = await readBackupSnapshot()
    const anchorId = anchor?.userId === userId ? anchor.backupId : undefined
    setCloud({
      latest: expected.latest,
      anchorId,
      restoredOlderCopy: anchor?.userId === userId && anchor.restoredOlderCopy,
    })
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
      return 'empty'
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
    setNow(Date.now())
    return 'saved'
  }

  async function restore(selected: CloudBackup, headId: number) {
    onImportBusy(true)
    try {
      const expected = await readCloudState(client, userId)
      if (expected.latest?.id !== headId) return false

      const { data, error } = await client
        .from('cloud_backups')
        .select('snapshot')
        .eq('user_id', userId)
        .eq('id', selected.id)
        .maybeSingle<{ snapshot: unknown }>()
      if (error) throw error
      if (!data) return false
      const { data: auth } = await client.auth.getSession()
      if (auth.session?.user.id !== userId) throw new Error('Account changed')

      // The chosen version may be older than the head. Future uploads still compare against the
      // head the user saw when selecting a version.
      const restoredOlderCopy = selected.id !== headId
      await restoreBackupSnapshot(data.snapshot, { userId, backupId: headId, restoredOlderCopy })
      await useAppStore.getState().loadAllData()
      setCloud({ latest: expected.latest, anchorId: headId, restoredOlderCopy })
      setNotice('restored')
      onImported()
      return true
    } finally {
      onImportBusy(false)
    }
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
    setDeleteOpen(false)
    setConfirmation('')
    setNotice(undefined)
  }

  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' })
  const lastSyncDate = latest ? new Date(latest.created_at) : new Date(now)

  return (
    <>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
            isFresh && 'bg-success/15 text-success',
            needsAttention && 'bg-destructive/15 text-destructive',
            !isFresh && !needsAttention && 'bg-muted text-muted-foreground'
          )}
        >
          <RefreshCw className={cn('size-5', busy && 'motion-safe:animate-spin')} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {displayName} · {t('cloudBackupLinked')}
          </p>
          <p
            role="status"
            className={cn(
              'min-h-10 text-sm sm:min-h-5',
              isFresh && 'text-success',
              needsAttention && 'text-destructive',
              !isFresh && !needsAttention && 'text-muted-foreground'
            )}
          >
            {syncStatus}
          </p>
          {notice === 'saved' && (
            <p className="sr-only" role="status">
              {t('cloudBackupSaved')}
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0"
          aria-label={t('cloudBackupSignOut')}
          disabled={busy || localImportBusy}
          onClick={() =>
            void run(async () => {
              const { error } = await client.auth.signOut({ scope: 'local' })
              if (error) throw error
            })
          }
        >
          <LogOut className="size-5 text-destructive" aria-hidden />
        </Button>
      </div>
      <p
        className={cn(
          'min-h-5 text-sm text-muted-foreground max-[375px]:min-h-10',
          !latest && 'invisible'
        )}
      >
        {t('cloudBackupLastSync')}{' '}
        <time
          className="whitespace-nowrap"
          dateTime={latest?.created_at ?? lastSyncDate.toISOString()}
        >
          {dateFormat.format(lastSyncDate)}
        </time>
      </p>
      <Button
        type="button"
        disabled={busy || !loaded || mustRestore}
        onClick={() => void run(sync)}
      >
        {t(busy ? 'processing' : 'cloudBackupSave')}
      </Button>
      {notice === 'restored' && <p role="status">{t('cloudBackupRestored')}</p>}
      {notice === 'empty' && <p role="status">{t('cloudBackupNothingToSync')}</p>}
      {!deleteOpen && notice === 'failed' && <p role="alert">{t('cloudBackupFailed')}</p>}
      {importTarget &&
        createPortal(
          <CloudImportChoices
            client={client}
            userId={userId}
            onRestore={restore}
            disabled={busy || localImportBusy}
          />,
          importTarget
        )}
      {dangerZone &&
        createPortal(
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDeleteOpen(true)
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
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !busy) closeDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('cloudBackupDelete')}</DialogTitle>
            <DialogDescription>{t('cloudBackupDeleteWarning')}</DialogDescription>
          </DialogHeader>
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

          {notice === 'failed' && <p role="alert">{t('cloudBackupFailed')}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={closeDialog}>
              {t('cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy || confirmation.trim() !== deletePhrase}
              onClick={() => void run(deleteAccount)}
            >
              {busy ? t('processing') : t('cloudBackupDeleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function fetchCloudCopies(client: SupabaseClient, userId: string) {
  return client
    .from('cloud_backups')
    .select('id, created_at')
    .eq('user_id', userId)
    .order('id', { ascending: false })
    .limit(3)
    .returns<CloudBackup[]>()
}

function CloudImportChoices({
  client,
  userId,
  onRestore,
  disabled,
}: {
  client: SupabaseClient
  userId: string
  onRestore: (copy: CloudBackup, headId: number) => Promise<boolean>
  disabled: boolean
}) {
  const { language, t } = useCloudBackupLanguage()
  const [copies, setCopies] = useState<CloudBackup[]>()
  const [selected, setSelected] = useState<CloudBackup>()
  const [restoring, setRestoring] = useState(false)
  const [notice, setNotice] = useState<'changed' | 'failed'>()
  const [versionError, setVersionError] = useState<string>()
  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium' })

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data, error } = await fetchCloudCopies(client, userId)
        if (!active) return
        if (error) throw error
        setCopies(data)
      } catch {
        if (active) setNotice('failed')
      }
    })()
    return () => {
      active = false
    }
  }, [client, userId])

  async function restore() {
    const head = copies?.[0]
    if (!selected || !head) return
    setRestoring(true)
    setNotice(undefined)
    setVersionError(undefined)
    try {
      if (await onRestore(selected, head.id)) return
      setSelected(undefined)
      const { data, error } = await fetchCloudCopies(client, userId)
      if (error) throw error
      setCopies(data)
      setNotice('changed')
    } catch (error) {
      const message = formatBackupVersionError(error, t)
      if (message) setVersionError(message)
      else setNotice('failed')
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <h4 className="font-medium">{t('backupImportCloud')}</h4>
      {!copies && !notice && <p role="status">{t('cloudBackupLoading')}</p>}
      {copies?.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('backupImportNoCloud')}</p>
      )}
      {selected ? (
        <div className="space-y-2">
          <p className="text-sm">{dateFormat.format(new Date(selected.created_at))}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={restoring}
              onClick={() => {
                setSelected(undefined)
                setVersionError(undefined)
                setNotice(undefined)
              }}
            >
              {t('cancel')}
            </Button>
            <Button type="button" disabled={disabled || restoring} onClick={() => void restore()}>
              {t(restoring ? 'processing' : 'cloudBackupRestore')}
            </Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {copies?.map((copy) => (
            <li key={copy.id}>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-between"
                disabled={disabled}
                onClick={() => {
                  setSelected(copy)
                  setNotice(undefined)
                  setVersionError(undefined)
                }}
              >
                <time dateTime={copy.created_at}>
                  {dateFormat.format(new Date(copy.created_at))}
                </time>
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {notice === 'changed' && <p role="alert">{t('cloudBackupRestoreChanged')}</p>}
      {notice === 'failed' && <p role="alert">{t('cloudBackupFailed')}</p>}
      {versionError && <p role="alert">{versionError}</p>}
    </div>
  )
}
