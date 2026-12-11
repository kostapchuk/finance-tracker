import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { QuickTransactionModal, type TransactionMode } from './QuickTransactionModal'

import type { Account, Category, IncomeSource } from '@/database/types'

const saveMock = vi.fn()

vi.mock('@/features/transactions/utils/transactionWrites', () => ({
  saveQuickTransaction: (...args: unknown[]) => saveMock(...args),
}))

const trackEventMock = vi.fn()
vi.mock('@/utils/analytics', () => ({
  trackEvent: (...args: unknown[]) => trackEventMock(...args),
}))

vi.mock('@/hooks/useLanguage', () => ({
  useLanguage: () => ({ language: 'ru', setLanguage: vi.fn(), t: (key: string) => key }),
}))

vi.mock('@/store/useAppStore', () => ({
  useAppStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      refreshTransactions: vi.fn(),
      refreshAccounts: vi.fn(),
      loans: [],
      incomeSources: [],
      categories: [],
      transactions: [],
      selectedMonth: new Date('2026-01-01'),
      mainCurrency: 'USD',
      blurFinancialFigures: false,
    }),
}))

const accounts: Account[] = [
  {
    id: 1,
    name: 'Wallet',
    type: 'cash',
    currency: 'USD',
    balance: 100,
    color: '#111',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 2,
    name: 'Bank',
    type: 'bank',
    currency: 'USD',
    balance: 200,
    color: '#222',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 3,
    name: 'Savings',
    type: 'bank',
    currency: 'USD',
    balance: 300,
    color: '#333',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
]

// Only one picker overlay is ever open at a time; it's the sole ".z-10" node.
function openOverlay(container: HTMLElement) {
  return within(container.querySelector('.z-10')!)
}

describe('QuickTransactionModal transfer account pickers', () => {
  beforeEach(() => {
    saveMock.mockReset().mockImplementation(async () => {})
  })

  it('lets the user pick a different "from" account from the header', () => {
    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    const { container } = render(
      <QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />
    )

    expect(screen.getByText('Wallet')).toBeInTheDocument()
    expect(screen.getByText('Bank')).toBeInTheDocument()

    // Open the "from" account picker via the header button.
    fireEvent.click(screen.getByText('Wallet'))
    const panel = openOverlay(container)

    // The current "to" account must not be selectable as the "from" account.
    expect(panel.queryByText('Bank')).not.toBeInTheDocument()
    expect(panel.getByText('Savings')).toBeInTheDocument()

    fireEvent.click(panel.getByText('Savings'))

    // Header now reflects the newly selected "from" account.
    expect(screen.getByText('Savings')).toBeInTheDocument()
    expect(screen.queryByText('Wallet')).not.toBeInTheDocument()
  })

  it('lets the user pick a different "to" account from the header', () => {
    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    const { container } = render(
      <QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />
    )

    fireEvent.click(screen.getByText('Bank'))
    const panel = openOverlay(container)

    // The current "from" account must not be selectable as the "to" account.
    expect(panel.queryByText('Wallet')).not.toBeInTheDocument()
    expect(panel.getByText('Savings')).toBeInTheDocument()

    fireEvent.click(panel.getByText('Savings'))

    expect(screen.getByText('Savings')).toBeInTheDocument()
    expect(screen.queryByText('Bank')).not.toBeInTheDocument()
  })

  it('submits the transfer using the accounts picked from the header, not the original ones', async () => {
    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    const { container } = render(
      <QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />
    )

    // Change "from" Wallet -> Savings.
    fireEvent.click(screen.getByText('Wallet'))
    fireEvent.click(openOverlay(container).getByText('Savings'))

    // Change "to" Bank -> Wallet (now free again).
    fireEvent.click(screen.getByText('Bank'))
    fireEvent.click(openOverlay(container).getByText('Wallet'))

    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'save' }))

    await vi.waitFor(() => expect(saveMock).toHaveBeenCalled())

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'transfer', accountId: 3, toAccountId: 1 }),
      undefined
    )
  })
})

