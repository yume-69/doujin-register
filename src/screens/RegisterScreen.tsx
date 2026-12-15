// レジ画面：頒布物のボタンを押して数量を選び、お会計へ進む

import { canAddOne, cartCount, cartLines, type Cart } from '../domain/cart'
import { linesTotal } from '../domain/ledger'
import { formatYen } from '../domain/money'
import type { Item, ItemType } from '../domain/types'

export type Category = 'すべて' | Exclude<ItemType, '無料配布'>

export const CATEGORIES: Category[] = ['すべて', '新刊', '既刊', 'グッズ', 'セット']

/** 残りがこの数以下になったら目立たせる */
const LOW = 3

interface Props {
  items: readonly Item[]
  itemMap: ReadonlyMap<string, Item>
  remaining: ReadonlyMap<string, number>
  cart: Cart
  category: Category
  onCategory: (c: Category) => void
  onChangeQty: (itemId: string, delta: number) => void
  onCheckout: () => void
}

export function RegisterScreen({
  items,
  itemMap,
  remaining,
  cart,
  category,
  onCategory,
  onChangeQty,
  onCheckout,
}: Props) {
  const shown = items.filter(
    (i) => i.type !== '無料配布' && (category === 'すべて' || i.type === category),
  )
  const lines = cartLines(cart, itemMap)
  const count = cartCount(cart)
  const summary = lines
    .map((l) => `${itemMap.get(l.itemId)?.name} ×${l.qty}`)
    .join('、')

  return (
    <>
      <main className="body">
        <div className="cats" role="group" aria-label="種別">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === category}
              onClick={() => onCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="empty">この種別の頒布物はありません</p>
        ) : (
          <div className="grid">
            {shown.map((item) => {
              const left = Math.max(0, remaining.get(item.id) ?? 0)
              const qty = cart[item.id] ?? 0
              const canAdd = canAddOne(cart, item.id, remaining, itemMap)
              const state =
                left === 0 ? 'out' : qty > 0 ? 'in' : left <= LOW ? 'low' : ''
              return (
                <div key={item.id} className={`tile ${state}`}>
                  <button
                    type="button"
                    className="hit"
                    disabled={left === 0 || !canAdd}
                    onClick={() => onChangeQty(item.id, 1)}
                    aria-label={`${item.name} ${formatYen(item.price)} 残り${left}`}
                  >
                    <b>{item.name}</b>
                    <span className="p">{formatYen(item.price)}</span>
                    <span className="r">
                      {left === 0
                        ? '完売'
                        : `残り${left}${qty > 0 && !canAdd ? '・全部選択中' : ''}`}
                    </span>
                  </button>
                  {qty > 0 && (
                    <Stepper
                      name={item.name}
                      qty={qty}
                      canAdd={canAdd}
                      onChange={(d) => onChangeQty(item.id, d)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </main>

      <div className="bar">
        <span className="c">{count > 0 ? summary : 'タップして追加'}</span>
        <span className="t">{formatYen(linesTotal(lines))}</span>
        <button
          type="button"
          className="primary"
          disabled={count === 0}
          onClick={onCheckout}
        >
          お会計へ
        </button>
      </div>
    </>
  )
}

/** −・数量・＋ の並び（レジ画面とお会計画面で共通） */
export function Stepper({
  name,
  qty,
  canAdd,
  onChange,
}: {
  name: string
  qty: number
  canAdd: boolean
  onChange: (delta: number) => void
}) {
  return (
    <div className="tstep">
      <button type="button" onClick={() => onChange(-1)} aria-label={`${name}を1つ減らす`}>
        −
      </button>
      <span aria-live="polite">{qty}</span>
      <button
        type="button"
        disabled={!canAdd}
        onClick={() => onChange(1)}
        aria-label={`${name}を1つ増やす`}
      >
        +
      </button>
    </div>
  )
}
