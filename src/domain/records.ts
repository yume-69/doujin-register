// 譲渡と取り消しの記録を作る。履歴の表示に使う情報もここで扱う。

import { cancelledIds } from './ledger'
import type {
  CancelTx,
  GiftReason,
  GiftTx,
  Member,
  Transaction,
  TxBase,
  TxLine,
} from './types'

export const GIFT_REASONS: GiftReason[] = ['知人・関係者', '交換', '見本誌の提出', 'その他']

/** 譲渡の取引を作る。単価は0で記録し、売上には入れない */
export function buildGift(
  base: TxBase,
  lines: readonly Omit<TxLine, 'price'>[],
  to: string,
  reason: GiftReason,
  received?: string,
): GiftTx {
  const gift: GiftTx = {
    ...base,
    kind: 'gift',
    lines: lines.map((l) => ({ itemId: l.itemId, qty: l.qty, price: 0 })),
    to: to.trim(),
    reason,
  }
  // 受け取った物は交換のときだけ残す
  const got = received?.trim()
  if (reason === '交換' && got) gift.received = got
  return gift
}

/** 取り消しの取引を作る（元の取引は書き換えない） */
export function buildCancel(base: TxBase, targetId: string): CancelTx {
  return { ...base, kind: 'cancel', targetId }
}

/** 取り消しができるのは代表者だけ */
export function canCancel(member: Member | undefined): boolean {
  return member?.role === '代表者'
}

/**
 * 取り消せるか。理由があれば返し、取り消せるなら null。
 * すでに取り消した取引や、取り消しの記録そのものは取り消せない。
 */
export function cancelProblem(
  txs: readonly Transaction[],
  targetId: string,
  member: Member | undefined,
): '権限なし' | '対象なし' | '取り消し済み' | null {
  if (!canCancel(member)) return '権限なし'
  const target = txs.find((t) => t.id === targetId)
  if (!target || target.kind === 'cancel') return '対象なし'
  if (cancelledIds(txs).has(targetId)) return '取り消し済み'
  return null
}

/** これまでの譲り先。新しく使った順に、重なりなく返す（入力候補用） */
export function pastRecipients(txs: readonly Transaction[]): string[] {
  const names: string[] = []
  for (let i = txs.length - 1; i >= 0; i--) {
    const tx = txs[i]
    if (tx.kind !== 'gift' || !tx.to || names.includes(tx.to)) continue
    names.push(tx.to)
  }
  return names
}

/** 履歴に並べる取引（そのイベントの販売と譲渡、新しい順） */
export function historyOf(
  txs: readonly Transaction[],
  eventId: string,
): Exclude<Transaction, CancelTx>[] {
  return txs
    .filter((t): t is Exclude<Transaction, CancelTx> => t.kind !== 'cancel' && t.eventId === eventId)
    .reverse()
}
