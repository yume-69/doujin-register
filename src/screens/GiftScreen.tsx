// 譲渡画面：無償で渡した物を、売上と分けて記録する（在庫だけが減る）

import { useState } from 'react'
import { cancelledIds } from '../domain/ledger'
import { GIFT_REASONS, historyOf, pastRecipients } from '../domain/records'
import type { GiftReason, Item, Transaction } from '../domain/types'
import { HistoryRow } from './LogScreen'

export interface GiftInput {
  itemId: string
  qty: number
  to: string
  reason: GiftReason
  received: string
}

interface Props {
  items: readonly Item[]
  itemMap: ReadonlyMap<string, Item>
  remaining: ReadonlyMap<string, number>
  txs: readonly Transaction[]
  eventId: string
  /** 記録できたら true */
  onSave: (input: GiftInput) => boolean
}

export function GiftScreen({ items, itemMap, remaining, txs, eventId, onSave }: Props) {
  const [itemId, setItemId] = useState(items[0]?.id ?? '')
  const [qty, setQty] = useState(1)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState<GiftReason>('交換')
  const [received, setReceived] = useState('')

  const left = Math.max(0, remaining.get(itemId) ?? 0)
  // 別の端末やタブで減ったときは、残りに合わせて表示する
  const shownQty = Math.max(1, Math.min(qty, left))
  const names = pastRecipients(txs)
  const cancelled = cancelledIds(txs)
  const recent = historyOf(txs, eventId)
    .filter((t) => t.kind === 'gift')
    .slice(0, 3)

  const save = () => {
    const ok = onSave({ itemId, qty: shownQty, to, reason, received })
    if (!ok) return
    setQty(1)
    setTo('')
    setReceived('')
  }

  return (
    <>
      <main className="body">
        <h2>譲渡の記録</h2>
        <p className="note lead">売上には入りません。在庫だけが減ります。</p>

        <label htmlFor="gitem">頒布物</label>
        <select
          id="gitem"
          value={itemId}
          onChange={(e) => {
            setItemId(e.target.value)
            setQty(1)
          }}
        >
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}（残り{Math.max(0, remaining.get(i.id) ?? 0)}）
            </option>
          ))}
        </select>

        <label id="gqty-label">数量</label>
        <div className="step" role="group" aria-labelledby="gqty-label">
          <button
            type="button"
            disabled={shownQty <= 1}
            onClick={() => setQty(shownQty - 1)}
            aria-label="1つ減らす"
          >
            −
          </button>
          <span aria-live="polite">{left === 0 ? 0 : shownQty}</span>
          <button
            type="button"
            disabled={shownQty >= left}
            onClick={() => setQty(shownQty + 1)}
            aria-label="1つ増やす"
          >
            +
          </button>
        </div>

        <label htmlFor="gto">譲り先</label>
        <input
          id="gto"
          list="gift-names"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="例：サークル△△の〇〇さん"
          autoComplete="off"
        />
        <datalist id="gift-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <label id="greason-label">理由</label>
        <div className="chips" role="group" aria-labelledby="greason-label">
          {GIFT_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === reason}
              onClick={() => setReason(r)}
            >
              {r}
            </button>
          ))}
        </div>

        {reason === '交換' && (
          <>
            <label htmlFor="ggot">交換で受け取った物（任意）</label>
            <input
              id="ggot"
              value={received}
              onChange={(e) => setReceived(e.target.value)}
              placeholder="例：相手サークルの新刊"
              autoComplete="off"
            />
          </>
        )}

        {recent.length > 0 && (
          <>
            <h2 className="section">最近の譲渡</h2>
            <ul className="log">
              {recent.map((tx) => (
                <HistoryRow
                  key={tx.id}
                  tx={tx}
                  itemMap={itemMap}
                  cancelled={cancelled.has(tx.id)}
                />
              ))}
            </ul>
          </>
        )}
      </main>

      <div className="bar one">
        <button type="button" className="primary" disabled={left === 0} onClick={save}>
          {left > 0 ? '記録する' : '在庫がありません'}
        </button>
      </div>
    </>
  )
}
