import type { DragEndEvent } from '@dnd-kit/core'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SettingsPage } from './SettingsPage'

import { db } from '@/database/db'
import {
  accountRepo,
  categoryRepo,
  customCurrencyRepo,
  incomeSourceRepo,
  loanRepo,
  settingsRepo,
  transactionRepo,
} from '@/database/repositories'
import { useAppStore } from '@/store/useAppStore'
import { created, resetDbAndStore } from '@/test/db'

const mocks = vi.hoisted(() => ({
  needRefresh: false,
  updateServiceWorker: vi.fn(),
  setLanguage: vi.fn(),
  onDragEnd: undefined as ((event: DragEndEvent) => void) | undefined,
}))

vi.mock('@/contexts/ServiceWorkerContext', () => ({
  useServiceWorker: () => ({
    needRefresh: mocks.needRefresh,
    updateServiceWorker: mocks.updateServiceWorker,
  }),
}))

vi.mock('@/hooks/useLanguage', () => ({
  useLanguage: () => ({ language: 'en', setLanguage: mocks.setLanguage, t: (key: string) => key }),
}))

// Capture the reorder handler so drag-end can be simulated without pointer events.
vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: (props: ComponentProps<typeof actual.DndContext>) => {
      mocks.onDragEnd = props.onDragEnd
      return <actual.DndContext {...props} />
    },
  }
})

let walletId: number
let bankId: number

