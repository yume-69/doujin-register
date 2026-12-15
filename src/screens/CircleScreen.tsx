// サークル画面：イベントの切り替え、メンバー、招待リンク、サークルの切り替え、ログアウト

import { useState } from 'react'
import { createInvite, INVITE_DAYS, type MyCircle } from '../firebase/circles'
import { signOut } from '../firebase/session'
import type { CircleEvent, Member } from '../domain/types'

interface Props {
  uid: string
  circle: MyCircle
  circles: MyCircle[]
  members: Member[]
  events: CircleEvent[]
  eventId: string | undefined
  isRep: boolean
  pending: number
  onSelectEvent: (id: string) => void
  onSwitchCircle: (id: string) => void
  onOpenItems: () => void
  onOpenEvents: () => void
  onToast: (text: string) => void
}

export function CircleScreen({
  uid,
  circle,
  circles,
  members,
  events,
  eventId,
  isRep,
  pending,
  onSelectEvent,
  onSwitchCircle,
  onOpenItems,
  onOpenEvents,
  onToast,
}: Props) {
  const [invite, setInvite] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sortedEvents = [...events].sort((a, b) => b.date.localeCompare(a.date))

  const makeInvite = async () => {
    setBusy(true)
    try {
      setInvite(await createInvite(circle.id, uid))
    } catch {
      onToast('招待リンクを作れませんでした。電波のある場所でもう一度お試しください')
    } finally {
      setBusy(false)
    }
  }

  const shareInvite = async () => {
    if (!invite) return
    const text = `「${circle.name}」の即売会レジに参加してください`
    try {
      if (navigator.share) {
        await navigator.share({ title: '即売会レジへの招待', text, url: invite })
      } else {
        await navigator.clipboard.writeText(invite)
        onToast('招待リンクをコピーしました')
      }
    } catch {
      // 共有をやめたときは何もしない
    }
  }

  return (
    <main className="body">
      <h2>{circle.name}</h2>

      <label htmlFor="event">使うイベント</label>
      {sortedEvents.length > 0 ? (
        <select id="event" value={eventId ?? ''} onChange={(e) => onSelectEvent(e.target.value)}>
          {sortedEvents.map((e) => (
            <option key={e.id} value={e.id}>
              {e.date} {e.name}
              {e.space ? ` ${e.space}` : ''}
            </option>
          ))}
        </select>
      ) : (
        <p className="note">イベントがまだありません。</p>
      )}

      <h2 className="section">頒布物とイベント</h2>
      {isRep ? (
        <p className="note lead">登録と変更は、画面下の「登録」タブから行います。</p>
      ) : (
        <div className="quick">
          <button type="button" onClick={onOpenItems}>
            頒布物を見る
          </button>
          <button type="button" onClick={onOpenEvents}>
            イベントを見る
          </button>
        </div>
      )}

      <h2 className="section">メンバー</h2>
      <ul className="log">
        {members.map((m) => (
          <li key={m.id}>
            <span>
              {m.displayName}
              {m.id === uid && '（自分）'}
            </span>
            <span className="k">{m.role}</span>
          </li>
        ))}
      </ul>

      {isRep && (
        <>
          <h2 className="section">メンバーを招待する</h2>
          <p className="note lead">
            リンクを受け取った人は、Google でログインするとこのサークルに入れます。リンクは
            {INVITE_DAYS}日間使えます。
          </p>
          {invite ? (
            <>
              <input readOnly value={invite} aria-label="招待リンク" onFocus={(e) => e.target.select()} />
              <div className="quick">
                <button type="button" onClick={shareInvite}>
                  送る・コピー
                </button>
                <button type="button" onClick={makeInvite} disabled={busy}>
                  作り直す
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="wide gap" onClick={makeInvite} disabled={busy}>
              {busy ? '作成中…' : '招待リンクを作る'}
            </button>
          )}
        </>
      )}

      {circles.length > 1 && (
        <>
          <label htmlFor="circle">サークルを切り替える</label>
          <select id="circle" value={circle.id} onChange={(e) => onSwitchCircle(e.target.value)}>
            {circles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}

      <h2 className="section">ログイン</h2>
      {pending > 0 && (
        <p className="short">
          まだサーバーに送っていない記録が{pending}件あります。電波のある場所で送り終えてからログアウトしてください。
        </p>
      )}
      <button
        type="button"
        className="wide gap"
        disabled={pending > 0}
        onClick={() => void signOut()}
      >
        ログアウト
      </button>
    </main>
  )
}
