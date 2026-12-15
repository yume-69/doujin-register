// 使い始めの画面：読み込み中・ログイン・サークル作成・招待からの参加

import { useEffect, useState, type ReactNode } from 'react'
import { sampleSeed } from '../data/sample'
import {
  CreateCircleError,
  createCircle,
  getCircleName,
  joinCircle,
  removeFromMyCircles,
  type MyCircle,
} from '../firebase/circles'
import { signInErrorMessage, signInWithGoogle, signOut } from '../firebase/session'

function Shell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="app">
      <header className="top">
        <h1>即売会レジ</h1>
      </header>
      <main className="body">{children}</main>
      {footer}
    </div>
  )
}

export function LoadingScreen({ text = '読み込み中…' }: { text?: string }) {
  return (
    <Shell>
      <p className="empty" role="status">
        {text}
      </p>
    </Shell>
  )
}

export function SignInScreen() {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      await signInWithGoogle()
    } catch (e) {
      setError(signInErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell
      footer={
        <div className="bar one">
          <button type="button" className="primary" onClick={signIn} disabled={busy}>
            {busy ? 'ログイン中…' : 'Google でログイン'}
          </button>
        </div>
      }
    >
      <h2>ようこそ</h2>
      <p>同人即売会のブースで使うレジです。サークルのメンバーが、それぞれのスマホで同時に会計できます。</p>
      <p className="note">
        はじめに Google アカウントでログインしてください。一度ログインすれば、会場で電波がなくても使えます。
      </p>
      {error && (
        <p className="short" role="alert">
          {error}
        </p>
      )}
    </Shell>
  )
}

export function SetupScreen({
  uid,
  defaultName,
  onCreated,
  onCancel,
}: {
  uid: string
  defaultName: string
  onCreated: (circleId: string) => void
  /** あれば「やめる」を出す（ほかのサークルに入っているとき） */
  onCancel?: () => void
}) {
  const [circleName, setCircleName] = useState('')
  const [displayName, setDisplayName] = useState(defaultName)
  const [withSample, setWithSample] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = circleName.trim() !== '' && displayName.trim() !== ''

  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const id = await createCircle(uid, circleName, displayName, withSample ? sampleSeed : undefined)
      onCreated(id)
    } catch (e) {
      if (e instanceof CreateCircleError && e.step === 'sample' && e.circleId) {
        // サークルはできているので、そのまま開く（サンプルは入っていない）
        window.alert(`サークルは作れましたが、サンプルの頒布物を入れられませんでした（${e.code}）`)
        onCreated(e.circleId)
        return
      }
      const code = e instanceof CreateCircleError ? e.code : String(e)
      setError(
        code === 'permission-denied'
          ? 'サーバーに断られました。Firestore の「ルール」が公開されているか確認してください（permission-denied）'
          : `サークルを作れませんでした。電波のある場所でもう一度お試しください（${code}）`,
      )
      setBusy(false)
    }
  }

  return (
    <Shell
      footer={
        <div className={onCancel ? 'bar two' : 'bar one'}>
          {onCancel && (
            <button type="button" onClick={onCancel}>
              やめる
            </button>
          )}
          <button type="button" className="primary" onClick={create} disabled={!ready || busy}>
            {busy ? '作成中…' : 'サークルを作る'}
          </button>
        </div>
      }
    >
      <h2>サークルを作る</h2>
      <p className="note lead">
        作った人が代表者になります。メンバーは、あとで招待リンクから参加できます。
        ほかの人のサークルに入るときは、代表者から届いた招待リンクを開いてください。
      </p>

      <label htmlFor="cname">サークル名</label>
      <input
        id="cname"
        value={circleName}
        maxLength={50}
        onChange={(e) => setCircleName(e.target.value)}
        autoComplete="off"
      />

      <label htmlFor="dname">あなたの表示名（メンバーに見える名前）</label>
      <input
        id="dname"
        value={displayName}
        maxLength={30}
        onChange={(e) => setDisplayName(e.target.value)}
        autoComplete="nickname"
      />

      <p className="toggle gap">
        <input
          type="checkbox"
          id="sample"
          checked={withSample}
          onChange={(e) => setWithSample(e.target.checked)}
        />
        <label htmlFor="sample">お試し用のサンプルの頒布物とイベントを入れる</label>
      </p>
      <p className="note">頒布物とイベントの登録画面ができるまでは、サンプルで動きを確かめられます。</p>

      {error && (
        <p className="short" role="alert">
          {error}
        </p>
      )}

      <button type="button" className="wide gap" onClick={() => void signOut()}>
        別のアカウントでログインし直す
      </button>
    </Shell>
  )
}

