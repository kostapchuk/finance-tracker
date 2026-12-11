import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { deleteLoanPayment, saveLoanPayment, saveLoanWithTransaction } from './loanWrites'

import { accountRepo, loanRepo, transactionRepo } from '@/database/repositories'
import { created, resetDbAndStore } from '@/test/db'
import { deleteLoanWithTransactions } from '@/utils/transactionBalance'

let accountId: number
const details = { type: 'given' as const, personName: 'Alex', amount: 100, currency: 'EUR' }

beforeEach(async () => {
  await resetDbAndStore()
  accountId = await created(
    accountRepo.create({
      name: 'Wallet',
      balance: 200,
      currency: 'USD',
      type: 'cash',
      color: '#000',
    })
  )
})

afterEach(() => vi.restoreAllMocks())

it('edits a multi-currency loan and reverses the complete balance on deletion', async () => {
  await saveLoanWithTransaction(
    { ...details, accountId },
    { accountId, amount: 110, currency: 'USD' }
  )
  const [loan] = await loanRepo.getAll()
  const [entry] = await transactionRepo.getAll()
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 90 })

  await saveLoanWithTransaction(
    { ...details, amount: 50, accountId },
    { accountId, amount: 55, currency: 'USD' },
    { loanId: loan.id!, transactionId: entry.id! }
  )
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 145 })
  await expect(transactionRepo.getById(entry.id!)).resolves.toMatchObject({
    type: 'loan_given',
    amount: 55,
    date: entry.date,
  })

  await deleteLoanWithTransactions(loan)
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 200 })
  await expect(loanRepo.getAll()).resolves.toEqual([])
  await expect(transactionRepo.getAll()).resolves.toEqual([])
})

it('rolls back both the loan and history entry when applying the opening balance fails', async () => {
  vi.spyOn(accountRepo, 'updateBalance').mockRejectedValueOnce(new Error('balance write failed'))
  await expect(
    saveLoanWithTransaction({ ...details, accountId }, { accountId, amount: 110, currency: 'USD' })
  ).rejects.toThrow('balance write failed')
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 200 })
  await expect(loanRepo.getAll()).resolves.toEqual([])
  await expect(transactionRepo.getAll()).resolves.toEqual([])
})

it('serializes competing payments and edits with independent loan and account amounts', async () => {
  const loanId = await created(
    loanRepo.create({ ...details, accountId, status: 'active', paidAmount: 0 })
  )
  const payment = { accountId, amount: 77, currency: 'USD', loanCurrencyAmount: 70 }
  const results = await Promise.allSettled([
    saveLoanPayment(loanId, payment),
    saveLoanPayment(loanId, payment),
  ])
  expect(results.map((result) => result.status).toSorted()).toEqual(['fulfilled', 'rejected'])
  const [entry] = await transactionRepo.getAll()
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 277 })

  await expect(
    saveLoanPayment(loanId, { ...payment, amount: 110, loanCurrencyAmount: 100 }, entry.id)
  ).resolves.toMatchObject({ paidAmount: 100, status: 'fully_paid' })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 310 })

  vi.spyOn(transactionRepo, 'delete').mockRejectedValueOnce(new Error('delete failed'))
  const loan = (await loanRepo.getById(loanId))!
  await expect(deleteLoanWithTransactions(loan)).rejects.toThrow('delete failed')
  await expect(loanRepo.getById(loanId)).resolves.toMatchObject({ paidAmount: 100 })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 310 })
  await expect(transactionRepo.getById(entry.id!)).resolves.toMatchObject({ amount: 110 })
})

