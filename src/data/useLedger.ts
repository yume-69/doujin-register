// 取引の記録を端末の中（localStorage）に保存する。
// サーバーとの同期は後の段階で足す。それまでは、この端末だけで記録が完結する。

import { useSyncExternalStore } from 'react'
import type { Transaction } from '../domain/types'

const TXS_KEY = 'doujin-register:v1:txs'
const DEVICE_KEY = 'doujin-register:v1:device'

function loadTxs(): Transaction[] {
  try {
    const raw = localStorage.getItem(TXS_KEY)
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? (value as Transaction[]) : []
  } catch {
    return []
  }
}

let cache: Transaction[] = loadTxs()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // 同じ端末の別のタブで記録したときに取り込む
  const onStorage = (e: StorageEvent) => {
    if (e.key !== TXS_KEY) return
    cache = loadTxs()
    notify()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

const getSnapshot = () => cache

/**
 * 取引を1件追記する。書き換えや削除はしない。
 * 端末に保存できなかったときは記録せずに false を返す。
 */
export function appendTx(tx: Transaction): boolean {
  const next = [...cache, tx]
  try {
    localStorage.setItem(TXS_KEY, JSON.stringify(next))
  } catch {
    return false
  }
  cache = next
  notify()
  return true
}

export function newId(): string {
  return crypto.randomUUID()
}

/** 端末ごとに1つの id。どの端末で記録したかを残すために使う */
export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved) return saved
    const id = newId()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    return 'unknown-device'
  }
}

/** 記録されている取引すべて（記録した順） */
export function useTxs(): Transaction[] {
  return useSyncExternalStore(subscribe, getSnapshot)
}
