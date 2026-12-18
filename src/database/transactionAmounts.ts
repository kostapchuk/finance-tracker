import { db } from './db'
import type { Transaction } from './types'

import { roundCurrencyAmount } from '@/utils/money'

type TransactionAmounts = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>

export async function normalizeTransactionAmounts<T extends TransactionAmounts>(
  transaction: T
): Promise<T> {
  const { accountId, toAccountId, loanId, currency } = transaction
  const result = { ...transaction, amount: roundCurrencyAmount(transaction.amount, currency) }

  if (transaction.accountAmount !== undefined) {
    const account =
      transaction.accountAmountCurrency === undefined && accountId !== undefined
        ? await db.accounts.get(accountId)
        : undefined
    result.accountAmount = roundCurrencyAmount(
      transaction.accountAmount,
      transaction.accountAmountCurrency ?? account?.currency ?? currency
    )
  }
  if (transaction.toAmount !== undefined) {
    const destination = toAccountId === undefined ? undefined : await db.accounts.get(toAccountId)
    result.toAmount = roundCurrencyAmount(transaction.toAmount, destination?.currency ?? currency)
  }
  if (transaction.loanCurrencyAmount !== undefined) {
    const loan = loanId === undefined ? undefined : await db.loans.get(loanId)
    result.loanCurrencyAmount = roundCurrencyAmount(
      transaction.loanCurrencyAmount,
      loan?.currency ?? currency
    )
  }
  if (transaction.mainCurrencyAmount !== undefined) {
    result.mainCurrencyAmount = roundCurrencyAmount(
      transaction.mainCurrencyAmount,
      transaction.mainCurrencyAmountCurrency
    )
  }
  return result
}
