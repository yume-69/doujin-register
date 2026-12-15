// イベントの一覧・登録・編集（代表者だけが変更できる）

import { useState, type ReactNode } from 'react'
import { newId } from '../data/device'
import { formatYen } from '../domain/money'
import {
  canDeleteEvent,
  carryOver,
  eventFromDraft,
  eventProblems,
  previousEvent,
  sortItems,
  type EventDraft,
} from '../domain/prep'
import type { CircleEvent, Item, Transaction } from '../domain/types'
import { deleteEvent, saveEvent } from '../firebase/circles'

/** 項目の区切り（全角の空白） */
const SP = '　'

interface Props {
  circleId: string
  events: readonly CircleEvent[]
  items: readonly Item[]
  txs: readonly Transaction[]
  isRep: boolean
  /** 一覧の上に出すもの（登録タブの切り替えなど） */
  header?: ReactNode
  /** なければ「戻る」を出さない */
  onBack?: () => void
  onSaved: (eventId: string) => void
  onToast: (text: string) => void
}

const today = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const draftOf = (e: CircleEvent): EventDraft => ({
  name: e.name,
  date: e.date,
  space: e.space ?? '',
  changeFund: String(e.changeFund),
  brought: Object.fromEntries(Object.entries(e.brought).map(([id, n]) => [id, String(n)])),
})

export function EventsScreen({ circleId, events, items, txs, isRep, header, onBack, onSaved, onToast }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const onRejected = () => onToast('保存できませんでした。代表者だけが変更できます')

  if (editing !== null) {
    const event = events.find((e) => e.id === editing)
    return (
      <EventEditor
        key={editing}
        circleId={circleId}
        event={event}
        events={events}
        items={items}
        txs={txs}
        onSave={(saved) => {
          saveEvent(saved, onRejected)
          onToast(event ? 'イベントを更新しました' : 'イベントを登録しました')
          onSaved(saved.id)
          setEditing(null)
        }}
        onDelete={(id) => {
          deleteEvent(circleId, id, onRejected)
          onToast('イベントを削除しました')
          setEditing(null)
        }}
        onBack={() => setEditing(null)}
      />
    )
  }

  const sorted = [...events].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <>
      <main className="body">
        {header}
        <h2>イベント</h2>
        {!isRep && <p className="note lead">イベントの登録と変更は代表者だけができます。</p>}
        {sorted.length === 0 ? (
          <p className="empty">まだイベントがありません</p>
        ) : (
          <ul className="log">
            {sorted.map((e) => (
              <li key={e.id}>
                <span>
                  {e.name}
                  {e.space ? ` ${e.space}` : ''}
                </span>
                <span className="k">
                  {e.date}
                  {SP}おつり {formatYen(e.changeFund)}
                  {SP}搬入 {Object.values(e.brought).reduce((a, b) => a + b, 0)}点
                </span>
                {isRep && (
                  <button type="button" className="x" onClick={() => setEditing(e.id)}>
                    編集
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
      <div className={isRep && onBack ? 'bar two' : 'bar one'}>
        {onBack && (
          <button type="button" onClick={onBack}>
            戻る
          </button>
        )}
        {isRep && (
          <button type="button" className="primary" onClick={() => setEditing('new')}>
            ＋ イベントを追加
          </button>
        )}
      </div>
    </>
  )
}

function EventEditor({
  circleId,
  event,
  events,
  items,
  txs,
  onSave,
  onDelete,
  onBack,
}: {
  circleId: string
  event: CircleEvent | undefined
  events: readonly CircleEvent[]
  items: readonly Item[]
  txs: readonly Transaction[]
  onSave: (event: CircleEvent) => void
  onDelete: (id: string) => void
  onBack: () => void
}) {
  const [draft, setDraft] = useState<EventDraft>(() =>
    event
      ? draftOf(event)
      : { name: '', date: today(), space: '', changeFund: '', brought: {} },
  )
  const [tried, setTried] = useState(false)
  const [armDelete, setArmDelete] = useState(false)
  const problems = eventProblems(draft)
  const set = (patch: Partial<EventDraft>) => setDraft((d) => ({ ...d, ...patch }))

  // 搬入数を入れるのは単品だけ（セットは中身から計算する）
  const singles = sortItems(items).filter(
    (i) => i.type !== 'セット' && (!i.archived || (event?.brought[i.id] ?? 0) > 0),
  )
  const previous = previousEvent(events, draft.date, event?.id)

  const fillFromPrevious = () => {
    if (!previous) return
    const left = carryOver(previous, items, txs)
    set({
      brought: Object.fromEntries(singles.map((i) => [i.id, left[i.id] ? String(left[i.id]) : ''])),
    })
  }

  const save = () => {
    setTried(true)
    if (problems.length > 0) return
    onSave(eventFromDraft(draft, { id: event?.id ?? newId(), circleId }))
  }

  return (
    <>
      <main className="body">
        <h2>{event ? 'イベントを編集' : 'イベントを追加'}</h2>

        <label htmlFor="ename">イベント名</label>
        <input
          id="ename"
          value={draft.name}
          maxLength={60}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="例：冬の即売会"
          autoComplete="off"
        />

        <label htmlFor="edate">日付</label>
        <input id="edate" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />

        <label htmlFor="espace">スペース番号（任意）</label>
        <input
          id="espace"
          value={draft.space}
          maxLength={20}
          onChange={(e) => set({ space: e.target.value })}
          placeholder="例：A-12"
          autoComplete="off"
        />

        <label htmlFor="efund">準備したおつり（円）</label>
        <input
          id="efund"
          className="paid"
          inputMode="numeric"
          value={draft.changeFund}
          onChange={(e) => set({ changeFund: e.target.value })}
          autoComplete="off"
        />

        <h2 className="section">搬入数</h2>
        <p className="note lead">セットの数は、中身の単品の搬入数から計算します。空欄は0として扱います。</p>
        {previous && (
          <button type="button" className="wide gap" onClick={fillFromPrevious}>
            前回（{previous.name}）の残り数を入れる
          </button>
        )}
        {singles.length === 0 ? (
          <p className="empty">先に頒布物を登録してください</p>
        ) : (
          <table className="counts">
            <tbody>
              {singles.map((i) => (
                <tr key={i.id}>
                  <th scope="row">
                    <label htmlFor={`b-${i.id}`}>{i.name}</label>
                  </th>
                  <td>
                    <input
                      id={`b-${i.id}`}
                      inputMode="numeric"
                      value={draft.brought[i.id] ?? ''}
                      onChange={(e) => set({ brought: { ...draft.brought, [i.id]: e.target.value } })}
                      autoComplete="off"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tried && problems.length > 0 && (
          <ul className="short problems" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        {event && (
          <>
            <h2 className="section">削除する</h2>
            {canDeleteEvent(event.id, txs) ? (
              <button
                type="button"
                className={armDelete ? 'wide danger' : 'wide'}
                onClick={() => (armDelete ? onDelete(event.id) : setArmDelete(true))}
              >
                {armDelete ? 'もう一度押すと削除します' : 'このイベントを削除する'}
              </button>
            ) : (
              <p className="note">記録があるイベントは削除できません。</p>
            )}
          </>
        )}
      </main>
      <div className="bar two">
        <button type="button" onClick={onBack}>
          戻る
        </button>
        <button type="button" className="primary" onClick={save}>
          保存する
        </button>
      </div>
    </>
  )
}
