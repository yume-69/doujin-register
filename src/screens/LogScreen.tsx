// 履歴画面：取引を新しい順に並べる。取り消しは代表者だけができ、元の記録は残す

import { useState, type ReactNode } from 'react'
import { cancelledIds } from '../domain/ledger'
import { formatYen } from '../domain/money'
import { historyOf } from '../domain/records'
import type { CancelTx, Item, Transaction } from '../domain/types'

type HistoryTx = Exclude<Transaction, CancelTx>

/** 項目の区切り（全角の空白） */
const SP = '\u3000'

/** 時刻を「14:05」の形で表示する */
export function formatTime(at: number): string {
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 取引1件の表示（履歴画面と譲渡画面で共通） */
export function HistoryRow({
  tx,
  itemMap,
  cancelled,
  action,
}: {
  tx: HistoryTx
  itemMap: ReadonlyMap<string, Item>
  cancelled: boolean
  action?: ReactNode
}) {
  const what = tx.lines
    .map((l) => `${itemMap.get(l.itemId)?.name ?? '削除した頒布物'} ×${l.qty}`)
    .join('、')
  const sub =
    tx.kind === 'sale'
      ? `${formatTime(tx.at)}${SP}預かり ${formatYen(tx.paid)}`
      : `${formatTime(tx.at)}${SP}${tx.to || '譲り先未入力'}${tx.received ? `${SP}受取：${tx.received}` : ''}`

  return (
    <li>
      <span className={cancelled ? 'gone' : undefined}>
        {tx.kind === 'sale' ? (
          <>
            <span className="tag">頒布</span>
            {formatYen(tx.total)}
          </>
        ) : (
          <>
            <span className="tag g">譲渡</span>
            {tx.reason}
          </>
        )}
        {SP}
        {what}
      </span>
      <span className="k">
        {sub}
        {cancelled && `${SP}取り消し済み`}
      </span>
      {action}
    </li>
  )
}

interface Props {
  txs: readonly Transaction[]
  eventId: string
  itemMap: ReadonlyMap<string, Item>
  isRep: boolean
  onToggleRep: (v: boolean) => void
  onCancel: (targetId: string) => void
}

export function LogScreen({ txs, eventId, itemMap, isRep, onToggleRep, onCancel }: Props) {
  // 取り消しは2回押して確定する（押し間違い防止）
  const [armed, setArmed] = useState<string | null>(null)
  const history = historyOf(txs, eventId)
  const cancelled = cancelledIds(txs)

  return (
    <main className="body">
      <h2>取引履歴</h2>
      <p className="toggle">
        <input
          type="checkbox"
          id="rep"
          checked={isRep}
          onChange={(e) => {
            onToggleRep(e.target.checked)
            setArmed(null)
          }}
        />
        <label htmlFor="rep">代表者として操作する（ログインを作るまでの仮の切り替え）</label>
      </p>
      {!isRep && <p className="note">取り消しは代表者だけができます。</p>}

      {history.length === 0 ? (
        <p className="empty">まだ取引はありません</p>
      ) : (
        <ul className="log">
          {history.map((tx) => {
            const off = cancelled.has(tx.id)
            return (
              <HistoryRow
                key={tx.id}
                tx={tx}
                itemMap={itemMap}
                cancelled={off}
                action={
                  off ? undefined : (
                    <button
                      type="button"
                      className={armed === tx.id ? 'x armed' : 'x'}
                      disabled={!isRep}
                      onClick={() => {
                        if (armed === tx.id) {
                          onCancel(tx.id)
                          setArmed(null)
                        } else {
                          setArmed(tx.id)
                        }
                      }}
                    >
                      {armed === tx.id ? 'もう一度押して取り消す' : '取り消し'}
                    </button>
                  )
                }
              />
            )
          })}
        </ul>
      )}
    </main>
  )
}
