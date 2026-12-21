import {
  db,
  type Account,
  type IncomeSource,
  type Category,
  type Transaction,
  type Loan,
  type AppSettings,
  type CustomCurrency,
  type AppVisit,
} from './db'
import type { LoanStatus } from './types'

import { roundCurrencyAmount } from '@/utils/money'

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Account Repository
export const accountRepo = {
  async getAll() {
    const items = await db.accounts.toArray()
    return items.toSorted(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name)
    )
  },

  async getById(id: number) {
    return db.accounts.get(id)
  },

  async create(account: Omit<Account, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.accounts.add({
      ...account,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<Account, 'id' | 'createdAt'>>) {
    return db.accounts.update(id, {
      ...updates,
      updatedAt: new Date(),
    })
  },

  async updateBalance(id: number, amount: number) {
    const account = await db.accounts.get(id)
    if (!account) return
    return db.accounts.update(id, {
      balance: account.balance + amount,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.accounts.delete(id)
  },
}

// Income Source Repository
export const incomeSourceRepo = {
  async getAll() {
    const items = await db.incomeSources.toArray()
    return items.toSorted(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name)
    )
  },

  async getById(id: number) {
    return db.incomeSources.get(id)
  },

  async create(source: Omit<IncomeSource, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.incomeSources.add({
      ...source,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<IncomeSource, 'id' | 'createdAt'>>) {
    return db.incomeSources.update(id, {
      ...updates,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.incomeSources.delete(id)
  },
}

// Category Repository
export const categoryRepo = {
  async getAll() {
    const items = await db.categories.toArray()
    return items.toSorted(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name)
    )
  },

  async getById(id: number) {
    return db.categories.get(id)
  },

  async create(category: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.categories.add({
      ...category,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<Category, 'id' | 'createdAt'>>) {
    return db.categories.update(id, {
      ...updates,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.categories.delete(id)
  },
}

// Transaction Repository
export const transactionRepo = {
  async getAll() {
    return db.transactions.orderBy('date').reverse().toArray()
  },

  async getById(id: number) {
    return db.transactions.get(id)
  },

  async getByDateRange(startDate: Date, endDate: Date) {
    return db.transactions.where('date').between(startDate, endDate).reverse().toArray()
  },

  async getByLoan(loanId: number) {
    return db.transactions.where('loanId').equals(loanId).reverse().toArray()
  },

  async create(transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.transactions.add({
      ...transaction,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>) {
    return db.transactions.update(id, {
      ...updates,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.transactions.delete(id)
  },
}

// Loan Repository
export const loanRepo = {
  async getAll() {
    return db.loans.orderBy('createdAt').reverse().toArray()
  },

  async getById(id: number) {
    return db.loans.get(id)
  },

  async create(loan: Omit<Loan, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.loans.add({
      ...loan,
      amount: roundCurrencyAmount(loan.amount, loan.currency),
      paidAmount: roundCurrencyAmount(loan.paidAmount, loan.currency),
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<Loan, 'id' | 'createdAt'>>) {
    const loan =
      updates.amount === undefined && updates.paidAmount === undefined
        ? undefined
        : await db.loans.get(id)
    const currency = updates.currency ?? loan?.currency
    const amount =
      updates.amount === undefined ? undefined : roundCurrencyAmount(updates.amount, currency)
    const paidAmount =
      updates.paidAmount === undefined
        ? undefined
        : roundCurrencyAmount(updates.paidAmount, currency)
    // Changing the principal can move the loan across the paid threshold
    let status = updates.status
    if (loan && amount !== undefined && status === undefined) {
      const paid = paidAmount ?? loan.paidAmount
      if (paid >= amount) status = 'fully_paid'
      else status = paid > 0 ? 'partially_paid' : 'active'
    }
    return db.loans.update(id, {
      ...updates,
      ...(amount !== undefined && { amount }),
      ...(paidAmount !== undefined && { paidAmount }),
      ...(status && { status }),
      updatedAt: new Date(),
    })
  },

  async recordPayment(id: number, amount: number) {
    const loan = await db.loans.get(id)
    if (!loan) return

    const newPaidAmount = roundCurrencyAmount(loan.paidAmount + amount, loan.currency)
    let status: LoanStatus = 'partially_paid'

    if (newPaidAmount >= loan.amount) {
      status = 'fully_paid'
    }

    return db.loans.update(id, {
      paidAmount: newPaidAmount,
      status,
      updatedAt: new Date(),
    })
  },

  async reversePayment(id: number, amount: number) {
    const loan = await db.loans.get(id)
    if (!loan) return

    const newPaidAmount = roundCurrencyAmount(Math.max(0, loan.paidAmount - amount), loan.currency)
    let status: LoanStatus = 'active'

    if (newPaidAmount > 0 && newPaidAmount < loan.amount) {
      status = 'partially_paid'
    } else if (newPaidAmount >= loan.amount) {
      status = 'fully_paid'
    }

    return db.loans.update(id, {
      paidAmount: newPaidAmount,
      status,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.loans.delete(id)
  },
}

// Settings Repository
export const settingsRepo = {
  async get() {
    const settings = await db.settings.toArray()
    return settings[0] || undefined
  },

  async create(settings: Omit<AppSettings, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.settings.add({
      ...settings,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(updates: Partial<Omit<AppSettings, 'id' | 'createdAt'>>) {
    return db.transaction('rw', db.settings, async () => {
      const settings = await db.settings.toCollection().first()
      const now = new Date()
      if (settings?.id !== undefined) {
        return db.settings.update(settings.id, { ...updates, updatedAt: now })
      }
      if (updates.defaultCurrency !== undefined) {
        await db.settings.add({
          ...updates,
          defaultCurrency: updates.defaultCurrency,
          createdAt: now,
          updatedAt: now,
        })
      }
      return
    })
  },
}

// Custom Currency Repository
export const customCurrencyRepo = {
  async getAll() {
    return db.customCurrencies.orderBy('code').toArray()
  },

  async getById(id: number) {
    return db.customCurrencies.get(id)
  },

  async create(currency: Omit<CustomCurrency, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date()
    return db.customCurrencies.add({
      ...currency,
      createdAt: now,
      updatedAt: now,
    })
  },

  async update(id: number, updates: Partial<Omit<CustomCurrency, 'id' | 'createdAt'>>) {
    return db.customCurrencies.update(id, {
      ...updates,
      updatedAt: new Date(),
    })
  },

  async delete(id: number) {
    return db.customCurrencies.delete(id)
  },
}

// App Visit Repository - tracks which calendar days the app was opened on
export const appVisitRepo = {
  async getAll() {
    return db.appVisits.toArray()
  },

  /** Records today as visited, once per day (no-op if already recorded). */
  async recordToday(): Promise<void> {
    const date = toLocalDateKey(new Date())
    const existing = await db.appVisits.where('date').equals(date).first()
    if (existing) return
    await db.appVisits.add({ date, createdAt: new Date() } satisfies Omit<AppVisit, 'id'>)
  },
}