beforeEach(async () => {
  await resetDbAndStore()
  localStorage.setItem('finance-tracker-onboarding-completed', 'true')
  mocks.needRefresh = false
  const account = { type: 'cash' as const, currency: 'USD', color: '#000' }
  walletId = await created(accountRepo.create({ ...account, name: 'Wallet', balance: 10 }))
  bankId = await created(accountRepo.create({ ...account, name: 'Bank', balance: 20 }))
  await categoryRepo.create({ name: 'Food', color: '#111' })
  await incomeSourceRepo.create({ name: 'Salary', currency: 'USD', color: '#222' })
  await customCurrencyRepo.create({ code: 'USDT', name: 'Tether', symbol: '₮' })
  await transactionRepo.create({
    type: 'expense',
    amount: 5,
    currency: 'USD',
    date: new Date(2026, 0, 1),
    accountId: walletId,
  })
  await loanRepo.create({
    type: 'given',
    personName: 'Al',
    amount: 1,
    currency: 'USD',
    paidAmount: 0,
    status: 'active',
  })
  await useAppStore.getState().loadAllData()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function drag(activeId: number, overId?: number) {
  mocks.onDragEnd?.({
    active: { id: activeId },
    over: overId === undefined ? undefined : { id: overId },
  } as unknown as DragEndEvent)
}

function openSection(label: string) {
  fireEvent.click(screen.getByText(label))
}

describe('SettingsPage main view', () => {
  it('shows counts and the app version', () => {
    render(<SettingsPage />)

    const accountsRow = screen.getByText('accounts').closest('button') as HTMLElement
    expect(within(accountsRow).getByText('2')).toBeInTheDocument()
    expect(screen.getByText(/Finance Tracker v\d+\.\d+\.\d+/)).toBeInTheDocument()
    expect(screen.queryByText('updateAvailable')).not.toBeInTheDocument()
  })

  it('offers a pending app update', () => {
    mocks.needRefresh = true
    render(<SettingsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'updateNow' }))

    expect(mocks.updateServiceWorker).toHaveBeenCalled()
  })

  it('changes language, main currency and privacy mode', async () => {
    render(<SettingsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'english' }))
    fireEvent.click(screen.getByRole('option', { name: 'russian' }))
    expect(mocks.setLanguage).toHaveBeenCalledWith('ru')

    fireEvent.click(screen.getByRole('button', { name: /BYN/ }))
    fireEvent.click(screen.getByRole('option', { name: '€ EUR' }))
    await waitFor(() => expect(useAppStore.getState().mainCurrency).toBe('EUR'))

    const privacy = screen.getByText('privacyMode').closest('div.flex.items-center.justify-between')
    fireEvent.click(within(privacy as HTMLElement).getByRole('button'))
    await waitFor(() => expect(useAppStore.getState().blurFinancialFigures).toBe(true))
  })

  it('keeps preferences unchanged when they fail to save', async () => {
    const error = new Error('preferences unavailable')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(settingsRepo, 'update').mockRejectedValue(error)
    render(<SettingsPage />)

    fireEvent.click(screen.getByRole('button', { name: /BYN/ }))
    fireEvent.click(screen.getByRole('option', { name: '€ EUR' }))
    const privacy = screen.getByText('privacyMode').closest('div.flex.items-center.justify-between')
    fireEvent.click(within(privacy as HTMLElement).getByRole('button'))

    await waitFor(() => expect(log).toHaveBeenCalledWith('Failed to save main currency:', error))
    await waitFor(() => expect(log).toHaveBeenCalledWith('Failed to save privacy setting:', error))
    expect(useAppStore.getState()).toMatchObject({
      mainCurrency: 'BYN',
      blurFinancialFigures: false,
    })
  })

  it('exports a JSON backup with the current database schema version', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:x')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('exportBackup'))

    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    const [backup] = createObjectURL.mock.calls[0]
    const exported = await backup.text()
    expect(JSON.parse(exported)).toMatchObject({ version: 1, schemaVersion: db.verno })
    expect(click).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x')
    vi.unstubAllGlobals()
  })

  it('logs when the export fails', () => {
    vi.stubGlobal('URL', {
      createObjectURL: () => {
        throw new Error('no blobs')
      },
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('exportBackup'))

    expect(log).toHaveBeenCalledWith('Export failed:', expect.any(Error))
    vi.unstubAllGlobals()
  })

  it('exports transactions as CSV', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:csv')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    let downloadName = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      downloadName = this.download
    })
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('exportCsv'))

    expect(downloadName).toMatch(/^finance-tracker-transactions-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv')
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('text/csv;charset=utf-8')
    const text = await blob.text()
    const lines = text.trimEnd().split('\r\n')
    expect(lines[0]).toContain('csvDate,csvType,csvAmount')
    // Main currency is BYN, so the USD expense has no main-currency amount
    expect(lines[1]).toBe('2026-01-01 00:00,csvTypeExpense,5,USD,Wallet,5,USD,,,,,,,')
    vi.unstubAllGlobals()
  })

  it('logs when the CSV export fails', () => {
    vi.stubGlobal('URL', {
      createObjectURL: () => {
        throw new Error('no blobs')
      },
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('exportCsv'))

    expect(log).toHaveBeenCalledWith('CSV export failed:', expect.any(Error))
    vi.unstubAllGlobals()
  })

  it('restores a JSON backup, replacing existing data', async () => {
    const timestamp = '2026-01-01T00:00:00.000Z'
    const dates = { createdAt: timestamp, updatedAt: timestamp }
    const backup = {
      version: 1,
      accounts: [
        {
          id: 7,
          name: 'Restored',
          type: 'bank',
          currency: 'EUR',
          balance: 1.005,
          color: '#000',
          ...dates,
        },
      ],
      loans: [
        {
          id: 12,
          type: 'given',
          personName: 'Al',
          currency: 'USD',
          amount: 25.075,
          paidAmount: 10.075,
          status: 'partially_paid',
          accountId: 7,
          ...dates,
        },
      ],
      transactions: [
        {
          id: 19,
          type: 'loan_payment',
          amount: 8.005,
          currency: 'EUR',
          accountId: 7,
          loanId: 12,
          loanCurrencyAmount: 10.075,
          mainCurrencyAmount: 10.075,
          mainCurrencyAmountCurrency: 'USD',
          date: timestamp,
          ...dates,
        },
      ],
    }
    render(<SettingsPage />)
    const input = document.querySelector('input[accept=".json"]') as HTMLInputElement

    fireEvent.change(input, { target: { files: [] } })
    fireEvent.change(input, {
      target: { files: [new File([JSON.stringify(backup)], 'backup.json')] },
    })

    expect(await screen.findByText('dataImportedSuccessfully')).toBeInTheDocument()
    expect(useAppStore.getState().accounts.map((a) => a.name)).toEqual(['Restored'])
    expect(useAppStore.getState().categories).toEqual([])
    await expect(accountRepo.getById(7)).resolves.toMatchObject({ balance: 1.01 })
    await expect(loanRepo.getById(12)).resolves.toMatchObject({
      accountId: 7,
      amount: 25.08,
      paidAmount: 10.08,
    })
    await expect(transactionRepo.getById(19)).resolves.toMatchObject({
      accountId: 7,
      loanId: 12,
      amount: 8.01,
      loanCurrencyAmount: 10.08,
      mainCurrencyAmount: 10.08,
    })
  })

  it('reports an invalid backup file', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SettingsPage />)
    const input = document.querySelector('input[accept=".json"]') as HTMLInputElement

    fireEvent.change(input, { target: { files: [new File(['{}'], 'bad.json')] } })

    expect(await screen.findByText('Invalid backup file format')).toBeInTheDocument()
    expect(useAppStore.getState().accounts).toHaveLength(2)
  })

  it('refuses a backup from a newer schema without changing existing data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SettingsPage />)
    const input = document.querySelector('input[accept=".json"]') as HTMLInputElement
    const newer = { version: 1, schemaVersion: db.verno + 1, accounts: [], transactions: [] }

    fireEvent.change(input, {
      target: { files: [new File([JSON.stringify(newer)], 'newer.json')] },
    })

    expect(await screen.findByText('backupSchemaTooNew')).toBeInTheDocument()
    const accounts = await accountRepo.getAll()
    expect(accounts).toHaveLength(2)
    expect(accounts.map((account) => account.id)).toEqual(
      expect.arrayContaining([walletId, bankId])
    )
    expect(await transactionRepo.getAll()).toHaveLength(1)
  })

  it('deletes all data after confirmation', async () => {
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('deleteAllData'))
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('deleteAllData'))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.click(dialog.getByRole('button', { name: 'deleteAllData' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(useAppStore.getState().accounts).toEqual([])
    expect(useAppStore.getState().transactions).toEqual([])
    // Custom currencies are kept
    expect(useAppStore.getState().customCurrencies).toHaveLength(1)
  })

  it('logs when clearing data fails', async () => {
    const { db } = await import('@/database/db')
    vi.spyOn(db, 'transaction').mockRejectedValueOnce(new Error('locked'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('deleteAllData'))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'deleteAllData' })
    )

    await waitFor(() =>
      expect(log).toHaveBeenCalledWith('Failed to clear data:', expect.any(Error))
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens the BudgetOk import wizard and resumes a paused import', async () => {
    render(<SettingsPage />)

    fireEvent.click(screen.getByText('importFromBudgetOk'))
    expect(screen.getByText('importDropOrClick')).toBeInTheDocument()

    const csv = [
      'Operation type, Date,Account,Category,Subcategory,Amount, Currency,Amount_dop,Currency_dop,Comment',
      'Expense,20260101,Wallet,Food,,1,USD,,,',
    ].join('\n')
    const input = document.querySelector('input[accept=".csv"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File([csv], 'budget.csv')] } })
    fireEvent.click(await screen.findByRole('button', { name: 'importPause' }))

    expect(screen.getByText('importResume')).toBeInTheDocument()
    expect(screen.getByText('budget.csv')).toBeInTheDocument()
  })
})

