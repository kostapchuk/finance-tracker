import Dexie, { type EntityTable } from 'dexie'

import type {
  Account,
  IncomeSource,
  Category,
  Transaction,
  Loan,
  AppSettings,
  CustomCurrency,
  AppVisit,
} from './types'

import { roundMoney } from '@/utils/money'

const db = new Dexie('FinanceTrackerDB') as Dexie & {
  accounts: EntityTable<Account, 'id'>
  incomeSources: EntityTable<IncomeSource, 'id'>
  categories: EntityTable<Category, 'id'>
  transactions: EntityTable<Transaction, 'id'>
  loans: EntityTable<Loan, 'id'>
  settings: EntityTable<AppSettings, 'id'>
  customCurrencies: EntityTable<CustomCurrency, 'id'>
  appVisits: EntityTable<AppVisit, 'id'>
}

db.version(1).stores({
  accounts: '++id, name, type, currency, createdAt',
  incomeSources: '++id, name, createdAt',
  categories: '++id, name, createdAt',
  transactions: '++id, type, date, accountId, categoryId, incomeSourceId, loanId, createdAt',
  loans: '++id, type, status, personName, accountId, createdAt',
  settings: '++id',
})

db.version(2).stores({
  accounts: '++id, name, type, currency, createdAt',
  incomeSources: '++id, name, createdAt',
  categories: '++id, name, createdAt',
  transactions: '++id, type, date, accountId, categoryId, incomeSourceId, loanId, createdAt',
  loans: '++id, type, status, personName, accountId, createdAt',
  settings: '++id',
  customCurrencies: '++id, code, createdAt',
})

db.version(3)
  .stores({
    accounts: '++id, name, type, currency, createdAt',
    incomeSources: '++id, name, createdAt',
    categories: '++id, name, createdAt',
    transactions: '++id, type, date, accountId, categoryId, incomeSourceId, loanId, createdAt',
    loans: '++id, type, status, personName, accountId, createdAt',
    settings: '++id',
    customCurrencies: '++id, code, createdAt',
    investments: null, // Delete table
  })
  .upgrade(async (tx) => {
    // Clear investments table before deletion (if it exists from v2)
    try {
      const count = await tx.table('investments').count()
      if (count > 0) {
        await tx.table('investments').clear()
      }
    } catch {
      // Table doesn't exist, ignore error
    }
  })

db.version(4).stores({
  accounts: '++id, name, type, currency, createdAt',
  incomeSources: '++id, name, createdAt',
  categories: '++id, name, createdAt',
  transactions: '++id, type, date, accountId, categoryId, incomeSourceId, loanId, createdAt',
  loans: '++id, type, status, personName, accountId, createdAt',
  settings: '++id',
  customCurrencies: '++id, code, createdAt',
  appVisits: '++id, &date',
})

function roundAccountBalance(balance: number, type: Account['type']): number {
  return type === 'crypto' ? balance : roundMoney(balance)
}

db.accounts.hook('creating', (_id, account) => {
  account.balance = roundAccountBalance(account.balance, account.type)
})

db.accounts.hook('updating', (changes: Partial<Account>, _id, account) => {
  if (changes.balance === undefined && changes.type === undefined) return
  return {
    balance: roundAccountBalance(changes.balance ?? account.balance, changes.type ?? account.type),
  }
})

export { db }

/** Bulk-inserts records into a table, skipping the call when there's nothing to insert. */
export async function restoreTable<T extends { id?: number }>(
  table: EntityTable<T, 'id'>,
  records: T[]
): Promise<void> {
  if (records.length > 0) await table.bulkAdd(records)
}

export type {
  Account,
  IncomeSource,
  Category,
  Transaction,
  Loan,
  AppSettings,
  CustomCurrency,
  AppVisit,
} from './types'
