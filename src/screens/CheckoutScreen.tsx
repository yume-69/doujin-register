// お会計画面：数量の見直し、お預かりの入力、おつりの表示、確定

import { useState, type ReactNode } from 'react'
import { canAddOne, cartLines, checkoutProblem, type Cart } from '../domain/cart'
import { linesTotal } from '../domain/ledger'
import { formatYen, quickPaidAmounts } from '../domain/money'
import type { Item } from '../domain/types'
import { Stepper } from './RegisterScreen'

interface Props {
  itemMap: ReadonlyMap<string, Item>
  remaining: ReadonlyMap<string, number>
  cart: Cart
  onChangeQty: (itemId: string, delta: number) => void
  onBack: () => void
  onConfirm: (paid: number) => void
}

export function CheckoutScreen({
  itemMap,
  remaining,
  cart,
  onChangeQty,
  onBack,
  onConfirm,
}: Props) {
  const [paidText, setPaidText] = useState('')
  const lines = cartLines(cart, itemMap)
  const total = linesTotal(lines)
  const paid = Number(paidText) || 0
  const problem = checkoutProblem(lines, paid, remaining, itemMap)

  let change: ReactNode = '—'
  if (paidText !== '') {
    change =
      paid >= total ? (
        formatYen(paid - total)
      ) : (
        <span className="short">{formatYen(total - paid)} 不足</span>
      )
  }

  return (
    <>
      <main className="body">
        <h2>お会計</h2>
        <ul className="lines">
          {lines.map((line) => {
            const item = itemMap.get(line.itemId)!
            return (
              <li key={line.itemId} className="tile in">
                <div className="pl">
                  <span>
                    <b>{item.name}</b>
                    <br />
                    <small className="note">
                      {formatYen(line.price)} × {line.qty}
                    </small>
                  </span>
                  <b className="big">{formatYen(line.price * line.qty)}</b>
                </div>
                <Stepper
                  name={item.name}
                  qty={line.qty}
                  canAdd={canAddOne(cart, line.itemId, remaining, itemMap)}
                  onChange={(d) => onChangeQty(line.itemId, d)}
                />
              </li>
            )
          })}
        </ul>

        <div className="row">
          <span>合計</span>
          <span className="big">{formatYen(total)}</span>
        </div>

        <label htmlFor="paid">お預かり</label>
        <input
          id="paid"
          className="paid"
          inputMode="numeric"
          placeholder="金額を入力"
          autoComplete="off"
          value={paidText}
          onChange={(e) => setPaidText(e.target.value.replace(/[^0-9]/g, ''))}
        />
        <div className="quick">
          {quickPaidAmounts(total).map((v) => (
            <button key={v} type="button" onClick={() => setPaidText(String(v))}>
              {v === total ? 'ちょうど' : formatYen(v)}
            </button>
          ))}
        </div>

        <div className="row change">
          <span>おつり</span>
          <span className="huge" aria-live="polite">
            {change}
          </span>
        </div>

        {problem === '在庫不足' && (
          <p className="short" role="alert">
            在庫が足りない頒布物があります。数量を減らしてください。
          </p>
        )}
      </main>

      <div className="bar two">
        <button type="button" onClick={onBack}>
          戻る
        </button>
        <button
          type="button"
          className="primary"
          disabled={problem !== null}
          onClick={() => onConfirm(paid)}
        >
          確定してレジに戻る
        </button>
      </div>
    </>
  )
}
