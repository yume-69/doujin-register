import { useEffect, useMemo, useState } from 'react'
import { buildSale, cartCount, cartLines, changeQty, type Cart } from './domain/cart'
import { remainingStock, toItemMap } from './domain/ledger'
import { formatYen } from './domain/money'
import { sampleCircle, sampleEvent, sampleItems, sampleMemberId } from './data/sample'
import { appendTx, getDeviceId, newId, useTxs } from './data/useLedger'
import { CheckoutScreen } from './screens/CheckoutScreen'
import { RegisterScreen, type Category } from './screens/RegisterScreen'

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

  const onConfirm = (paid: number) => {
    const sale = buildSale(
      {
        id: newId(),
        circleId: sampleCircle.id,
        eventId: event.id,
        at: Date.now(),
        memberId: sampleMemberId,
        deviceId: getDeviceId(),
      },
      cartLines(cart, itemMap),
      paid,
    )
    if (!appendTx(sale)) {
      show('端末に保存できませんでした。もう一度お試しください')
      return
    }
    setCart({})
    setView('reg')
    show(`記録しました。おつり ${formatYen(sale.paid - sale.total)}`)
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
  } else {
    screen = (
      <main className="body">
        {/* 譲渡・履歴・在庫は次の段階で試作品から移す */}
        <p className="empty">{TABS.find((t) => t.id === view)?.label}画面（準備中）</p>
      </main>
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
