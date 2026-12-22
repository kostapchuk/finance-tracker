import { TrendingUp, TrendingDown, Wallet, ArrowUpRight, ArrowDownLeft } from 'lucide-react'
import { useMemo } from 'react'

import { BlurredAmount } from '@/components/ui/BlurredAmount'
import { MonthSelector } from '@/components/ui/MonthSelector'
import { CashFlowTrend } from '@/features/reports/components/CashFlowTrend'
import { NoSpendDaysCard } from '@/features/reports/components/NoSpendDaysCard'
import { useLanguage } from '@/hooks/useLanguage'
import { useAppStore } from '@/store/useAppStore'
import { buildDonutGradient } from '@/utils/chart'
import { cn } from '@/utils/cn'
import {
  formatCurrency,
  formatCurrencyWithSign,
  getAmountColorClass,
  getTransactionAmountInCurrency,
} from '@/utils/currency'
import { getStartOfMonth, getEndOfMonth, addMonths, formatDateForInput } from '@/utils/date'

export function ReportPage() {
  const accounts = useAppStore((state) => state.accounts)
  const transactions = useAppStore((state) => state.transactions)
  const appVisits = useAppStore((state) => state.appVisits)
  const categories = useAppStore((state) => state.categories)
  const loans = useAppStore((state) => state.loans)
  const selectedMonth = useAppStore((state) => state.selectedMonth)
  const mainCurrency = useAppStore((state) => state.mainCurrency)
  const { t } = useLanguage()
  const today = new Date()
  const currentMonth = getStartOfMonth(today).getTime()
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime()

  const stats = useMemo(() => {
    const startOfMonth = getStartOfMonth(selectedMonth)
    const endOfMonth = getEndOfMonth(selectedMonth)

    const monthlyTransactions = transactions.filter(
      (t) => new Date(t.date) >= startOfMonth && new Date(t.date) <= endOfMonth
    )

    // Grouped by currency — balances in different currencies can't be summed
    // into one number without a conversion, so show each currency separately.
    const balanceByCurrency: Record<string, number> = {}
    for (const a of accounts) {
      balanceByCurrency[a.currency] = (balanceByCurrency[a.currency] ?? 0) + a.balance
    }

    // Exclude transfers (they don't have incomeSourceId/categoryId)
    const monthlyIncome = monthlyTransactions
      .filter((t) => t.type === 'income' && t.incomeSourceId)
      .reduce((sum, t) => sum + (getTransactionAmountInCurrency(t, mainCurrency) ?? 0), 0)

    const monthlyExpenses = monthlyTransactions
      .filter((t) => t.type === 'expense' && t.categoryId)
      .reduce((sum, t) => sum + (getTransactionAmountInCurrency(t, mainCurrency) ?? 0), 0)

    const netFlow = monthlyIncome - monthlyExpenses

    return { balanceByCurrency, monthlyIncome, monthlyExpenses, netFlow }
  }, [accounts, transactions, selectedMonth, mainCurrency])

  // Calculate loan totals, grouped by currency (loans in different currencies
  // can't be summed into one number without a conversion)
  const loanStats = useMemo(() => {
    const activeLoans = loans.filter((l) => l.status !== 'fully_paid')

    const givenByCurrency: Record<string, number> = {}
    const receivedByCurrency: Record<string, number> = {}
    for (const l of activeLoans) {
      const remaining = l.amount - l.paidAmount
      if (l.type === 'given') {
        givenByCurrency[l.currency] = (givenByCurrency[l.currency] ?? 0) + remaining
      } else {
        receivedByCurrency[l.currency] = (receivedByCurrency[l.currency] ?? 0) + remaining
      }
    }

    return { givenByCurrency, receivedByCurrency }
  }, [loans])

  const spendingByCategory = useMemo(() => {
    const startOfMonth = getStartOfMonth(selectedMonth)
    const endOfMonth = getEndOfMonth(selectedMonth)

    const monthlyExpenses = transactions.filter(
      (t) =>
        t.type === 'expense' && new Date(t.date) >= startOfMonth && new Date(t.date) <= endOfMonth
    )

    const byCategory: Record<number, number> = {}
    for (const t of monthlyExpenses) {
      const amount = getTransactionAmountInCurrency(t, mainCurrency)
      if (amount == undefined) continue
      const categoryId = t.categoryId || 0
      byCategory[categoryId] = (byCategory[categoryId] ?? 0) + amount
    }

    return Object.entries(byCategory)
      .map(([categoryId, amount]) => {
        const category = categories.find((c) => c.id === Number.parseInt(categoryId))
        return {
          name: category?.name || 'Unknown',
          value: amount,
          color: category?.color || '#888888',
        }
      })
      .toSorted((a, b) => b.value - a.value)
  }, [transactions, categories, selectedMonth, mainCurrency])

  const monthlyTrend = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, index) => ({
      date: addMonths(selectedMonth, index - 5),
      income: 0,
      expenses: 0,
    }))
    const byMonth = new Map(months.map((month) => [month.date.getTime(), month]))

    for (const transaction of transactions) {
      const date = new Date(transaction.date)
      const monthStart = getStartOfMonth(date).getTime()
      const month = byMonth.get(monthStart)
      if (!month || (monthStart === currentMonth && date.getTime() >= tomorrow)) continue
      const amount = getTransactionAmountInCurrency(transaction, mainCurrency)
      if (amount === undefined) continue

      if (transaction.type === 'income' && transaction.incomeSourceId) {
        month.income += amount
      } else if (transaction.type === 'expense' && transaction.categoryId) {
        month.expenses += amount
      }
    }

    return months
  }, [transactions, selectedMonth, mainCurrency, currentMonth, tomorrow])

  return (
    <div className="flex flex-col min-h-full pb-4">
      {/* Header */}
      <div className="px-4 py-3">
        <h1 className="page-title">{t('report')}</h1>
      </div>

      {/* Month Selector */}
      <MonthSelector />

      {/* Summary Cards */}
      <div className="px-4 py-4 space-y-3">
        {/* Total Balance */}
        <div className="p-4 bg-secondary/50 rounded-2xl">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-primary/20">
              <Wallet className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1 space-y-1">
              <p className="text-sm text-muted-foreground">{t('totalBalance')}</p>
              {Object.keys(stats.balanceByCurrency).length === 0 ? (
                <BlurredAmount className="tabular-nums text-2xl font-bold block">
                  {formatCurrency(0, mainCurrency)}
                </BlurredAmount>
              ) : (
                Object.entries(stats.balanceByCurrency).map(([currency, balance]) => (
                  <BlurredAmount
                    key={currency}
                    className="tabular-nums text-2xl font-bold block"
                    colorBySign={balance}
                  >
                    {formatCurrency(balance, currency)}
                  </BlurredAmount>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Income vs Expenses */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 bg-secondary/50 rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className={`h-4 w-4 ${getAmountColorClass(stats.monthlyIncome)}`} />
              <span className="text-sm text-muted-foreground">{t('income')}</span>
            </div>
            <BlurredAmount
              className="tabular-nums text-xl font-bold block"
              colorBySign={stats.monthlyIncome}
            >
              {formatCurrencyWithSign(stats.monthlyIncome, mainCurrency)}
            </BlurredAmount>
          </div>
          <div className="p-4 bg-secondary/50 rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <TrendingDown
                className={`h-4 w-4 ${stats.monthlyExpenses === 0 ? 'text-foreground' : 'text-destructive'}`}
              />
              <span className="text-sm text-muted-foreground">{t('expenses')}</span>
            </div>
            <BlurredAmount
              className={cn(
                'tabular-nums text-xl font-bold block',
                stats.monthlyExpenses === 0 ? 'text-foreground' : 'text-destructive'
              )}
            >
              {formatCurrencyWithSign(-stats.monthlyExpenses, mainCurrency)}
            </BlurredAmount>
          </div>
        </div>

        {/* Net Flow */}
        <div className="p-4 bg-secondary/50 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{t('netFlow')}</span>
            <BlurredAmount className="tabular-nums text-xl font-bold" colorBySign={stats.netFlow}>
              {formatCurrencyWithSign(stats.netFlow, mainCurrency)}
            </BlurredAmount>
          </div>
        </div>
      </div>

      {/* No-Spend Days */}
      <div className="px-4 py-4">
        <NoSpendDaysCard
          transactions={transactions}
          appVisits={appVisits}
          selectedMonth={selectedMonth}
        />
      </div>

      {/* Current Loans Status - separate from monthly data */}
      {(Object.keys(loanStats.givenByCurrency).length > 0 ||
        Object.keys(loanStats.receivedByCurrency).length > 0) && (
        <div className="px-4 py-4">
          <h3 className="section-label mb-4">{t('currentLoansStatus')}</h3>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 bg-secondary/50 rounded-2xl">
                <div className="flex items-center gap-2 mb-2">
                  <ArrowUpRight className="h-4 w-4 text-success" />
                  <span className="text-sm text-muted-foreground">{t('owedToYou')}</span>
                </div>
                <div className="space-y-1">
                  {Object.keys(loanStats.givenByCurrency).length === 0 ? (
                    <BlurredAmount className="tabular-nums text-xl font-bold block">
                      {formatCurrency(0, mainCurrency)}
                    </BlurredAmount>
                  ) : (
                    Object.entries(loanStats.givenByCurrency).map(([currency, amount]) => (
                      <BlurredAmount
                        key={currency}
                        className="tabular-nums text-xl font-bold block"
                        colorBySign={amount}
                      >
                        {formatCurrency(amount, currency)}
                      </BlurredAmount>
                    ))
                  )}
                </div>
              </div>
              <div className="p-4 bg-secondary/50 rounded-2xl">
                <div className="flex items-center gap-2 mb-2">
                  <ArrowDownLeft className="h-4 w-4 text-destructive" />
                  <span className="text-sm text-muted-foreground">{t('youOwe')}</span>
                </div>
                <div className="space-y-1">
                  {Object.keys(loanStats.receivedByCurrency).length === 0 ? (
                    <BlurredAmount className="tabular-nums text-xl font-bold block">
                      {formatCurrency(0, mainCurrency)}
                    </BlurredAmount>
                  ) : (
                    Object.entries(loanStats.receivedByCurrency).map(([currency, amount]) => (
                      <BlurredAmount
                        key={currency}
                        className={cn(
                          'tabular-nums text-xl font-bold block',
                          amount === 0 ? 'text-foreground' : 'text-destructive'
                        )}
                      >
                        {formatCurrency(amount, currency)}
                      </BlurredAmount>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Spending by Category */}
      <div className="px-4 py-4">
        <h3 className="section-label mb-4">{t('spendingByCategory')}</h3>
        {spendingByCategory.length === 0 ? (
          <div className="h-50 flex items-center justify-center text-muted-foreground bg-secondary/30 rounded-2xl">
            {t('noExpenseDataThisMonth')}
          </div>
        ) : (
          <>
            <div className="h-50 flex items-center justify-center">
              <div
                className="w-40 h-40 rounded-full bg-(image:--donut-gradient) donut-hole"
                style={{ '--donut-gradient': buildDonutGradient(spendingByCategory) }}
              />
            </div>
            <div className="space-y-2 mt-4">
              {spendingByCategory.slice(0, 5).map((category) => (
                <div key={category.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full bg-(--item-color)"
                      style={{ '--item-color': category.color }}
                    />
                    <span className="text-sm">{category.name}</span>
                  </div>
                  <BlurredAmount className="tabular-nums text-sm font-medium">
                    {formatCurrency(category.value, mainCurrency)}
                  </BlurredAmount>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <CashFlowTrend
        key={formatDateForInput(getStartOfMonth(selectedMonth))}
        months={monthlyTrend}
        currency={mainCurrency}
        today={today}
      />
    </div>
  )
}
