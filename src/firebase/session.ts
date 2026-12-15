// ログイン（Google アカウント）

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth } from './app'

/** undefined は確認中。ログインの状態は端末に残るので、電波がなくても使える */
export function useAuthUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  return user
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, provider)
}

export function signOut(): Promise<void> {
  return fbSignOut(auth)
}

/** ログインの失敗を画面に出す文にする */
export function signInErrorMessage(error: unknown): string | null {
  const code = (error as { code?: string } | null)?.code ?? ''
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null
  }
  if (code === 'auth/popup-blocked') {
    return 'ログイン画面が開けませんでした。ブラウザのポップアップを許可してください'
  }
  if (code === 'auth/unauthorized-domain') {
    return `このアドレスからはログインできません。Firebase の「承認済みドメイン」に ${window.location.hostname} を追加してください`
  }
  if (code === 'auth/network-request-failed') {
    return '電波がないためログインできません。つながる場所でもう一度お試しください'
  }
  return `ログインできませんでした（${code || '原因不明'}）`
}
