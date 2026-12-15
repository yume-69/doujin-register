import { describe, expect, it } from 'vitest'
import { formatYen, quickPaidAmounts } from './money'

describe('formatYen', () => {
  it('3桁区切りで表示する', () => {
    expect(formatYen(1500)).toBe('¥1,500')
    expect(formatYen(0)).toBe('¥0')
  })
  it('マイナスは全角の負号を付ける', () => {
    expect(formatYen(-500)).toBe('−¥500')
  })
})

describe('quickPaidAmounts', () => {
  it('ちょうど・千円・五千円・一万円の順に重複なく出す', () => {
    expect(quickPaidAmounts(2600)).toEqual([2600, 3000, 5000, 10000])
  })
  it('ちょうどの金額と重なる候補は1つにまとめる', () => {
    expect(quickPaidAmounts(5000)).toEqual([5000, 10000])
  })
  it('一万円を超える合計では、合計以上の候補だけを出す', () => {
    expect(quickPaidAmounts(12300)).toEqual([12300, 13000, 15000, 20000])
  })
})
