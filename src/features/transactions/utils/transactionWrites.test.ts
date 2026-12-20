import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  deleteQuickTransaction,
  saveQuickTransaction,
  type QuickTransactionData,
} from './transactionWrites'

import { accountRepo, transactionRepo } from '@/database/repositories'
import { created, resetDbAndStore } from '@/test/db'

describe('quick transaction writes', () => {
  let wallet: number
  let bank: number
  let transfer: QuickTransactionData

  beforeEach(async () => {
    await resetDbAndStore()
    wallet = await created(
      accountRepo.create({
        name: 'Wallet',
        type: 'cash',
        currency: 'USD',
        balance: 100,
        color: '#000',
      })
    )
    bank = await created(
      accountRepo.create({
        name: 'Bank',
        type: 'bank',
        currency: 'EUR',
        balance: 20,
        color: '#000',
      })
    )
    transfer = {
      type: 'transfer',
      accountId: wallet,
      toAccountId: bank,
      amount: 10,
      toAmount: 8,
      currency: 'USD',
      date: new Date(2026, 0, 1),
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('saves rounded amounts for both sides of a transfer and reverses the saved amounts', async () => {
    await saveQuickTransaction({ ...transfer, amount: 10.075, toAmount: 8.005 })
    const [saved] = await transactionRepo.getAll()
    expect(saved).toMatchObject({ amount: 10.08, toAmount: 8.01 })
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 89.92 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 28.01 })

    await deleteQuickTransaction(saved.id!)
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 100 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 20 })
  })

  it.each(['EUR', undefined])(
    'rounds a converted income using its account currency (%s) and keeps the entry precision',
    async (accountAmountCurrency) => {
      await saveQuickTransaction({
        type: 'income',
        accountId: bank,
        amount: 0.000_123_45,
        currency: 'BTC',
        accountAmount: 10.075,
        accountAmountCurrency,
        date: transfer.date,
      })

      const [saved] = await transactionRepo.getAll()
      expect(saved).toMatchObject({ amount: 0.000_123_45, accountAmount: 10.08 })
      await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 30.08 })

      await deleteQuickTransaction(saved.id!)
      await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 20 })
    }
  )

  it('rolls back the new transaction and debit when the destination credit fails', async () => {
    const updateBalance = accountRepo.updateBalance
    vi.spyOn(accountRepo, 'updateBalance')
      .mockImplementationOnce(updateBalance)
      .mockRejectedValueOnce(new Error('credit failed'))

    await expect(saveQuickTransaction(transfer)).rejects.toThrow('credit failed')
    await expect(transactionRepo.getAll()).resolves.toEqual([])
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 100 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 20 })
  })

  it('keeps the previous transaction and balances when editing fails', async () => {
    await saveQuickTransaction(transfer)
    const [before] = await transactionRepo.getAll()
    vi.spyOn(transactionRepo, 'update').mockRejectedValueOnce(new Error('update failed'))

    await expect(saveQuickTransaction({ ...transfer, amount: 15 }, before.id)).rejects.toThrow(
      'update failed'
    )
    await expect(transactionRepo.getAll()).resolves.toEqual([before])
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 90 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 28 })
  })

  it('serializes competing edits and reverses the latest saved amounts once on repeated deletion', async () => {
    const id = await created(transactionRepo.create(transfer))
    // Seed balances as they would be after the original transfer.
    await accountRepo.updateBalance(wallet, -10)
    await accountRepo.updateBalance(bank, 8)

    await Promise.all([
      saveQuickTransaction({ ...transfer, amount: 15, toAmount: 12 }, id),
      saveQuickTransaction({ ...transfer, amount: 20, toAmount: 16 }, id),
    ])
    await expect(transactionRepo.getById(id)).resolves.toMatchObject({ amount: 20, toAmount: 16 })
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 80 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 36 })

    await Promise.all([deleteQuickTransaction(id), deleteQuickTransaction(id)])
    await expect(transactionRepo.getAll()).resolves.toEqual([])
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 100 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 20 })
  })

  it('preserves the transaction and balances when deletion fails', async () => {
    await saveQuickTransaction(transfer)
    const [before] = await transactionRepo.getAll()
    expect(before.id).toBeDefined()
    vi.spyOn(transactionRepo, 'delete').mockRejectedValueOnce(new Error('delete failed'))

    await expect(deleteQuickTransaction(before.id!)).rejects.toThrow('delete failed')
    await expect(transactionRepo.getAll()).resolves.toEqual([before])
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 90 })
    await expect(accountRepo.getById(bank)).resolves.toMatchObject({ balance: 28 })
  })

  it('rejects deletion of a loan transaction through the quick editor', async () => {
    const id = await created(
      transactionRepo.create({
        type: 'loan_given',
        accountId: wallet,
        amount: 10,
        currency: 'USD',
        date: transfer.date,
      })
    )
    await accountRepo.updateBalance(wallet, -10)

    await expect(deleteQuickTransaction(id)).rejects.toThrow(
      'Expected an income, expense, or transfer'
    )
    await expect(transactionRepo.getById(id)).resolves.toMatchObject({ type: 'loan_given' })
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 90 })
  })

  it('rejects a transfer to an account deleted before saving', async () => {
    await accountRepo.delete(bank)

    await expect(saveQuickTransaction(transfer)).rejects.toThrow('Invalid transfer destination')
    await expect(transactionRepo.getAll()).resolves.toEqual([])
    await expect(accountRepo.getById(wallet)).resolves.toMatchObject({ balance: 100 })
  })
})
