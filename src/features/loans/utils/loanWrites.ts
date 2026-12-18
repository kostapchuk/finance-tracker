import { db } from '@/database/db'
import { loanRepo, transactionRepo } from '@/database/repositories'
import { normalizeTransactionAmounts } from '@/database/transactionAmounts'
import type { Loan, Transaction } from '@/database/types'
import { roundCurrencyAmount } from '@/utils/money'
import { applyTransactionBalance, reverseTransactionBalance } from '@/utils/transactionBalance'

type LoanDetails = Omit<Loan, 'id' | 'paidAmount' | 'status' | 'createdAt' | 'updatedAt'>
type LoanEntry = Pick<
  Transaction,
  | 'accountId'
  | 'amount'
  | 'currency'
  | 'mainCurrencyAmount'
  | 'mainCurrencyAmountCurrency'
  | 'comment'
>

async function checkAccount(id: number | undefined) {
  if (id === undefined || !(await db.accounts.get(id))) {
    throw new Error('Transaction account no longer exists')
  }
}

export function saveLoanWithTransaction(
  details: LoanDetails,
  entry: LoanEntry,
  edit?: { loanId: number; transactionId: number }
): Promise<void> {
  return db.transaction('rw', [db.accounts, db.loans, db.transactions], async () => {
    await checkAccount(entry.accountId)
    const type: Transaction['type'] = details.type === 'given' ? 'loan_given' : 'loan_received'
    if (!edit) {
      const loanId = await loanRepo.create({ ...details, paidAmount: 0, status: 'active' })
      if (loanId === undefined) throw new Error('Loan was created without an ID')
      const transaction = await normalizeTransactionAmounts({
        ...entry,
        loanId,
        type,
        date: new Date(),
      })
      await transactionRepo.create(transaction)
      await applyTransactionBalance(transaction, [])
      return
    }

    const { loanId, transactionId } = edit
    const loan = await loanRepo.getById(loanId)
    const current = await transactionRepo.getById(transactionId)
    if (
      !loan ||
      current?.loanId !== loanId ||
      (current.type !== 'loan_given' && current.type !== 'loan_received')
    ) {
      throw new Error('Loan transaction is no longer available to edit')
    }

    if (
      details.type !== loan.type ||
      roundCurrencyAmount(details.amount, details.currency) < loan.paidAmount ||
      (loan.paidAmount > 0 && details.currency !== loan.currency)
    ) {
      throw new Error('Loan type, currency or principal conflicts with the current loan')
    }

    await reverseTransactionBalance(current, [])
    await loanRepo.update(loanId, details)
    const changes = { ...entry, type, accountAmount: undefined, accountAmountCurrency: undefined }
    const transaction = await normalizeTransactionAmounts({ ...current, ...changes })
    await transactionRepo.update(transactionId, transaction)
    await applyTransactionBalance(transaction, [])
  })
}

export function saveLoanPayment(
  loanId: number,
  entry: LoanEntry & { loanCurrencyAmount: number },
  transactionId?: number
): Promise<Loan | undefined> {
  return db.transaction('rw', [db.accounts, db.loans, db.transactions], async () => {
    await checkAccount(entry.accountId)
    const loan = await loanRepo.getById(loanId)
    if (!loan) throw new Error('Loan no longer exists')

    const transaction = await normalizeTransactionAmounts({
      ...entry,
      type: 'loan_payment' as const,
      loanId,
      date: new Date(),
    })
    let previousAmount = 0
    const current =
      transactionId === undefined ? undefined : await transactionRepo.getById(transactionId)
    if (transactionId !== undefined) {
      if (current?.type !== 'loan_payment' || current.loanId !== loanId) {
        throw new Error('Loan payment is no longer available to edit')
      }
      previousAmount = current.loanCurrencyAmount ?? current.amount
    }
    const remaining = roundCurrencyAmount(
      loan.amount - Math.max(0, loan.paidAmount - previousAmount),
      loan.currency
    )
    if (transaction.loanCurrencyAmount > remaining)
      throw new Error('Payment exceeds remaining loan amount')

    if (current && transactionId !== undefined) {
      await reverseTransactionBalance(current, [loan])
      const changes = {
        ...transaction,
        date: current.date,
        accountAmount: undefined,
        accountAmountCurrency: undefined,
      }
      await transactionRepo.update(transactionId, changes)
      await applyTransactionBalance({ ...current, ...changes }, [loan])
    } else {
      await transactionRepo.create(transaction)
      await applyTransactionBalance(transaction, [loan])
    }
    return loanRepo.getById(loanId)
  })
}

export function deleteLoanPayment(loanId: number, transactionId: number): Promise<void> {
  return db.transaction('rw', [db.accounts, db.loans, db.transactions], async () => {
    const current = await transactionRepo.getById(transactionId)
    if (!current) return
    const loan = await loanRepo.getById(loanId)
    if (!loan || current.type !== 'loan_payment' || current.loanId !== loanId) {
      throw new Error('Loan payment is no longer available to delete')
    }

    await reverseTransactionBalance(current, [loan])
    await transactionRepo.delete(transactionId)
  })
}
