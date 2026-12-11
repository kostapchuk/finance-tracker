import { db } from '@/database/db'
import { accountRepo, loanRepo, transactionRepo } from '@/database/repositories'
import type { Transaction, Loan } from '@/database/types'

export async function deleteLoanWithTransactions(loan: Loan): Promise<void> {
  if (!loan.id) return

  const loanId = loan.id
  await db.transaction('rw', [db.accounts, db.loans, db.transactions], async () => {
    const current = await loanRepo.getById(loanId)
    if (!current) return

    const transactions = await transactionRepo.getByLoan(loanId)
    for (const transaction of transactions) {
      await reverseTransactionBalance(transaction, [current])
      if (transaction.id) await transactionRepo.delete(transaction.id)
    }
    await loanRepo.delete(loanId)
  })
}

type BalanceTransaction = Omit<Transaction, 'createdAt' | 'updatedAt'>

function accountDirection(type: Transaction['type'], loan?: Loan): number {
  switch (type) {
    case 'income':
    case 'loan_received': {
      return 1
    }
    case 'expense':
    case 'transfer':
    case 'loan_given': {
      return -1
    }
    case 'loan_payment': {
      if (loan?.type === 'given') return 1
      if (loan?.type === 'received') return -1
      return 0
    }
  }
}

async function changeTransactionBalance(
  transaction: BalanceTransaction,
  loans: Loan[],
  direction: 1 | -1
): Promise<void> {
  const {
    type,
    accountId,
    amount,
    accountAmount,
    toAccountId,
    toAmount,
    loanId,
    loanCurrencyAmount,
  } = transaction
  const loan =
    type === 'loan_payment' && loanId ? loans.find((item) => item.id === loanId) : undefined

  if (type === 'loan_payment' && loanId) {
    const paymentAmount = loanCurrencyAmount ?? amount
    await (direction === 1
      ? loanRepo.recordPayment(loanId, paymentAmount)
      : loanRepo.reversePayment(loanId, paymentAmount))
  }

  const accountSign = accountDirection(type, loan)
  if (accountId && accountSign) {
    await accountRepo.updateBalance(accountId, direction * accountSign * (accountAmount ?? amount))
  }
  if (type === 'transfer' && toAccountId) {
    await accountRepo.updateBalance(toAccountId, direction * (toAmount ?? amount))
  }
}

export function applyTransactionBalance(
  transaction: BalanceTransaction,
  loans: Loan[]
): Promise<void> {
  return changeTransactionBalance(transaction, loans, 1)
}

export function reverseTransactionBalance(
  transaction: BalanceTransaction,
  loans: Loan[]
): Promise<void> {
  return changeTransactionBalance(transaction, loans, -1)
}
