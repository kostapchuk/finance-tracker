export function CloudBackupPlaceholder({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2">
      <div className="flex min-h-11 items-start gap-3">
        <span className="mt-0.5 size-9 shrink-0 rounded-full bg-muted" />
        <div className="min-w-0 flex-1 space-y-2 py-1">
          <div className="h-4 w-40 max-w-full rounded bg-muted" />
          <div className="h-3 w-28 rounded bg-muted" />
        </div>
      </div>
      <div className="min-h-5 max-[375px]:min-h-10">
        <div className="h-3 w-48 max-w-full rounded bg-muted" />
      </div>
      <div className="h-11 w-40 rounded-md bg-muted" />
    </div>
  )
}
