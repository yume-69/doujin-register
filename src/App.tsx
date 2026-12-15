// 入口：ログイン → サークルの用意（作成・招待から参加）→ イベント当日の画面

import { useState } from 'react'
import type { User } from 'firebase/auth'
import { EventDay } from './EventDay'
import { parseInvite, useCircleData, useMyCircles, type MyCircle } from './firebase/circles'
import { useAuthUser } from './firebase/session'
import {
  DissolvedScreen,
  JoinScreen,
  LoadingScreen,
  SetupScreen,
  SignInScreen,
} from './screens/StartScreens'

const CIRCLE_KEY = 'doujin-register:v1:circle'

function savedCircleId(): string | null {
  try {
    return localStorage.getItem(CIRCLE_KEY)
  } catch {
    return null
  }
}

export default function App() {
  const user = useAuthUser()
  if (user === undefined) return <LoadingScreen />
  if (!user) return <SignInScreen />
  return <SignedIn key={user.uid} user={user} />
}

function SignedIn({ user }: { user: User }) {
  const circles = useMyCircles(user.uid)
  const [invite, setInvite] = useState(() => parseInvite(window.location.search))
  const [selected, setSelected] = useState<string | null>(savedCircleId)
  // 「新しいサークルを作る」を押したとき
  const [creating, setCreating] = useState(false)
  const defaultName = user.displayName ?? ''

  const clearInvite = () => {
    setInvite(null)
    window.history.replaceState(null, '', window.location.pathname)
  }

  const select = (circleId: string) => {
    if (invite) clearInvite()
    setCreating(false)
    setSelected(circleId)
    try {
      localStorage.setItem(CIRCLE_KEY, circleId)
    } catch {
      // 保存できなくても、この画面を開いている間は選んだサークルのまま使える
    }
  }

  if (circles === undefined) {
    return <LoadingScreen text="サークルを読み込み中…（初めて使う端末では電波が必要です）" />
  }

  if (invite && !circles.some((c) => c.id === invite.circleId)) {
    return (
      <JoinScreen
        uid={user.uid}
        circleId={invite.circleId}
        code={invite.code}
        defaultName={defaultName}
        onJoined={select}
        onCancel={clearInvite}
      />
    )
  }

  // すでに入っているサークルの招待リンクを開いたときは、そのサークルを開く
  const target = invite?.circleId ?? selected
  const circle = circles.find((c) => c.id === target) ?? circles[0]

  if (!circle || creating) {
    return (
      <SetupScreen
        uid={user.uid}
        defaultName={defaultName}
        onCreated={select}
        onCancel={circle ? () => setCreating(false) : undefined}
      />
    )
  }

  return (
    <CircleGate
      key={circle.id}
      uid={user.uid}
      circle={circle}
      circles={circles}
      onSwitch={select}
      onCreateCircle={() => setCreating(true)}
    />
  )
}

function CircleGate({
  uid,
  circle,
  circles,
  onSwitch,
  onCreateCircle,
}: {
  uid: string
  circle: MyCircle
  circles: MyCircle[]
  onSwitch: (circleId: string) => void
  onCreateCircle: () => void
}) {
  const data = useCircleData(circle.id)
  if (!data) return <LoadingScreen text={`「${circle.name}」のデータを読み込み中…`} />
  if (data.denied && data.dissolved) {
    return (
      <DissolvedScreen
        uid={uid}
        circle={circle}
        others={circles.filter((c) => c.id !== circle.id)}
        onSwitch={onSwitch}
        onCreateCircle={onCreateCircle}
      />
    )
  }
  if (data.denied) {
    return <LoadingScreen text={`「${circle.name}」のデータを読めません。サークルから外された可能性があります。`} />
  }
  return (
    <EventDay
      uid={uid}
      circle={circle}
      circles={circles}
      data={data}
      onSwitchCircle={onSwitch}
      onCreateCircle={onCreateCircle}
    />
  )
}