it('rejects principal, type and currency changes that conflict with an existing payment', async () => {
  const entry = { accountId, amount: 110, currency: 'USD' }
  await saveLoanWithTransaction({ ...details, accountId }, entry)
  const [loan] = await loanRepo.getAll()
  const [transaction] = await transactionRepo.getAll()
  await saveLoanPayment(loan.id!, { ...entry, amount: 55, loanCurrencyAmount: 50 })

  for (const change of [{ type: 'received' as const }, { currency: 'USD' }, { amount: 49 }]) {
    await expect(
      saveLoanWithTransaction({ ...details, ...change, accountId }, entry, {
        loanId: loan.id!,
        transactionId: transaction.id!,
      })
    ).rejects.toThrow('conflicts with the current loan')
  }
  await expect(loanRepo.getById(loan.id!)).resolves.toMatchObject({ ...details, paidAmount: 50 })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 145 })
})

it('removes just the payment and rolls back if removing its history entry fails', async () => {
  const entry = { accountId, amount: 110, currency: 'USD' }
  await saveLoanWithTransaction({ ...details, accountId }, entry)
  const [loan] = await loanRepo.getAll()
  await saveLoanPayment(loan.id!, { ...entry, amount: 55, loanCurrencyAmount: 50 })
  const transactions = await transactionRepo.getByLoan(loan.id!)
  const payment = transactions.find((tx) => tx.type === 'loan_payment')!
  vi.spyOn(transactionRepo, 'delete').mockRejectedValueOnce(new Error('delete failed'))

  await expect(deleteLoanPayment(loan.id!, payment.id!)).rejects.toThrow('delete failed')
  await expect(loanRepo.getById(loan.id!)).resolves.toMatchObject({ paidAmount: 50 })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 145 })

  await deleteLoanPayment(loan.id!, payment.id!)
  await deleteLoanPayment(loan.id!, payment.id!)
  const [openingEntry] = await transactionRepo.getByLoan(loan.id!)
  await expect(deleteLoanPayment(loan.id!, openingEntry.id!)).rejects.toThrow(
    'Loan payment is no longer available to delete'
  )
  await expect(loanRepo.getById(loan.id!)).resolves.toMatchObject({
    paidAmount: 0,
    status: 'active',
  })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 90 })
  await expect(transactionRepo.getByLoan(loan.id!)).resolves.toMatchObject([{ type: 'loan_given' }])
})

it('rejects a loan opening entry for a removed account', async () => {
  await accountRepo.delete(accountId)
  await expect(
    saveLoanWithTransaction({ ...details, accountId }, { accountId, amount: 110, currency: 'USD' })
  ).rejects.toThrow('Transaction account no longer exists')
  await expect(loanRepo.getAll()).resolves.toEqual([])
  await expect(transactionRepo.getAll()).resolves.toEqual([])
})

it('rejects an edit when the opening entry does not belong to the loan', async () => {
  const loanId = await created(
    loanRepo.create({ ...details, accountId, status: 'active', paidAmount: 0 })
  )
  const transactionId = await created(
    transactionRepo.create({
      type: 'loan_given',
      accountId,
      amount: 110,
      currency: 'USD',
      date: new Date(),
      loanId: loanId + 1,
    })
  )
  await expect(
    saveLoanWithTransaction(
      { ...details, amount: 250 },
      { accountId, amount: 275, currency: 'USD' },
      {
        loanId,
        transactionId,
      }
    )
  ).rejects.toThrow('Loan transaction is no longer available to edit')
  await expect(loanRepo.getById(loanId)).resolves.toMatchObject({ amount: 100 })
  await expect(transactionRepo.getById(transactionId)).resolves.toMatchObject({ amount: 110 })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 200 })
})

it('rejects editing a payment that was removed after the form opened', async () => {
  const loanId = await created(
    loanRepo.create({ ...details, accountId, status: 'active', paidAmount: 0 })
  )
  const payment = { accountId, amount: 77, currency: 'USD', loanCurrencyAmount: 70 }
  await expect(saveLoanPayment(loanId, payment, 999)).rejects.toThrow(
    'Loan payment is no longer available to edit'
  )
  await expect(loanRepo.getById(loanId)).resolves.toMatchObject({ paidAmount: 0 })
  await expect(accountRepo.getById(accountId)).resolves.toMatchObject({ balance: 200 })
  await expect(transactionRepo.getAll()).resolves.toEqual([])
})
