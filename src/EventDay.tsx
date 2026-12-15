// イベント当日の画面（レジ・お会計・譲渡・履歴・在庫・サークル）

import { useMemo, useState } from 'react'
import { buildSale, cartCount, cartLines, changeQty, type Cart } from './domain/cart'
import { remainingStock, toItemMap } from './domain/ledger'
import { formatYen } from './domain/money'
import { sortItems } from './domain/prep'
import { buildCancel, buildGift, cancelProblem } from './domain/records'
import type { CircleEvent, TxBase } from './domain/types'
import { getDeviceId, newId } from './data/device'
import { appendTx, type CircleData, type MyCircle } from './firebase/circles'
import { CheckoutScreen } from './screens/CheckoutScreen'
import { CircleScreen } from './screens/CircleScreen'
import { EventsScreen } from './screens/EventsScreen'
import { GiftScreen, type GiftInput } from './screens/GiftScreen'
import { ItemsScreen } from './screens/ItemsScreen'
import { LogScreen } from './screens/LogScreen'
import { RegisterScreen, type Category } from './screens/RegisterScreen'
import { StockScreen } from './screens/StockScreen'
import { useOnline, useToast } from './ui/hooks'

type View = 'reg' | 'pay' | 'gift' | 'log' | 'stock' | 'circle' | 'items' | 'events'
type Tab = Exclude<View, 'pay' | 'circle' | 'items' | 'events'>

const TABS: { id: Tab; label: string }[] = [
  { id: 'reg', label: 'レジ' },
  { id: 'gift', label: '譲渡' },
  { id: 'log', label: '履歴' },
  { id: 'stock', label: '在庫' },
]

const eventKey = (circleId: string) => `doujin-register:v1:event:${circleId}`

/** 選んだイベント。選んでいなければ日付が一番新しいもの */
function pickEvent(events: CircleEvent[], selectedId: string | null): CircleEvent | undefined {
  return (
    events.find((e) => e.id === selectedId) ??
    [...events].sort((a, b) => b.date.localeCompare(a.date))[0]
  )
}

interface Props {
  uid: string
  circle: MyCircle
  circles: MyCircle[]
  data: CircleData
  onSwitchCircle: (circleId: string) => void
}

