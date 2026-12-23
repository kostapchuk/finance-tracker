import { backupTables } from '@/database/backupStorage'
import { db } from '@/database/db'
import { settingsRepo } from '@/database/repositories'
import { buildBackupData } from '@/utils/backup'

export function readBackupSnapshot() {
  return db.transaction('r', [...backupTables, db.settings], async () => {
    const [
      accounts,
      incomeSources,
      categories,
      transactions,
      loans,
      customCurrencies,
      appVisits,
      settings,
    ] = await Promise.all([
      db.accounts.toArray(),
      db.incomeSources.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.loans.toArray(),
      db.customCurrencies.toArray(),
      db.appVisits.toArray(),
      settingsRepo.get(),
    ])
    return {
      snapshot: buildBackupData({
        schemaVersion: db.verno,
        accounts,
        incomeSources,
        categories,
        transactions,
        loans,
        customCurrencies,
        appVisits,
      }),
      anchor: settings?.cloudSyncAnchor,
      generation: settings?.cloudSyncGeneration ?? 0,
    }
  })
}
