import { describe, expect, it } from 'vitest'
import {
  buildSale,
  canAddOne,
  cartCount,
  cartLines,
  changeQty,
  checkoutProblem,
} from './cart'
import { toItemMap } from './ledger'
import type { Item } from './types'

const items: Item[] = [
  { id: 'A', circleId: 'c1', name: '新刊A', type: '新刊', price: 500, authorId: 'm1' },
  { id: 'B', circleId: 'c1', name: '既刊B', type: '既刊', price: 300, authorId: 'm2' },
  {
    id: 'S',
    circleId: 'c1',
    name: 'セット',
    type: 'セット',
    price: 700,
    authorId: 'm1',
    parts: [
      { itemId: 'A', qty: 1 },
      { itemId: 'B', qty: 1 },
    ],
  },
]
const itemMap = toItemMap(items)
// 残り：新刊A 2冊・既刊B 1冊 → セットは1つまで
const remaining = new Map([
  ['A', 2],
  ['B', 1],
  ['S', 1],
])

describe('changeQty', () => {
  it('増やす・減らす。0になったら消す。元のカートは変えない', () => {
    const empty = {}
    const one = changeQty(empty, 'A', 1)
    expect(one).toEqual({ A: 1 })
    expect(empty).toEqual({})
    expect(changeQty(changeQty(one, 'A', 1), 'A', -1)).toEqual({ A: 1 })
    expect(changeQty(one, 'A', -1)).toEqual({})
  })
})

describe('cartLines と cartCount', () => {
  it('今の値段で明細にし、登録されていない頒布物は外す', () => {
    const cart = { A: 2, S: 1, gone: 3 }
    expect(cartLines(cart, itemMap)).toEqual([
      { itemId: 'A', qty: 2, price: 500 },
      { itemId: 'S', qty: 1, price: 700 },
    ])
    expect(cartCount({ A: 2, S: 1 })).toBe(3)
  })
})

describe('canAddOne', () => {
  it('残りの範囲なら足せる', () => {
    expect(canAddOne({}, 'A', remaining, itemMap)).toBe(true)
    expect(canAddOne({ A: 1 }, 'A', remaining, itemMap)).toBe(true)
  })

  it('残りを使い切ったら足せない', () => {
    expect(canAddOne({ A: 2 }, 'A', remaining, itemMap)).toBe(false)
  })

  it('単品をカートに入れると、同じ単品を使うセットは足せなくなる', () => {
    expect(canAddOne({}, 'S', remaining, itemMap)).toBe(true)
    expect(canAddOne({ B: 1 }, 'S', remaining, itemMap)).toBe(false)
    expect(canAddOne({ S: 1 }, 'A', remaining, itemMap)).toBe(true)
    expect(canAddOne({ S: 1 }, 'B', remaining, itemMap)).toBe(false)
  })
})

describe('checkoutProblem', () => {
  const lines = cartLines({ A: 1, B: 1 }, itemMap)

  it('空のカートは確定できない', () => {
    expect(checkoutProblem([], 1000, remaining, itemMap)).toBe('空')
  })

  it('お預かりが合計に足りなければ確定できない', () => {
    expect(checkoutProblem(lines, 799, remaining, itemMap)).toBe('預かり不足')
  })

  it('ちょうど以上なら確定できる', () => {
    expect(checkoutProblem(lines, 800, remaining, itemMap)).toBeNull()
    expect(checkoutProblem(lines, 1000, remaining, itemMap)).toBeNull()
  })

  it('お会計の間に別のタブで売れて在庫が足りなくなったら確定できない', () => {
    const after = new Map([
      ['A', 2],
      ['B', 0],
      ['S', 0],
    ])
    expect(checkoutProblem(lines, 1000, after, itemMap)).toBe('在庫不足')
  })
})

describe('buildSale', () => {
  it('合計を明細から計算し、預かり金を記録する', () => {
    const base = {
      id: 't1',
      circleId: 'c1',
      eventId: 'e1',
      at: 1,
      memberId: 'm1',
      deviceId: 'd1',
    }
    const sale = buildSale(base, cartLines({ A: 1, S: 2 }, itemMap), 2000)
    expect(sale).toEqual({
      ...base,
      kind: 'sale',
      lines: [
        { itemId: 'A', qty: 1, price: 500 },
        { itemId: 'S', qty: 2, price: 700 },
      ],
      total: 1900,
      paid: 2000,
    })
  })
})
