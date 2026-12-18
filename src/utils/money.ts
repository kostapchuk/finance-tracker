export const MONEY_FRACTION_DIGITS = 2

const cents = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumFractionDigits: MONEY_FRACTION_DIGITS,
})

export function roundMoney(amount: number): number {
  return Number.isFinite(amount) ? Number(cents.format(amount)) + 0 : amount
}

export function isCryptoCurrency(currency: string | undefined): boolean {
  return currency === 'BTC' || currency === 'ETH' || currency === 'USDT'
}

export function roundCurrencyAmount(amount: number, currency: string | undefined): number {
  if (isCryptoCurrency(currency)) return amount
  return roundMoney(amount)
}
