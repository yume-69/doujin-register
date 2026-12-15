import { describe, expect, it } from 'vitest'
import {
  activeTxs,
  cashSummary,
  itemCounts,
  linesTotal,
  remainingStock,
  salesByAuthor,
  shortages,
  toItemMap,
} from './ledger'
import type {
  CancelTx,
  CircleEvent,
  GiftTx,
  Item,
  SaleTx,
  TxLine,
} from './types'

const item = (
  id: string,
  type: Item['type'],
  price: number,
  authorId: string,
  parts?: Item['parts'],
): Item => ({ id, circleId: 'c1', name: id, type, price, authorId, parts })

// 新刊A（m1）・既刊B（m2）・グッズG（m2）
// セットS = A＋B（m1）、セットS2 = A×2（m1）
const items: Item[] = [
  item('A', '新刊', 500, 'm1'),
  item('B', '既刊', 300, 'm2'),
  item('G', 'グッズ', 1000, 'm2'),
  item('S', 'セット', 700, 'm1', [
    { itemId: 'A', qty: 1 },
    { itemId: 'B', qty: 1 },
  ]),
  item('S2', 'セット', 900, 'm1', [{ itemId: 'A', qty: 2 }]),
]
const itemMap = toItemMap(items)

const event: CircleEvent = {
  id: 'e1',
  circleId: 'c1',
  name: 'テスト即売会',
  date: '2026-12-30',
  changeFund: 20000,
  brought: { A: 10, B: 3, G: 0 },
}

let seq = 0
const base = (eventId = 'e1') => ({
  id: `t${++seq}`,
  circleId: 'c1',
  eventId,
  at: seq,
  memberId: 'm1',
  deviceId: 'd1',
})
const line = (itemId: string, qty: number): TxLine => ({
  itemId,
  qty,
  price: itemMap.get(itemId)!.price,
})
const sale = (lines: TxLine[], eventId?: string): SaleTx => {
  const total = linesTotal(lines)
  return { ...base(eventId), kind: 'sale', lines, total, paid: total }
}
const gift = (lines: TxLine[]): GiftTx => ({
  ...base(),
  kind: 'gift',
  lines: lines.map((l) => ({ ...l, price: 0 })),
  to: '友人',
  reason: '知人・関係者',
})
const cancel = (targetId: string): CancelTx => ({
  ...base(),
  kind: 'cancel',
  targetId,
})

describe('remainingStock', () => {
  it('取引がなければ搬入数のまま。セットは中身から作れる数', () => {
    const r = remainingStock(event, items, [])
    expect(r.get('A')).toBe(10)
    expect(r.get('B')).toBe(3)
    expect(r.get('G')).toBe(0)
    expect(r.get('S')).toBe(3)
    expect(r.get('S2')).toBe(5)
  })

  it('セットを売ると中身の単品が減る', () => {
    const r = remainingStock(event, items, [sale([line('S', 2), line('B', 1)])])
    expect(r.get('A')).toBe(8)
    expect(r.get('B')).toBe(0)
    expect(r.get('S')).toBe(0)
    expect(r.get('S2')).toBe(4)
  })

  it('譲渡でも在庫は減る', () => {
    const r = remainingStock(event, items, [gift([line('A', 1)])])
    expect(r.get('A')).toBe(9)
  })

  it('取り消した取引は数えない（元の記録は残す）', () => {
    const s = sale([line('S', 2)])
    const txs = [s, gift([line('A', 1)]), cancel(s.id)]
    const r = remainingStock(event, items, txs)
    expect(r.get('A')).toBe(9)
    expect(r.get('B')).toBe(3)
    expect(txs).toHaveLength(3)
  })

  it('別のイベントの取引は数えない', () => {
    const r = remainingStock(event, items, [sale([line('A', 4)], 'e2')])
    expect(r.get('A')).toBe(10)
  })

  it('別々の端末で売りすぎたときは単品が負になり、セットは0になる', () => {
    const r = remainingStock(event, items, [
      sale([line('B', 2)]),
      sale([line('B', 2)]),
    ])
    expect(r.get('B')).toBe(-1)
    expect(r.get('S')).toBe(0)
  })
})

describe('shortages', () => {
  it('足りる分だけなら空', () => {
    const r = remainingStock(event, items, [])
    expect(shortages([line('S', 3)], r, itemMap).size).toBe(0)
  })

  it('セットの中身が足りないと、足りない単品と不足数を返す', () => {
    const r = remainingStock(event, items, [])
    const short = shortages([line('S', 4)], r, itemMap)
    expect([...short]).toEqual([['B', 1]])
  })

  it('同じ単品を単品とセットの両方で使う分も合わせて数える', () => {
    const r = remainingStock(event, items, [])
    const short = shortages([line('B', 2), line('S', 2)], r, itemMap)
    expect([...short]).toEqual([['B', 1]])
  })
})

describe('itemCounts と salesByAuthor', () => {
  it('販売と譲渡を分けて数え、売上は作者ごとに集める', () => {
    const txs = [
      sale([line('S', 2), line('B', 1)]),
      sale([line('A', 1)]),
      gift([line('A', 1)]),
    ]
    const counts = itemCounts(txs, 'e1')
    expect(counts.get('S')).toEqual({ sold: 2, sales: 1400, gifted: 0 })
    expect(counts.get('A')).toEqual({ sold: 1, sales: 500, gifted: 1 })
    expect(counts.get('B')).toEqual({ sold: 1, sales: 300, gifted: 0 })

    const byAuthor = salesByAuthor(txs, 'e1', itemMap)
    expect(byAuthor.get('m1')).toBe(1900)
    expect(byAuthor.get('m2')).toBe(300)
  })

  it('記録した時点の単価で計算する（あとで値段を変えても売上は変わらない）', () => {
    const txs = [sale([{ itemId: 'A', qty: 2, price: 400 }])]
    expect(salesByAuthor(txs, 'e1', itemMap).get('m1')).toBe(800)
  })
})

describe('cashSummary', () => {
  it('おつりの準備額に、取り消されていない販売の合計を足す', () => {
    const s1 = sale([line('S', 2), line('B', 1)])
    const s2 = sale([line('A', 1)])
    expect(cashSummary(event, [s1, s2, gift([line('A', 1)])])).toEqual({
      changeFund: 20000,
      sales: 2200,
      expected: 22200,
      saleCount: 2,
    })
    expect(cashSummary(event, [s1, s2, cancel(s1.id)]).expected).toBe(20500)
  })
})

describe('activeTxs', () => {
  it('取り消しの記録そのものは含めない', () => {
    const s = sale([line('A', 1)])
    expect(activeTxs([s, cancel(s.id)], 'e1')).toEqual([])
  })
})