export function EventDay({ uid, circle, circles, data, onSwitchCircle }: Props) {
  const [view, setView] = useState<View>('reg')
  const [cart, setCart] = useState<Cart>({})
  const [category, setCategory] = useState<Category>('すべて')
  const [eventId, setEventId] = useState<string | null>(() =>
    localStorage.getItem(eventKey(circle.id)),
  )
  const online = useOnline()
  const { toast, show } = useToast()

  const { members, items, events, txs, pending } = data
  const me = members.find((m) => m.id === uid)
  const isRep = me?.role === '代表者'
  const event = pickEvent(events, eventId)
  const itemMap = useMemo(() => toItemMap(items), [items])
  // レジ・譲渡・在庫に出すのは、頒布をやめていないもの（並びは種別順・登録順）
  const activeItems = useMemo(() => sortItems(items.filter((i) => !i.archived)), [items])
  const remaining = useMemo(
    () => (event ? remainingStock(event, items, txs) : new Map<string, number>()),
    [event, items, txs],
  )

  const tab: Tab | null =
    view === 'pay' ? 'reg' : view === 'circle' || view === 'items' || view === 'events' ? null : view

  const selectEvent = (id: string) => {
    setEventId(id)
    setCart({})
    try {
      localStorage.setItem(eventKey(circle.id), id)
    } catch {
      // 保存できなくても、この画面を開いている間は選んだイベントのまま使える
    }
  }

  const onRejected = () =>
    show('サーバーに記録を受け付けてもらえませんでした。代表者に確認してください')

  const txBase = (ev: CircleEvent): TxBase => ({
    id: newId(),
    circleId: circle.id,
    eventId: ev.id,
    at: Date.now(),
    memberId: uid,
    deviceId: getDeviceId(),
  })

  const onChangeQty = (itemId: string, delta: number) => {
    const next = changeQty(cart, itemId, delta)
    setCart(next)
    // お会計画面で全部消したらレジに戻る
    if (view === 'pay' && cartCount(next) === 0) setView('reg')
  }

  const onConfirm = (paid: number) => {
    if (!event) return
    const sale = buildSale(txBase(event), cartLines(cart, itemMap), paid)
    appendTx(sale, onRejected)
    setCart({})
    setView('reg')
    show(`記録しました。おつり ${formatYen(sale.paid - sale.total)}`)
  }

  const onGift = (input: GiftInput): boolean => {
    if (!event) return false
    const gift = buildGift(
      txBase(event),
      [{ itemId: input.itemId, qty: input.qty }],
      input.to,
      input.reason,
      input.received,
    )
    appendTx(gift, onRejected)
    show(`${itemMap.get(input.itemId)?.name} ×${input.qty} を譲渡として記録しました`)
    return true
  }

  const onCancel = (targetId: string) => {
    if (!event) return
    const problem = cancelProblem(txs, targetId, me)
    if (problem) {
      show(problem === '権限なし' ? '取り消しは代表者だけができます' : 'この取引は取り消せません')
      return
    }
    appendTx(buildCancel(txBase(event), targetId), onRejected)
    show('取り消しを記録しました（元の記録は残ります）')
  }

  let screen
  if (view === 'circle') {
    screen = (
      <CircleScreen
        uid={uid}
        circle={circle}
        circles={circles}
        members={members}
        events={events}
        eventId={event?.id}
        isRep={isRep}
        pending={pending}
        onSelectEvent={selectEvent}
        onSwitchCircle={onSwitchCircle}
        onOpenItems={() => setView('items')}
        onOpenEvents={() => setView('events')}
        onToast={show}
      />
    )
  } else if (view === 'items') {
    screen = (
      <ItemsScreen
        circleId={circle.id}
        items={items}
        members={members}
        txs={txs}
        isRep={isRep}
        onBack={() => setView('circle')}
        onToast={show}
      />
    )
  } else if (view === 'events') {
    screen = (
      <EventsScreen
        circleId={circle.id}
        events={events}
        items={items}
        txs={txs}
        isRep={isRep}
        onBack={() => setView('circle')}
        onSaved={selectEvent}
        onToast={show}
      />
    )
  } else if (!event) {
    screen = (
      <main className="body">
        <p className="empty">
          イベントがまだありません。
          <br />
          {isRep
            ? '上のサークル名を押して、頒布物とイベントを登録してください。'
            : '代表者がイベントを登録するまでお待ちください。'}
        </p>
      </main>
    )
  } else if (view === 'reg') {
    screen = (
      <RegisterScreen
        items={activeItems}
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
        items={activeItems}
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
        onCancel={onCancel}
      />
    )
  } else {
    screen = (
      <StockScreen
        event={event}
        items={activeItems}
        itemMap={itemMap}
        members={members}
        remaining={remaining}
        txs={txs}
      />
    )
  }

  let syncText = online ? '同期済み' : 'オフライン'
  if (pending > 0) syncText = online ? `送信中 ${pending}件` : `未送信 ${pending}件`

  return (
    <div className="app">
      <header className="top">
        <button
          type="button"
          className="title"
          aria-current={view === 'circle' ? 'page' : undefined}
          onClick={() => setView(view === 'circle' ? 'reg' : 'circle')}
        >
          <h1>
            {event ? `${event.name}${event.space ? ` ${event.space}` : ''}` : circle.name}
            <small>
              {circle.name}・{me?.displayName ?? ''}（{me?.role ?? '確認中'}）▾
            </small>
          </h1>
        </button>
        <span className="sync" aria-live="polite">
          <span className={online && pending === 0 ? 'dot' : 'dot off'} />
          {syncText}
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
