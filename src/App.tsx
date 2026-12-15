import { useEffect, useMemo, useState } from 'react'
import { buildSale, cartCount, cartLines, changeQty, type Cart } from './domain/cart'
import { remainingStock, toItemMap } from './domain/ledger'
import { formatYen } from './domain/money'
import { buildCancel, buildGift, cancelProblem } from './domain/records'
import type { Member, TxBase } from './domain/types'
import {
  sampleCircle,
  sampleEvent,
  sampleItems,
  sampleMemberId,
  sampleMembers,
} from './data/sample'
import { appendTx, getDeviceId, newId, useTxs } from './data/useLedger'
import { CheckoutScreen } from './screens/CheckoutScreen'
import { GiftScreen, type GiftInput } from './screens/GiftScreen'
import { LogScreen } from './screens/LogScreen'
import { RegisterScreen, type Category } from './screens/RegisterScreen'
import { StockScreen } from './screens/StockScreen'

type View = 'reg' | 'pay' | 'gift' | 'log' | 'stock'
type Tab = Exclude<View, 'pay'>

const TABS: { id: Tab; label: string }[] = [
  { id: 'reg', label: 'レジ' },
  { id: 'gift', label: '譲渡' },
  { id: 'log', label: '履歴' },
  { id: 'stock', label: '在庫' },
]

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

/** 画面下に少しの間だけ出るお知らせ */
function useToast() {
  const [toast, setToast] = useState<{ text: string; at: number } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(timer)
  }, [toast])
  const show = (text: string) => setToast({ text, at: Date.now() })
  return { toast, show }
}

export default function App() {
  const [view, setView] = useState<View>('reg')
  const [cart, setCart] = useState<Cart>({})
  const [category, setCategory] = useState<Category>('すべて')
  // ログインを作るまでは、履歴画面の切り替えで代表者かどうかを決める
  const [isRep, setIsRep] = useState(true)
  const online = useOnline()
  const txs = useTxs()
  const { toast, show } = useToast()

  // サーバーとつなぐまではサンプルのイベントと頒布物で動かす
  const event = sampleEvent
  const items = sampleItems
  const itemMap = useMemo(() => toItemMap(items), [items])
  const remaining = useMemo(() => remainingStock(event, items, txs), [event, items, txs])

  const tab: Tab = view === 'pay' ? 'reg' : view

  const onChangeQty = (itemId: string, delta: number) => {
    const next = changeQty(cart, itemId, delta)
    setCart(next)
    // お会計画面で全部消したらレジに戻る
    if (view === 'pay' && cartCount(next) === 0) setView('reg')
  }

  const baseMember = sampleMembers.find((m) => m.id === sampleMemberId)
  const actingMember: Member | undefined = baseMember && {
    ...baseMember,
    role: isRep ? '代表者' : 'メンバー',
  }

  /** 新しい取引に共通する項目 */
  const txBase = (): TxBase => ({
    id: newId(),
    circleId: sampleCircle.id,
    eventId: event.id,
    at: Date.now(),
    memberId: sampleMemberId,
    deviceId: getDeviceId(),
  })

  const onConfirm = (paid: number) => {
    const sale = buildSale(txBase(), cartLines(cart, itemMap), paid)
    if (!appendTx(sale)) {
      show('端末に保存できませんでした。もう一度お試しください')
      return
    }
    setCart({})
    setView('reg')
    show(`記録しました。おつり ${formatYen(sale.paid - sale.total)}`)
  }

  const onGift = (input: GiftInput): boolean => {
    const gift = buildGift(
      txBase(),
      [{ itemId: input.itemId, qty: input.qty }],
      input.to,
      input.reason,
      input.received,
    )
    if (!appendTx(gift)) {
      show('端末に保存できませんでした。もう一度お試しください')
      return false
    }
    show(`${itemMap.get(input.itemId)?.name} ×${input.qty} を譲渡として記録しました`)
    return true
  }

  const onCancel = (targetId: string) => {
    const problem = cancelProblem(txs, targetId, actingMember)
    if (problem) {
      show(problem === '権限なし' ? '取り消しは代表者だけができます' : 'この取引は取り消せません')
      return
    }
    if (!appendTx(buildCancel(txBase(), targetId))) {
      show('端末に保存できませんでした。もう一度お試しください')
      return
    }
    show('取り消しを記録しました（元の記録は残ります）')
  }

  let screen
  if (view === 'reg') {
    screen = (
      <RegisterScreen
        items={items}
        itemMap={itemMap}
        remaining={remaining}
        cart={cart}
        category={category}
        onCategory={setCategory}
        onChangeQty={onChangeQty}
        onCheckout={() => setView('pay')}
      />
    )
  } else if (view === 'pay') {
    screen = (
      <CheckoutScreen
        itemMap={itemMap}
        remaining={remaining}
        cart={cart}
        onChangeQty={onChangeQty}
        onBack={() => setView('reg')}
        onConfirm={onConfirm}
      />
    )
  } else if (view === 'gift') {
    screen = (
      <GiftScreen
        items={items}
        itemMap={itemMap}
        remaining={remaining}
        txs={txs}
        eventId={event.id}
        onSave={onGift}
      />
    )
  } else if (view === 'log') {
    screen = (
      <LogScreen
        txs={txs}
        eventId={event.id}
        itemMap={itemMap}
        isRep={isRep}
        onToggleRep={setIsRep}
        onCancel={onCancel}
      />
    )
  } else {
    screen = (
      <StockScreen
        event={event}
        items={items}
        itemMap={itemMap}
        members={sampleMembers}
        remaining={remaining}
        txs={txs}
      />
    )
  }

  return (
    <div className="app">
      <header className="top">
        <h1>
          {event.name} {event.space}
          <small>サンプルデータ（この端末にだけ保存）</small>
        </h1>
        <span className="sync">
          <span className={online ? 'dot' : 'dot off'} />
          {online ? 'オンライン' : 'オフライン（端末に保存）'}
        </span>
      </header>

      {screen}

      <nav className="tabs" aria-label="画面の切り替え">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className={toast ? 'toast on' : 'toast'} role="status" aria-live="polite">
        {toast?.text}
      </div>
    </div>
  )
}
