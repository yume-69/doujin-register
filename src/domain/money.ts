/** 円を「¥1,000」「−¥500」の形で表示する */
export function formatYen(amount: number): string {
  const sign = amount < 0 ? '−' : ''
  return `${sign}¥${Math.abs(amount).toLocaleString('ja-JP')}`
}

/** お預かりの候補（ちょうど・千円単位・五千円単位・一万円単位）を最大4つ返す */
export function quickPaidAmounts(total: number): number[] {
  const candidates = [
    total,
    Math.ceil(total / 1000) * 1000,
    Math.ceil(total / 5000) * 5000,
    Math.ceil(total / 10000) * 10000,
    10000,
  ]
  return [...new Set(candidates)].filter((v) => v >= total).slice(0, 4)
}
