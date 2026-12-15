// Firebase の初期化。
// 下の設定値はパスワードではなく、アプリに入れて公開される前提の値。
// データを守るのは firestore.rules（アクセスのルール）。

import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyD8NB6Zc9M7w45A0wvdCOXPHIglJsWk-aQ',
  authDomain: 'doujin-register.firebaseapp.com',
  projectId: 'doujin-register',
  storageBucket: 'doujin-register.firebasestorage.app',
  messagingSenderId: '607555834598',
  appId: '1:607555834598:web:2025bc3c64462f976a2127',
}

export const firebaseApp = initializeApp(firebaseConfig)

export const auth = getAuth(firebaseApp)

// 端末の中にデータを持つので、電波がなくても読み書きできる。
// 書いた記録は、つながったときに自動で送られる。
export const db = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  // 「受け取った物」など、空の項目を書かずに済ませる
  ignoreUndefinedProperties: true,
})
