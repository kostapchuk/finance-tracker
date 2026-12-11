import { db } from '@/database/db'
import { transactionRepo } from '@/database/repositories'
import type { Transaction } from '@/database/types'
import { applyTransactionBalance, reverseTransactionBalance } from '@/utils/transactionBalance'

type QuickTransactionType = 'income' | 'expense' | 'transfer'
export type QuickTransactionData = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'type'> & {
  type: QuickTransactionType
}

export async function saveQuickTransaction(data: QuickTransactionData, id?: number): Promise<void> {
  await db.transaction('rw', [db.accounts, db.transactions], async () => {
    const account = data.accountId === undefined ? undefined : await db.accounts.get(data.accountId)
    if (!account) throw new Error('Transaction account no longer exists')
    if (data.type === 'transfer') {
      const destination =
        data.toAccountId === undefined ? undefined : await db.accounts.get(data.toAccountId)
      if (!destination || destination.id === account.id) {
        throw new Error('Invalid transfer destination')
      }
    }

    if (id === undefined) {
      await transactionRepo.create(data)
      await applyTransactionBalance(data, [])
      return
    }

    const current = await transactionRepo.getById(id)
    if (current?.type !== data.type) throw new Error('Transaction is no longer available to edit')

    await reverseTransactionBalance(current, [])
    await transactionRepo.update(id, data)
    await applyTransactionBalance({ ...current, ...data }, [])
  })
}

export async function deleteQuickTransaction(id: number): Promise<void> {
  await db.transaction('rw', [db.accounts, db.transactions], async () => {
    const current = await transactionRepo.getById(id)
    if (!current) return
    if (current.type !== 'income' && current.type !== 'expense' && current.type !== 'transfer') {
      throw new Error('Expected an income, expense, or transfer')
    }

    await reverseTransactionBalance(current, [])
    await transactionRepo.delete(id)
  })
}