export function JoinScreen({
  uid,
  circleId,
  code,
  defaultName,
  onJoined,
  onCancel,
}: {
  uid: string
  circleId: string
  code: string
  defaultName: string
  onJoined: (circleId: string) => void
  onCancel: () => void
}) {
  const [circleName, setCircleName] = useState<string | null | undefined>(undefined)
  const [displayName, setDisplayName] = useState(defaultName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getCircleName(circleId).then(
      (name) => alive && setCircleName(name),
      () => alive && setCircleName(null),
    )
    return () => {
      alive = false
    }
  }, [circleId])

  const join = async () => {
    if (!circleName) return
    setBusy(true)
    setError(null)
    try {
      await joinCircle(uid, circleId, code, circleName, displayName)
      onJoined(circleId)
    } catch {
      setError('参加できませんでした。招待リンクの期限が切れているか、電波がない可能性があります')
      setBusy(false)
    }
  }

  if (circleName === undefined) return <LoadingScreen text="招待を確認しています…" />

  return (
    <Shell
      footer={
        <div className="bar two">
          <button type="button" onClick={onCancel}>
            やめる
          </button>
          <button
            type="button"
            className="primary"
            onClick={join}
            disabled={!circleName || displayName.trim() === '' || busy}
          >
            {busy ? '参加中…' : '参加する'}
          </button>
        </div>
      }
    >
      <h2>サークルへの招待</h2>
      {circleName ? (
        <>
          <p>
            「<b>{circleName}</b>」にメンバーとして参加します。
          </p>
          <label htmlFor="jname">あなたの表示名（メンバーに見える名前）</label>
          <input
            id="jname"
            value={displayName}
            maxLength={30}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="nickname"
          />
        </>
      ) : (
        <p className="short">招待されたサークルが見つかりません。リンクが正しいか、代表者に確認してください。</p>
      )}
      {error && (
        <p className="short" role="alert">
          {error}
        </p>
      )}
    </Shell>
  )
}

/** メンバーから見た、解散したサークル */
export function DissolvedScreen({
  uid,
  circle,
  others,
  onSwitch,
  onCreateCircle,
}: {
  uid: string
  circle: MyCircle
  others: MyCircle[]
  onSwitch: (circleId: string) => void
  onCreateCircle: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      await removeFromMyCircles(uid, circle.id)
    } catch {
      setError('一覧から外せませんでした。電波のある場所でもう一度お試しください')
      setBusy(false)
    }
  }

  return (
    <Shell
      footer={
        <div className="bar one">
          <button type="button" className="primary" onClick={remove} disabled={busy}>
            {busy ? '外しています…' : 'このサークルを一覧から外す'}
          </button>
        </div>
      }
    >
      <h2>サークルは解散しました</h2>
      <p>
        「<b>{circle.name}</b>」は代表者が解散しました。過去の記録は代表者が持っています。
      </p>
      {error && (
        <p className="short" role="alert">
          {error}
        </p>
      )}
      {others.length > 0 && (
        <>
          <label htmlFor="other-circle">ほかのサークルを開く</label>
          <select id="other-circle" value="" onChange={(e) => e.target.value && onSwitch(e.target.value)}>
            <option value="">選んでください</option>
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}
      <button type="button" className="wide gap" onClick={onCreateCircle}>
        新しいサークルを作る
      </button>
    </Shell>
  )
}
