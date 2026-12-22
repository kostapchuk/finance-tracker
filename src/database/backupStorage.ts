import { db } from './db'

import { buildBackupData } from '@/utils/backup'

const backupTables = [
  db.accounts,
  db.incomeSources,
  db.categories,
  db.transactions,
  db.loans,
  db.customCurrencies,
  db.appVisits,
]

export function readBackupSnapshot() {
  return db.transaction('r', backupTables, async () => {
    const [accounts, incomeSources, categories, transactions, loans, customCurrencies, appVisits] =
      await Promise.all([
        db.accounts.toArray(),
        db.incomeSources.toArray(),
        db.categories.toArray(),
        db.transactions.toArray(),
        db.loans.toArray(),
        db.customCurrencies.toArray(),
        db.appVisits.toArray(),
      ])
    return buildBackupData({
      accounts,
      incomeSources,
      categories,
      transactions,
      loans,
      customCurrencies,
      appVisits,
    })
  })
}
