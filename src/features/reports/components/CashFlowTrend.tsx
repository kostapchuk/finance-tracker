import { useId, useState } from 'react'

import { BlurredAmount } from '@/components/ui/BlurredAmount'
import { useLanguage } from '@/hooks/useLanguage'
import { useAppStore } from '@/store/useAppStore'
import { cn } from '@/utils/cn'
import { formatCurrency, formatCurrencyWithSign } from '@/utils/currency'
import { getStartOfMonth } from '@/utils/date'
import { roundCurrencyAmount } from '@/utils/money'

interface TrendMonth {
  date: Date
  income: number
  expenses: number
}

interface CashFlowTrendProps {
  months: TrendMonth[]
  currency: string
  today: Date
}

function getScale(values: number[]) {
  const minimum = Math.min(0, ...values)
  const maximum = Math.max(0, ...values)
  const targetStep = (maximum - minimum) / 4
  const magnitude = 10 ** Math.floor(Math.log10(targetStep))
  const factor = [1, 2, 2.5, 5].find((candidate) => candidate * magnitude >= targetStep) ?? 10
  const step = factor * magnitude
  const bottom = Math.floor(minimum / step)
  const top = Math.ceil(maximum / step)

  return {
    step,
    ticks: Array.from({ length: top - bottom + 1 }, (_, index) => (top - index) * step),
    y: (value: number) => ((top - value / step) / (top - bottom)) * 100,
  }
}

