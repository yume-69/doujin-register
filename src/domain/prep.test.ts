import { describe, expect, it } from 'vitest'
import {
  canDeleteEvent,
  carryOver,
  deleteItemProblem,
  eventFromDraft,
  eventProblems,
  itemFromDraft,
  itemProblems,
  parseCount,
  previousEvent,
  sortItems,
  type EventDraft,
  type ItemDraft,
} from './prep'
import type { CircleEvent, Item, SaleTx } from './types'

const item = (id: string, type: Item['type'], extra: Partial<Item> = {}): Item => ({
  id,
  circleId: 'c1',
  name: id,
  type,
  price: 500,
  authorId: 'm1',
  ...extra,
})

const A = item('A', '新刊', { sort: 2 })
const B = item('B', '既刊', { sort: 1 })
const S = item('S', 'セット', {
  parts: [
    { itemId: 'A', qty: 1 },
    { itemId: 'B', qty: 1 },
  ],
})
const items = [S, B, A]

const draft = (patch: Partial<ItemDraft> = {}): ItemDraft => ({
  name: '新しい本',
  type: '新刊',
  price: '700',
  authorId: 'm1',
  parts: [],
  ...patch,
})

const sale = (eventId: string, itemId: string, qty: number): SaleTx => ({
  id: `t-${eventId}-${itemId}-${qty}`,
  circleId: 'c1',
  eventId,
  at: 1,
  memberId: 'm1',
  deviceId: 'd1',
  kind: 'sale',
  lines: [{ itemId, qty, price: 500 }],
  total: 500 * qty,
  paid: 500 * qty,
})

describe('parseCount', () => {
  it('半角・全角の数字を読み、それ以外は null', () => {
    expect(parseCount('1200')).toBe(1200)
    expect(parseCount(' １２００ ')).toBe(1200)
    expect(parseCount('0')).toBe(0)
    expect(parseCount('')).toBeNull()
    expect(parseCount('-5')).toBeNull()
    expect(parseCount('1.5')).toBeNull()
    expect(parseCount('千')).toBeNull()
  })
})

describe('sortItems', () => {
  it('種別の順、同じ種別では登録した順に並べる', () => {
    const extra = item('A2', '新刊', { sort: 1 })
    expect(sortItems([...items, extra]).map((i) => i.id)).toEqual(['A2', 'A', 'B', 'S'])
  })
})

describe('itemProblems', () => {
  it('正しい入力なら問題なし', () => {
    expect(itemProblems(draft(), items)).toEqual([])
  })

  it('名前・値段・売上が入る人の抜けを見つける', () => {
    expect(itemProblems(draft({ name: ' ', price: 'abc', authorId: '' }), items)).toEqual([
      '名前を入れてください',
      '値段は数字で入れてください',
      '売上が入る人を選んでください',
    ])
  })

  it('同じ名前は、編集中の自分と頒布をやめたもの以外で重ならないようにする', () => {
    expect(itemProblems(draft({ name: 'A' }), items)).toContain('同じ名前の頒布物があります')
    expect(itemProblems(draft({ name: 'A' }), items, 'A')).toEqual([])
    const archived = [...items, item('old', 'グッズ', { name: '古い', archived: true })]
    expect(itemProblems(draft({ name: '古い' }), archived)).toEqual([])
  })

  it('セットは中身が必要で、セットや自分自身や重複は入れられない', () => {
    expect(itemProblems(draft({ type: 'セット' }), items)).toContain('セットの中身を選んでください')
    expect(
      itemProblems(draft({ type: 'セット', parts: [{ itemId: 'S', qty: 1 }] }), items),
    ).toContain('セットの中身にセットは入れられません')
    expect(
      itemProblems(
        draft({
          type: 'セット',
          parts: [
            { itemId: 'A', qty: 1 },
            { itemId: 'A', qty: 2 },
          ],
        }),
        items,
      ),
    ).toContain('同じ頒布物が中身に2回入っています')
    expect(
      itemProblems(draft({ type: 'セット', parts: [{ itemId: 'A', qty: 0 }] }), items),
    ).toContain('中身の数は1以上にしてください')
    expect(
      itemProblems(draft({ type: 'セット', parts: [{ itemId: 'A', qty: 2 }] }), items),
    ).toEqual([])
  })
})

describe('itemFromDraft', () => {
  it('セット以外は中身を持たない', () => {
    const made = itemFromDraft(draft({ price: '１０００', parts: [{ itemId: 'A', qty: 1 }] }), {
      id: 'n',
      circleId: 'c1',
      sort: 5,
    })
    expect(made).toEqual({
      id: 'n',
      circleId: 'c1',
      name: '新しい本',
      type: '新刊',
      price: 1000,
      authorId: 'm1',
      sort: 5,
    })
  })
})

describe('deleteItemProblem', () => {
  it('記録に使われたもの、セットの中身になっているものは消せない', () => {
    expect(deleteItemProblem('A', items, [])).toBe('セットの中身')
    expect(deleteItemProblem('S', items, [sale('e1', 'S', 1)])).toBe('記録あり')
    expect(deleteItemProblem('S', items, [])).toBeNull()
  })
})

const eventDraft = (patch: Partial<EventDraft> = {}): EventDraft => ({
  name: '冬の即売会',
  date: '2026-12-30',
  space: ' A-12 ',
  changeFund: '20000',
  brought: { A: '10', B: '' },
  ...patch,
})

describe('eventProblems と eventFromDraft', () => {
  it('正しい入力なら問題なし。空の搬入数は0として残さない', () => {
    expect(eventProblems(eventDraft())).toEqual([])
    expect(eventFromDraft(eventDraft(), { id: 'e1', circleId: 'c1' })).toEqual({
      id: 'e1',
      circleId: 'c1',
      name: '冬の即売会',
      date: '2026-12-30',
      space: 'A-12',
      changeFund: 20000,
      brought: { A: 10 },
    })
  })

  it('名前・日付・金額・搬入数の間違いを見つける', () => {
    expect(
      eventProblems(eventDraft({ name: '', date: '', changeFund: 'x', brought: { A: '-1' } })),
    ).toEqual([
      'イベント名を入れてください',
      '日付を選んでください',
      'おつりの準備額は数字で入れてください',
      '搬入数は数字で入れてください',
    ])
  })
})

describe('前回の残り数', () => {
  const e1: CircleEvent = {
    id: 'e1',
    circleId: 'c1',
    name: '夏',
    date: '2026-08-15',
    changeFund: 0,
    brought: { A: 10, B: 2 },
  }
  const e2: CircleEvent = { ...e1, id: 'e2', name: '冬', date: '2026-12-30', brought: {} }

  it('前のイベントの残り数を、次の搬入数の初期値にする（売り切れは入れない）', () => {
    const txs = [sale('e1', 'S', 2), sale('e1', 'A', 1)]
    expect(carryOver(e1, items, txs)).toEqual({ A: 7 })
  })

  it('指定した日付以前で一番新しいイベントを選ぶ', () => {
    expect(previousEvent([e1, e2], '2026-12-30', 'e2')?.id).toBe('e1')
    expect(previousEvent([e1, e2], '2026-08-01')).toBeUndefined()
  })

  it('取引のあるイベントは消せない', () => {
    expect(canDeleteEvent('e1', [sale('e1', 'A', 1)])).toBe(false)
    expect(canDeleteEvent('e2', [sale('e1', 'A', 1)])).toBe(true)
  })
})
