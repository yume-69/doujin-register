// 取引の記録から、在庫・売上・つり銭箱の金額を計算する。
// 取引は追記のみ。取り消しは「取り消し」の取引を足すことで表し、元の記録は残す。

import type {
  CircleEvent,
  GiftTx,
  Item,
  SaleTx,
  Transaction,
  TxLine,
} from './types'

type ItemMap = ReadonlyMap<string, Item>

export function toItemMap(items: readonly Item[]): Map<string, Item> {
  return new Map(items.map((item) => [item.id, item]))
}

/** 取り消された取引の id の集合（取り消しの取り消しは扱わない） */
export function cancelledIds(txs: readonly Transaction[]): Set<string> {
  const ids = new Set<string>()
  for (const tx of txs) {
    if (tx.kind === 'cancel') ids.add(tx.targetId)
  }
  return ids
}

/** そのイベントの、取り消されていない販売と譲渡 */
export function activeTxs(
  txs: readonly Transaction[],
  eventId: string,
): (SaleTx | GiftTx)[] {
  const cancelled = cancelledIds(txs)
  return txs.filter(
    (tx): tx is SaleTx | GiftTx =>
      tx.kind !== 'cancel' && tx.eventId === eventId && !cancelled.has(tx.id),
  )
}

/**
 * 明細1行が減らす単品の数。セットは中身の単品に分ける。
 * 登録されていない頒布物は数えない。
 */
export function unitsOfLine(line: TxLine, items: ItemMap): Map<string, number> {
  const units = new Map<string, number>()
  const item = items.get(line.itemId)
  if (!item) return units
  if (item.type === 'セット') {
    for (const part of item.parts ?? []) {
      units.set(part.itemId, (units.get(part.itemId) ?? 0) + part.qty * line.qty)
    }
  } else {
    units.set(item.id, line.qty)
  }
  return units
}

function addUnits(into: Map<string, number>, from: Map<string, number>): void {
  for (const [id, qty] of from) into.set(id, (into.get(id) ?? 0) + qty)
}

/** 単品ごとに、販売と譲渡で出ていった数 */
export function usedUnits(
  txs: readonly Transaction[],
  eventId: string,
  items: ItemMap,
): Map<string, number> {
  const used = new Map<string, number>()
  for (const tx of activeTxs(txs, eventId)) {
    for (const line of tx.lines) addUnits(used, unitsOfLine(line, items))
  }
  return used
}

export interface UnitBreakdown {
  /** 販売で出た数（セットで出た分を含む） */
  sold: number
  /** 譲渡で出た数（セットで出た分を含む） */
  gifted: number
}

/** 単品ごとに、販売と譲渡のそれぞれで出ていった数（在庫一覧用） */
export function unitBreakdown(
  txs: readonly Transaction[],
  eventId: string,
  items: ItemMap,
): Map<string, UnitBreakdown> {
  const result = new Map<string, UnitBreakdown>()
  for (const tx of activeTxs(txs, eventId)) {
    for (const line of tx.lines) {
      for (const [id, qty] of unitsOfLine(line, items)) {
        const b = result.get(id) ?? { sold: 0, gifted: 0 }
        if (tx.kind === 'sale') b.sold += qty
        else b.gifted += qty
        result.set(id, b)
      }
    }
  }
  return result
}

/**
 * 頒布物ごとの残り数。
 * 単品は「搬入数 − 出ていった数」。オフラインの端末が同時に売ると負になることがあり、
 * その場合も負のまま返す（売りすぎに気付けるように）。
 * セットは中身の残りから作れる数（0未満にはしない）。
 */
export function remainingStock(
  event: CircleEvent,
  items: readonly Item[],
  txs: readonly Transaction[],
): Map<string, number> {
  const itemMap = toItemMap(items)
  const used = usedUnits(txs, event.id, itemMap)
  const remaining = new Map<string, number>()
  for (const item of items) {
    if (item.type === 'セット') continue
    remaining.set(item.id, (event.brought[item.id] ?? 0) - (used.get(item.id) ?? 0))
  }
  for (const item of items) {
    if (item.type !== 'セット') continue
    const parts = item.parts ?? []
    let sets = parts.length === 0 ? 0 : Infinity
    for (const part of parts) {
      if (part.qty <= 0) continue
      const left = remaining.get(part.itemId) ?? 0
      sets = Math.min(sets, Math.floor(left / part.qty))
    }
    remaining.set(item.id, Math.max(0, sets === Infinity ? 0 : sets))
  }
  return remaining
}

/**
 * 明細をそのまま記録したときに足りなくなる単品と、その不足数。
 * 空なら記録してよい。
 */
export function shortages(
  lines: readonly TxLine[],
  remaining: ReadonlyMap<string, number>,
  items: ItemMap,
): Map<string, number> {
  const need = new Map<string, number>()
  for (const line of lines) addUnits(need, unitsOfLine(line, items))
  const short = new Map<string, number>()
  for (const [id, qty] of need) {
    const left = Math.max(0, remaining.get(id) ?? 0)
    if (qty > left) short.set(id, qty - left)
  }
  return short
}

export interface ItemCount {
  /** 頒布物そのものとして売れた数（セットに含まれた分は数えない） */
  sold: number
  /** 売上（記録した時点の単価で計算） */
  sales: number
  /** 譲渡した数 */
  gifted: number
}

/** 頒布物ごとの販売数・売上・譲渡数 */
export function itemCounts(
  txs: readonly Transaction[],
  eventId: string,
): Map<string, ItemCount> {
  const counts = new Map<string, ItemCount>()
  const get = (id: string) => {
    let c = counts.get(id)
    if (!c) {
      c = { sold: 0, sales: 0, gifted: 0 }
      counts.set(id, c)
    }
    return c
  }
  for (const tx of activeTxs(txs, eventId)) {
    for (const line of tx.lines) {
      const c = get(line.itemId)
      if (tx.kind === 'sale') {
        c.sold += line.qty
        c.sales += line.price * line.qty
      } else {
        c.gifted += line.qty
      }
    }
  }
  return counts
}

/** 作者（メンバー）ごとの売上。セットはセットの作者に入る。譲渡は含めない */
export function salesByAuthor(
  txs: readonly Transaction[],
  eventId: string,
  items: ItemMap,
): Map<string, number> {
  const sales = new Map<string, number>()
  for (const [itemId, c] of itemCounts(txs, eventId)) {
    const item = items.get(itemId)
    if (!item || c.sales === 0) continue
    sales.set(item.authorId, (sales.get(item.authorId) ?? 0) + c.sales)
  }
  return sales
}

export interface CashSummary {
  changeFund: number
  /** 取り消されていない販売の合計 */
  sales: number
  /** つり銭箱に入っているはずの金額 */
  expected: number
  saleCount: number
}

export function cashSummary(
  event: CircleEvent,
  txs: readonly Transaction[],
): CashSummary {
  let sales = 0
  let saleCount = 0
  for (const tx of activeTxs(txs, event.id)) {
    if (tx.kind !== 'sale') continue
    sales += tx.total
    saleCount += 1
  }
  return {
    changeFund: event.changeFund,
    sales,
    expected: event.changeFund + sales,
    saleCount,
  }
}

/** 明細の合計金額 */
export function linesTotal(lines: readonly TxLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.qty, 0)
}
