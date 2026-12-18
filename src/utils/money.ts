const cents = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumFractionDigits: 2,
})

export function roundMoney(amount: number): number {
  return Number.isFinite(amount) ? Number(cents.format(amount)) + 0 : amount
}

export function roundCurrencyAmount(amount: number, currency: string | undefined): number {
  if (currency === 'BTC' || currency === 'ETH' || currency === 'USDT') return amount
  return roundMoney(amount)
}
