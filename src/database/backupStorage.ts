import { db, restoreTable } from './db'
import { settingsRepo } from './repositories'
import { normalizeTransactionAmounts } from './transactionAmounts'
import type { CloudSyncAnchor } from './types'

import { parseBackupData } from '@/utils/backup'
import { roundCurrencyAmount } from '@/utils/money'

export const backupTables = [
  db.accounts,
  db.incomeSources,
  db.categories,
  db.transactions,
  db.loans,
  db.customCurrencies,
  db.appVisits,
]

export async function restoreBackupSnapshot(raw: unknown, anchor?: CloudSyncAnchor) {
  const data = parseBackupData(raw, db.verno)

  await db.transaction('rw', [...backupTables, db.settings], async () => {
    await db.accounts.clear()
    await db.incomeSources.clear()
    await db.categories.clear()
    await db.transactions.clear()
    await db.loans.clear()
    await db.customCurrencies.clear()
    await db.appVisits.clear()

    // IDs from the backup are preserved (not regenerated) so that
    // foreign keys like transaction.accountId / categoryId /
    // incomeSourceId / loanId and loan.accountId keep pointing at the
    // right records. Tables are cleared above, so reusing the
    // original IDs is safe.
    await restoreTable(db.accounts, data.accounts)
    await restoreTable(db.incomeSources, data.incomeSources)
    await restoreTable(db.categories, data.categories)
    await restoreTable(
      db.loans,
      data.loans.map((loan) => ({
        ...loan,
        amount: roundCurrencyAmount(loan.amount, loan.currency),
        paidAmount: roundCurrencyAmount(loan.paidAmount, loan.currency),
      }))
    )
    await restoreTable(
      db.transactions,
      await Promise.all(
        data.transactions.map((transaction) => normalizeTransactionAmounts(transaction))
      )
    )
    await restoreTable(db.customCurrencies, data.customCurrencies)
    await restoreTable(db.appVisits, data.appVisits)
    await writeCloudSyncAnchor(anchor)
  })
}

export function writeCloudSyncAnchor(anchor?: CloudSyncAnchor, expectedGeneration?: number) {
  return db.transaction('rw', db.settings, async () => {
    const settings = await settingsRepo.get()
    const generation = settings?.cloudSyncGeneration ?? 0
    if (expectedGeneration !== undefined && expectedGeneration !== generation) return false

    await settingsRepo.update({
      cloudSyncAnchor: anchor,
      cloudSyncGeneration: generation + 1,
      defaultCurrency: settings?.defaultCurrency ?? 'BYN',
    })
    return true
  })
}
