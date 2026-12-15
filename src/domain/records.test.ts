import { describe, expect, it } from 'vitest'
import { activeTxs, remainingStock, salesByAuthor, toItemMap, unitBreakdown } from './ledger'
import {
  buildCancel,
  buildGift,
  cancelProblem,
  canCancel,
  historyOf,
  pastRecipients,
} from './records'
import type { CircleEvent, Item, Member, SaleTx, Transaction } from './types'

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
const event: CircleEvent = {
  id: 'e1',
  circleId: 'c1',
  name: 'テスト',
  date: '2026-12-30',
  changeFund: 0,
  brought: { A: 10, B: 10 },
}

const rep: Member = { id: 'm1', circleId: 'c1', displayName: '代表', role: '代表者' }
const member: Member = { id: 'm2', circleId: 'c1', displayName: '仲間', role: 'メンバー' }

let seq = 0
const base = (eventId = 'e1') => ({
  id: `t${++seq}`,
  circleId: 'c1',
  eventId,
  at: seq,
  memberId: 'm1',
  deviceId: 'd1',
})
const sale = (itemId: string, qty: number): SaleTx => {
  const price = itemMap.get(itemId)!.price
  return {
    ...base(),
    kind: 'sale',
    lines: [{ itemId, qty, price }],
    total: price * qty,
    paid: price * qty,
  }
}

describe('buildGift', () => {
  it('単価0で記録し、在庫は減るが売上には入らない', () => {
    const gift = buildGift(base(), [{ itemId: 'S', qty: 1 }], ' 友人 ', '知人・関係者')
    expect(gift.lines).toEqual([{ itemId: 'S', qty: 1, price: 0 }])
    expect(gift.to).toBe('友人')
    expect(gift.received).toBeUndefined()

    const r = remainingStock(event, items, [gift])
    expect(r.get('A')).toBe(9)
    expect(r.get('B')).toBe(9)
    expect(salesByAuthor([gift], 'e1', itemMap).size).toBe(0)
  })

  it('受け取った物は交換のときだけ残す', () => {
    const swap = buildGift(base(), [{ itemId: 'A', qty: 1 }], 'X', '交換', ' 相手の新刊 ')
    expect(swap.received).toBe('相手の新刊')
    const other = buildGift(base(), [{ itemId: 'A', qty: 1 }], 'X', 'その他', '相手の新刊')
    expect(other.received).toBeUndefined()
    const blank = buildGift(base(), [{ itemId: 'A', qty: 1 }], 'X', '交換', '  ')
    expect(blank.received).toBeUndefined()
  })
})

describe('取り消し', () => {
  it('代表者だけが取り消せる', () => {
    expect(canCancel(rep)).toBe(true)
    expect(canCancel(member)).toBe(false)
    expect(canCancel(undefined)).toBe(false)
  })

  it('取り消せない場合の理由を返す', () => {
    const s = sale('A', 1)
    const c = buildCancel(base(), s.id)
    const txs: Transaction[] = [s]
    expect(cancelProblem(txs, s.id, member)).toBe('権限なし')
    expect(cancelProblem(txs, 'nothing', rep)).toBe('対象なし')
    expect(cancelProblem(txs, s.id, rep)).toBeNull()
    expect(cancelProblem([s, c], s.id, rep)).toBe('取り消し済み')
    expect(cancelProblem([s, c], c.id, rep)).toBe('対象なし')
  })

  it('取り消しても元の記録は履歴に残り、計算からは外れる', () => {
    const s = sale('A', 2)
    const txs = [s, buildCancel(base(), s.id)]
    expect(historyOf(txs, 'e1')).toEqual([s])
    expect(activeTxs(txs, 'e1')).toEqual([])
  })
})

describe('historyOf', () => {
  it('そのイベントの販売と譲渡を新しい順に並べる', () => {
    const s1 = sale('A', 1)
    const other = { ...sale('A', 1), eventId: 'e2' }
    const g = buildGift(base(), [{ itemId: 'B', qty: 1 }], 'X', '交換')
    expect(historyOf([s1, other, g], 'e1').map((t) => t.id)).toEqual([g.id, s1.id])
  })
})

describe('pastRecipients', () => {
  it('新しく使った順に、重なりと空欄を除いて返す', () => {
    const gift = (to: string) => buildGift(base(), [{ itemId: 'A', qty: 1 }], to, '交換')
    const txs = [gift('ひかり'), gift('そうた'), sale('A', 1), gift(''), gift('ひかり')]
    expect(pastRecipients(txs)).toEqual(['ひかり', 'そうた'])
  })
})

describe('unitBreakdown', () => {
  it('セットで出た分も中身の単品に含め、販売と譲渡を分けて数える', () => {
    const s = sale('S', 2)
    const g = buildGift(base(), [{ itemId: 'A', qty: 1 }], 'X', '交換')
    const b = unitBreakdown([s, g, sale('B', 1)], 'e1', itemMap)
    expect(b.get('A')).toEqual({ sold: 2, gifted: 1 })
    expect(b.get('B')).toEqual({ sold: 3, gifted: 0 })
  })
})