export function CashFlowTrend({ months, currency, today }: CashFlowTrendProps) {
  const { t, language } = useLanguage()
  const privacy = useAppStore((state) => state.blurFinancialFigures)
  const headingId = useId()
  const [selectedIndex, setSelectedIndex] = useState(months.length - 1)
  const selected = months[selectedIndex]
  const locale = language === 'ru' ? 'ru-RU' : 'en-US'
  const first = months[0].date
  const last = months.at(-1)!.date
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const monthShort = new Intl.DateTimeFormat(locale, { month: 'short' })
  const currentMonth = getStartOfMonth(today).getTime()
  const currentIndex = months.findIndex(({ date }) => date.getTime() === currentMonth)
  const periodStart =
    first.getFullYear() === last.getFullYear()
      ? first.toLocaleDateString(locale, { month: 'long' })
      : monthFormat.format(first)

  const netFlows = months.map(({ income, expenses }) => income - expenses)
  const values = months.flatMap(({ income, expenses }, index) => [
    income,
    expenses,
    netFlows[index],
  ])
  const hasData = values.some((value) => value !== 0)
  const scale = getScale(hasData && !privacy ? values : [1])
  const widestTick = Math.max(...scale.ticks.map((tick) => Math.abs(tick)))
  const units = [
    [1e9, t('trendBillions')],
    [1e6, t('trendMillions')],
    [1e3, t('trendThousands')],
  ] as const
  const [divisor, unit] = units.find(([threshold]) => widestTick >= threshold) ?? [1, '']
  const labelFormat = new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 4,
    notation: scale.step < 0.000_001 ? 'scientific' : 'standard',
  })
  const labels = scale.ticks.map((tick) => labelFormat.format(tick / divisor).replace('-', '−'))
  const axisWidth = Math.max(...labels.map((label) => label.length)) + 2
  const zero = scale.y(0)
  const net = roundCurrencyAmount(netFlows[selectedIndex], currency)
  const points = netFlows.map(
    (value, index) => `${((index + 0.5) / months.length) * 100},${scale.y(value)}`
  )
  const finalSegmentIsPartial = currentIndex === months.length - 1

  return (
    <div className="px-4 py-4">
      <section aria-labelledby={headingId} className="rounded-2xl border bg-card px-3 py-4 sm:px-4">
        <h3 id={headingId} className="text-lg font-semibold first-letter:uppercase">
          {t('sixMonthTrend')}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground first-letter:uppercase">
          {periodStart} – {monthFormat.format(last)}
        </p>

        {hasData ? (
          <>
            <div className="mt-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-xs bg-chart-income" />
                {t('income')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-xs bg-chart-expenses" />
                {t('expenses')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="relative h-0.5 w-3.5 bg-chart-net-flow">
                  <span className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-chart-net-flow" />
                </span>
                {t('netFlow')}
              </span>
            </div>

            <div className="mb-3 text-xs text-muted-foreground">
              {privacy ? currency : [unit, currency].filter(Boolean).join(' ')}
            </div>
            <div
              style={{ '--axis-width': `${axisWidth}ch` }}
              className="ps-(--axis-width) text-xs tabular-nums"
            >
              <div className="relative h-44">
                {scale.ticks.map((tick, index) => (
                  <div
                    key={tick}
                    aria-hidden={privacy || undefined}
                    className={cn(
                      'pointer-events-none absolute inset-x-0 top-(--tick-y) border-t',
                      tick === 0 ? 'border-muted-foreground/75' : 'border-border'
                    )}
                    style={{ '--tick-y': `${scale.y(tick)}%` }}
                  >
                    {!privacy && (
                      <span className="absolute top-0 right-full mr-2 -translate-y-1/2 text-muted-foreground">
                        {labels[index]}
                      </span>
                    )}
                  </div>
                ))}

                <div className="absolute inset-x-0 top-0 -bottom-10 grid grid-cols-6">
                  {months.map(({ date, income, expenses }, index) => {
                    const partial = index === currentIndex
                    return (
                      <button
                        key={date.getTime()}
                        type="button"
                        aria-label={`${monthFormat.format(date)}${partial ? `, ${t('trendPartialMonth')}` : ''}`}
                        aria-pressed={index === selectedIndex}
                        onClick={() => setSelectedIndex(index)}
                        className="relative mx-px cursor-pointer rounded-md focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary-accent"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'absolute inset-x-0 top-0 bottom-10 rounded-md',
                            index === selectedIndex && 'bg-primary/15'
                          )}
                        >
                          {!privacy && (
                            <>
                              {[
                                { value: income, className: 'right-1/2 mr-px bg-chart-income' },
                                { value: expenses, className: 'left-1/2 ml-px bg-chart-expenses' },
                              ].map(({ value, className }) => {
                                const amountY = scale.y(value)
                                return (
                                  <span
                                    key={className}
                                    className={cn(
                                      'absolute top-(--bar-top) h-(--bar-height) w-1/4 max-w-5 rounded-t-xs',
                                      className
                                    )}
                                    style={{
                                      '--bar-top': `${Math.min(zero, amountY)}%`,
                                      '--bar-height': `${Math.abs(zero - amountY)}%`,
                                    }}
                                  />
                                )
                              })}
                            </>
                          )}
                        </span>
                        <span
                          aria-hidden
                          className={cn(
                            'absolute inset-x-0 bottom-0 flex h-10 items-center justify-center rounded-md text-muted-foreground',
                            index === selectedIndex &&
                              'bg-primary/20 font-semibold text-chart-net-flow'
                          )}
                        >
                          {monthShort.format(date).replace(/\.$/, '')}
                          {partial && <sup className="text-chart-net-flow">*</sup>}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {!privacy && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 text-chart-net-flow"
                  >
                    <svg
                      className="size-full overflow-visible"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      <polyline
                        points={(finalSegmentIsPartial ? points.slice(0, -1) : points).join(' ')}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                      {finalSegmentIsPartial && (
                        <polyline
                          points={points.slice(-2).join(' ')}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeDasharray="4 4"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>
                    {netFlows.map((value, index) => (
                      <span
                        key={months[index].date.getTime()}
                        className={cn(
                          'absolute top-(--point-y) left-(--point-x) size-2 -translate-1/2 rounded-full border border-card bg-current',
                          index === selectedIndex && 'size-3 border-2'
                        )}
                        style={{
                          '--point-y': `${scale.y(value)}%`,
                          '--point-x': `${((index + 0.5) / months.length) * 100}%`,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-11 mb-3 text-right text-xs text-muted-foreground">
              {currentIndex >= 0 && (
                <>
                  *{' '}
                  {t('trendThroughDate').replace(
                    '{date}',
                    today.toLocaleDateString(locale, { month: 'long', day: 'numeric' })
                  )}
                </>
              )}
            </div>

            <div aria-live="polite" className="rounded-xl border bg-secondary/60 px-3 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h4 className="text-sm font-semibold first-letter:uppercase">
                  {monthFormat.format(selected.date)}
                </h4>
                {selectedIndex === currentIndex && (
                  <span className="text-xs text-chart-net-flow">{t('trendPartialMonth')}</span>
                )}
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2">
                {[
                  { label: t('income'), amount: formatCurrency(selected.income, currency) },
                  { label: t('expenses'), amount: formatCurrency(selected.expenses, currency) },
                  { label: t('netFlow'), amount: formatCurrencyWithSign(net, currency), sign: net },
                ].map(({ label, amount, sign }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd
                      aria-hidden={privacy || undefined}
                      className="mt-0.5 text-sm font-semibold wrap-anywhere tabular-nums"
                    >
                      <BlurredAmount colorBySign={sign}>{amount}</BlurredAmount>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </>
        ) : (
          <div className="flex h-50 items-center justify-center text-sm text-muted-foreground">
            {t('noTransactionDataYet')}
          </div>
        )}
      </section>
    </div>
  )
}
