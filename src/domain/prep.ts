// 準備（頒布物とイベントの登録）で使う確認と計算

import { remainingStock } from './ledger'
import type { CircleEvent, Item, ItemType, SetPart, Transaction } from './types'

export const ITEM_TYPES: ItemType[] = ['新刊', '既刊', 'グッズ', 'セット', '無料配布']

/** 値段・数量の上限（打ち間違いを防ぐ） */
export const MAX_PRICE = 1_000_000
export const MAX_COUNT = 100_000

/** 種別の順、同じ種別の中では登録した順に並べる */
export function sortItems(items: readonly Item[]): Item[] {
  const rank = (t: ItemType) => ITEM_TYPES.indexOf(t)
  return [...items].sort(
    (a, b) =>
      rank(a.type) - rank(b.type) ||
      (a.sort ?? 0) - (b.sort ?? 0) ||
      a.name.localeCompare(b.name, 'ja'),
  )
}

/** 半角・全角の数字だけの文字を数にする。空や数字以外は null */
export function parseCount(text: string): number | null {
  const half = text.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  if (!/^\d+$/.test(half)) return null
  return Number(half)
}

export interface ItemDraft {
  name: string
  type: ItemType
  price: string
  authorId: string
  parts: SetPart[]
}

/** 頒布物の入力の問題点。空なら保存できる */
export function itemProblems(
  draft: ItemDraft,
  items: readonly Item[],
  editingId?: string,
): string[] {
  const problems: string[] = []
  const name = draft.name.trim()
  if (name === '') problems.push('名前を入れてください')
  else if (name.length > 60) problems.push('名前は60文字までにしてください')
  else if (items.some((i) => i.id !== editingId && !i.archived && i.name.trim() === name)) {
    problems.push('同じ名前の頒布物があります')
  }

  const price = parseCount(draft.price)
  if (price === null) problems.push('値段は数字で入れてください')
  else if (price > MAX_PRICE) problems.push('値段が大きすぎます')

  if (draft.authorId === '') problems.push('売上が入る人を選んでください')

  if (draft.type === 'セット') {
    if (draft.parts.length === 0) problems.push('セットの中身を選んでください')
    const seen = new Set<string>()
    for (const part of draft.parts) {
      const item = items.find((i) => i.id === part.itemId)
      if (!item || item.id === editingId) problems.push('セットの中身に選べない頒布物があります')
      else if (item.type === 'セット') problems.push('セットの中身にセットは入れられません')
      if (!Number.isInteger(part.qty) || part.qty < 1) problems.push('中身の数は1以上にしてください')
      if (seen.has(part.itemId)) problems.push('同じ頒布物が中身に2回入っています')
      seen.add(part.itemId)
    }
  }
  return [...new Set(problems)]
}

/** 入力から頒布物を作る（確認が済んでいる前提） */
export function itemFromDraft(
  draft: ItemDraft,
  base: { id: string; circleId: string; sort: number; archived?: boolean },
): Item {
  const item: Item = {
    id: base.id,
    circleId: base.circleId,
    name: draft.name.trim(),
    type: draft.type,
    price: parseCount(draft.price) ?? 0,
    authorId: draft.authorId,
    sort: base.sort,
  }
  if (draft.type === 'セット') item.parts = draft.parts.map((p) => ({ ...p }))
  if (base.archived) item.archived = true
  return item
}

/**
 * 頒布物を消せない理由。消せるなら null。
 * 記録やセットに使われているものは、消すと計算が崩れるので「頒布をやめる」にしてもらう。
 */
export function deleteItemProblem(
  itemId: string,
  items: readonly Item[],
  txs: readonly Transaction[],
): '記録あり' | 'セットの中身' | null {
  const used = txs.some((t) => t.kind !== 'cancel' && t.lines.some((l) => l.itemId === itemId))
  if (used) return '記録あり'
  const inSet = items.some((i) => i.id !== itemId && i.parts?.some((p) => p.itemId === itemId))
  if (inSet) return 'セットの中身'
  return null
}

export interface EventDraft {
  name: string
  date: string
  space: string
  changeFund: string
  /** 単品の id ごとの搬入数（入力中の文字） */
  brought: Record<string, string>
}

/** イベントの入力の問題点。空なら保存できる */
export function eventProblems(draft: EventDraft): string[] {
  const problems: string[] = []
  const name = draft.name.trim()
  if (name === '') problems.push('イベント名を入れてください')
  else if (name.length > 60) problems.push('イベント名は60文字までにしてください')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) problems.push('日付を選んでください')
  if (draft.space.trim().length > 20) problems.push('スペース番号は20文字までにしてください')
  const fund = parseCount(draft.changeFund)
  if (fund === null) problems.push('おつりの準備額は数字で入れてください')
  else if (fund > MAX_PRICE) problems.push('おつりの準備額が大きすぎます')
  for (const text of Object.values(draft.brought)) {
    if (text.trim() === '') continue
    const n = parseCount(text)
    if (n === null) {
      problems.push('搬入数は数字で入れてください')
      break
    }
    if (n > MAX_COUNT) {
      problems.push('搬入数が大きすぎます')
      break
    }
  }
  return problems
}

/** 入力からイベントを作る。空の搬入数は0として扱い、0のものは残さない */
export function eventFromDraft(draft: EventDraft, base: { id: string; circleId: string }): CircleEvent {
  const brought: Record<string, number> = {}
  for (const [id, text] of Object.entries(draft.brought)) {
    const n = parseCount(text) ?? 0
    if (n > 0) brought[id] = n
  }
  const event: CircleEvent = {
    id: base.id,
    circleId: base.circleId,
    name: draft.name.trim(),
    date: draft.date,
    changeFund: parseCount(draft.changeFund) ?? 0,
    brought,
  }
  const space = draft.space.trim()
  if (space) event.space = space
  return event
}

/** 前のイベントの残り数（マイナスは0）。次のイベントの搬入数の初期値に使う */
export function carryOver(
  previous: CircleEvent,
  items: readonly Item[],
  txs: readonly Transaction[],
): Record<string, number> {
  const remaining = remainingStock(previous, items, txs)
  const result: Record<string, number> = {}
  for (const item of items) {
    if (item.type === 'セット') continue
    const n = Math.max(0, remaining.get(item.id) ?? 0)
    if (n > 0) result[item.id] = n
  }
  return result
}

/** 指定したイベントより前で、一番新しいイベント */
export function previousEvent(
  events: readonly CircleEvent[],
  date: string,
  excludeId?: string,
): CircleEvent | undefined {
  return [...events]
    .filter((e) => e.id !== excludeId && e.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
}

/** 取引のあるイベントは消せない */
export function canDeleteEvent(eventId: string, txs: readonly Transaction[]): boolean {
  return !txs.some((t) => t.eventId === eventId)
}