describe('SettingsPage management sections', () => {
  it.each([
    ['accounts', 'manageAccounts', 'Wallet', 'addAccount'],
    ['categories', 'manageCategories', 'Food', 'addCategory'],
    ['incomeSources', 'manageIncomeSources', 'Salary', 'addIncomeSource'],
    ['currencies', 'manageCurrencies', '₮ USDT', 'addCurrency'],
  ])('lists %s and opens the add and edit forms', (row, title, item, addTitle) => {
    render(<SettingsPage />)
    openSection(row)

    expect(screen.getByText(title)).toBeInTheDocument()
    expect(screen.getByText(item)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('dialog', { name: addTitle })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }))

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0])
    expect(screen.getByRole('dialog')).toHaveAccessibleName(/^edit/)
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }))

    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('dangerZone')).toBeInTheDocument()
  })

  it.each([
    ['accounts', 'Wallet', 'accounts', 1],
    ['categories', 'Food', 'categories', 0],
    ['incomeSources', 'Salary', 'incomeSources', 0],
    ['currencies', '₮ USDT', 'customCurrencies', 0],
  ] as const)('deletes from %s only after confirmation', async (row, item, key, remaining) => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<SettingsPage />)
    openSection(row)

    const itemRow = screen.getByText(item).closest('.rounded-xl') as HTMLElement
    fireEvent.click(within(itemRow).getByRole('button', { name: 'Delete' }))
    expect(useAppStore.getState()[key].length).toBe(remaining + 1)

    fireEvent.click(within(itemRow).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(useAppStore.getState()[key]).toHaveLength(remaining))
    expect(confirm).toHaveBeenCalledWith('deleteItemConfirm')
  })

  it('refuses to delete an account that loans or loan payments reference', async () => {
    await loanRepo.create({
      type: 'given',
      personName: 'Zed',
      amount: 5,
      currency: 'USD',
      paidAmount: 0,
      status: 'active',
      accountId: bankId,
    })
    await useAppStore.getState().loadAllData()
    const alertSpy = vi.spyOn(globalThis, 'alert').mockImplementation(() => {})
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
    render(<SettingsPage />)
    openSection('accounts')

    const itemRow = screen.getByText('Bank').closest('.rounded-xl') as HTMLElement
    fireEvent.click(within(itemRow).getByRole('button', { name: 'Delete' }))

    expect(alertSpy).toHaveBeenCalledWith('accountUsedByLoans')
    expect(confirm).not.toHaveBeenCalled()
    expect(useAppStore.getState().accounts).toHaveLength(2)
  })

  it('keeps the account visible when deletion fails', async () => {
    const error = new Error('account deletion failed')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true)
    vi.spyOn(accountRepo, 'delete').mockRejectedValue(error)
    render(<SettingsPage />)
    openSection('accounts')

    const row = screen.getByText('Wallet').closest('.rounded-xl') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(log).toHaveBeenCalledWith('Delete failed:', error))
    expect(screen.getByText('Wallet')).toBeInTheDocument()
    await expect(accountRepo.getById(walletId)).resolves.toMatchObject({ name: 'Wallet' })
  })

  it('keeps the account order visible when saving the reorder fails', async () => {
    const error = new Error('account reorder failed')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(accountRepo, 'update').mockRejectedValue(error)
    render(<SettingsPage />)
    openSection('accounts')

    const originalOrder = useAppStore.getState().accounts.map((account) => account.id)
    await act(async () => drag(originalOrder[0]!, originalOrder[1]))

    await waitFor(() => expect(log).toHaveBeenCalledWith('Reorder failed:', error))
    expect(useAppStore.getState().accounts.map((account) => account.id)).toEqual(originalOrder)
    await expect(accountRepo.getById(walletId)).resolves.not.toHaveProperty('sortOrder')
  })

  it('shows empty states', async () => {
    const { db } = await import('@/database/db')
    await Promise.all(db.tables.map((table) => table.clear()))
    await useAppStore.getState().loadAllData()
    render(<SettingsPage />)

    for (const [row, message] of [
      ['accounts', 'noAccountsYet'],
      ['categories', 'noExpenseCategories'],
      ['incomeSources', 'noIncomeSources'],
      ['currencies', 'noCustomCurrencies'],
    ]) {
      openSection(row)
      expect(screen.getByText(message)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    }
  })

  it('persists a new order after drag and drop', async () => {
    render(<SettingsPage />)
    openSection('accounts')
    expect(screen.getAllByRole('button', { name: 'Drag to reorder' })).toHaveLength(2)
    const [first, second] = useAppStore.getState().accounts

    await act(async () => {
      drag(first.id!)
      drag(first.id!, first.id)
      drag(999, second.id)
    })
    await expect(accountRepo.getById(first.id!)).resolves.not.toHaveProperty('sortOrder')

    await act(async () => {
      drag(first.id!, second.id)
    })

    await waitFor(() =>
      expect(useAppStore.getState().accounts.map((a) => a.id)).toEqual([second.id, first.id])
    )
    expect([walletId, bankId]).toContain(first.id)
  })

  it.each([
    ['categories', categoryRepo],
    ['incomeSources', incomeSourceRepo],
  ] as const)('wires drag and drop for %s', async (row, repo) => {
    const update = vi.spyOn(repo, 'update')
    render(<SettingsPage />)
    openSection(row)
    const [item] =
      row === 'categories'
        ? useAppStore.getState().categories
        : useAppStore.getState().incomeSources

    await act(async () => {
      mocks.onDragEnd?.({
        active: { id: item.id },
        over: { id: item.id },
      } as unknown as DragEndEvent)
    })

    expect(update).not.toHaveBeenCalled()
  })
})
