// お会計の途中の状態（カート）。頒布物の id ごとの数量だけを持つ。

import { linesTotal, shortages } from './ledger'
import type { Item, SaleTx, TxBase, TxLine } from './types'

export type Cart = Readonly<Record<string, number>>

type ItemMap = ReadonlyMap<string, Item>

/** 数量を増減した新しいカート。0以下になった頒布物は消す */
export function changeQty(cart: Cart, itemId: string, delta: number): Cart {
  const next = { ...cart }
  const qty = (next[itemId] ?? 0) + delta
  if (qty > 0) next[itemId] = qty
  else delete next[itemId]
  return next
}

/** カートを明細にする。単価は今の値段。登録されていない頒布物は外す */
export function cartLines(cart: Cart, items: ItemMap): TxLine[] {
  const lines: TxLine[] = []
  for (const [itemId, qty] of Object.entries(cart)) {
    const item = items.get(itemId)
    if (!item || qty <= 0) continue
    lines.push({ itemId, qty, price: item.price })
  }
  return lines
}

export function cartCount(cart: Cart): number {
  return Object.values(cart).reduce((sum, qty) => sum + qty, 0)
}

/** あと1つ足しても、どの単品も足りなくならないか */
export function canAddOne(
  cart: Cart,
  itemId: string,
  remaining: ReadonlyMap<string, number>,
  items: ItemMap,
): boolean {
  const lines = cartLines(changeQty(cart, itemId, 1), items)
  return shortages(lines, remaining, items).size === 0
}

export type CheckoutProblem = '空' | '在庫不足' | '預かり不足'

/** お会計を確定できない理由。確定できるなら null */
export function checkoutProblem(
  lines: readonly TxLine[],
  paid: number,
  remaining: ReadonlyMap<string, number>,
  items: ItemMap,
): CheckoutProblem | null {
  if (lines.length === 0) return '空'
  if (shortages(lines, remaining, items).size > 0) return '在庫不足'
  if (paid < linesTotal(lines)) return '預かり不足'
  return null
}

/** 販売の取引を作る */
export function buildSale(
  base: TxBase,
  lines: readonly TxLine[],
  paid: number,
): SaleTx {
  return {
    ...base,
    kind: 'sale',
    lines: lines.map((line) => ({ ...line })),
    total: linesTotal(lines),
    paid,
  }
}