describe('QuickTransactionModal picker scrolling', () => {
  beforeEach(() => {
    saveMock.mockReset().mockImplementation(async () => {})
  })

  it('does not cancel touchmove inside the account list, so a long list can scroll', () => {
    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    const { container } = render(
      <QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />
    )

    fireEvent.click(screen.getByText('Wallet'))
    const list = container.querySelector('.z-10 [data-scrollable]')!
    expect(list).not.toBeNull()

    // fireEvent returns false when preventDefault() was called
    expect(fireEvent.touchMove(within(list as HTMLElement).getByText('Savings'))).toBe(true)
    // Outside the list the page scroll lock still applies
    expect(fireEvent.touchMove(container.querySelector('.z-10 h3')!)).toBe(false)
  })

  it('does not start the swipe-to-close gesture while scrolling the account list', () => {
    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    const { container } = render(
      <QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />
    )

    fireEvent.click(screen.getByText('Wallet'))
    const item = within(
      container.querySelector('.z-10 [data-scrollable]') as HTMLElement
    ).getByText('Savings')
    const modal = container.querySelector('.rounded-3xl') as HTMLElement

    fireEvent.touchStart(item, { touches: [{ clientY: 100 }] })
    fireEvent.touchMove(item, { touches: [{ clientY: 300 }] })

    expect(modal.style.transform).toBe('')
  })
})

describe('QuickTransactionModal analytics', () => {
  beforeEach(() => {
    saveMock.mockReset().mockImplementation(async () => {})
    trackEventMock.mockReset()
  })

  const source: IncomeSource = {
    id: 1,
    name: 'Salary',
    currency: 'USD',
    color: '#0f0',
    createdAt: new Date(),
    updatedAt: new Date(),
  }
  const category: Category = {
    id: 1,
    name: 'Food',
    color: '#f00',
    categoryType: 'expense',
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it('records the currencies of both converted income amounts', async () => {
    const incomeSource = { ...source, currency: 'EUR' }
    const account = { ...accounts[0], currency: 'PLN' }
    render(
      <QuickTransactionModal
        mode={{ type: 'income', source: incomeSource, preselectedAccountId: account.id }}
        accounts={[account]}
        onClose={vi.fn()}
      />
    )

    const [entry, main, destination] = screen.getAllByPlaceholderText('0')
    fireEvent.change(entry, { target: { value: '100' } })
    fireEvent.change(main, { target: { value: '110' } })
    fireEvent.change(destination, { target: { value: '420' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'save' }))
    })

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 100,
        currency: 'EUR',
        mainCurrencyAmount: 110,
        mainCurrencyAmountCurrency: 'USD',
        accountAmount: 420,
        accountAmountCurrency: 'PLN',
      }),
      undefined
    )
  })

  it.each<[string, TransactionMode]>([
    ['income', { type: 'income', source, preselectedAccountId: 1 }],
    ['expense', { type: 'expense', category, preselectedAccountId: 1 }],
    ['transfer', { type: 'transfer', fromAccount: accounts[0], toAccount: accounts[1] }],
  ])('tracks transaction_created for a new %s', async (type, mode) => {
    render(<QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />)

    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '50' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'save' }))
    })

    await vi.waitFor(() =>
      expect(trackEventMock).toHaveBeenCalledWith('transaction_created', { type })
    )
    expect(trackEventMock).toHaveBeenCalledTimes(1)
  })
})

describe('QuickTransactionModal keyboard handling', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(globalThis, 'visualViewport')
  })

  it('floats the submit button above the keyboard when the keyboard covers it', () => {
    // The on-screen keyboard shrinks the visual viewport to 400px of the 768px window.
    const viewport = Object.assign(new EventTarget(), { height: 400 })
    Object.defineProperty(globalThis, 'visualViewport', { value: viewport, configurable: true })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      bottom: 700,
    } as DOMRect)

    const mode: TransactionMode = {
      type: 'transfer',
      fromAccount: accounts[0],
      toAccount: accounts[1],
    }
    render(<QuickTransactionModal mode={mode} accounts={accounts} onClose={vi.fn()} />)
    expect(screen.getAllByRole('button', { name: 'save' })).toHaveLength(1)

    act(() => {
      viewport.dispatchEvent(new Event('resize'))
    })

    const floating = screen.getAllByRole('button', { name: 'save' }).at(-1)!
    const container = floating.closest<HTMLElement>(String.raw`.bottom-\(--keyboard-offset\)`)!
    expect(container.style.getPropertyValue('--keyboard-offset')).toBe(`${768 - 400 + 8}px`)
  })
})
