// サークル・メンバー・招待・頒布物・イベント・取引の読み書き（Firestore）
//
// circles/{circleId}            サークル名・作った人
//   members/{uid}               表示名・役割（代表者 / メンバー）
//   invites/{code}              招待（有効期限つき）
//   items/{itemId}              頒布物
//   events/{eventId}            イベント（搬入数・おつりの準備額）
//   txs/{txId}                  取引（追記のみ）
// users/{uid}                   自分が入っているサークルの一覧

import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './app'
import { newId } from '../data/device'
import type { CircleEvent, Item, Member, Role, Transaction } from '../domain/types'

/** 招待の有効期間（日） */
export const INVITE_DAYS = 7

export interface MyCircle {
  id: string
  name: string
}

const circleDoc = (c: string) => doc(db, 'circles', c)
const sub = (c: string, name: string) => collection(db, 'circles', c, name)

/** 自分が入っているサークル（入った順） */
export function useMyCircles(uid: string): MyCircle[] | undefined {
  const [state, setState] = useState<{ uid: string; circles: MyCircle[] }>()
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          // 初めての端末で電波がないときは、まだ分からないままにする
          if (!snap.exists() && snap.metadata.fromCache) return
          const map = (snap.data()?.circles ?? {}) as Record<string, { name: string; at?: number }>
          const circles = Object.entries(map)
            .sort(([, a], [, b]) => (a.at ?? 0) - (b.at ?? 0))
            .map(([id, v]) => ({ id, name: v.name }))
          setState({ uid, circles })
        },
        () => setState({ uid, circles: [] }),
      ),
    [uid],
  )
  return state?.uid === uid ? state.circles : undefined
}

export interface NewCircleSeed {
  items: Item[]
  event: CircleEvent
}

/** サークル作成でどこまで進んだか（失敗したときの表示用） */
export class CreateCircleError extends Error {
  readonly step: 'circle' | 'sample'
  readonly code: string
  readonly circleId?: string

  constructor(step: 'circle' | 'sample', code: string, circleId?: string) {
    super(`${step}: ${code}`)
    this.step = step
    this.code = code
    this.circleId = circleId
  }
}

const errorCode = (e: unknown) => String((e as { code?: string } | null)?.code ?? e)

/**
 * サークルを作り、自分を代表者にする。
 * seed があれば、続けて頒布物とイベントも入れる（準備画面ができるまでのお試し用）。
 * 頒布物は1件ずつ書く（まとめて書くと、ルールの確認回数の上限を超えるため）。
 */
export async function createCircle(
  uid: string,
  circleName: string,
  displayName: string,
  seed?: (circleId: string, repId: string) => NewCircleSeed,
): Promise<string> {
  const circleId = newId()
  const batch = writeBatch(db)
  batch.set(circleDoc(circleId), {
    name: circleName.trim(),
    createdBy: uid,
    createdAt: serverTimestamp(),
  })
  batch.set(doc(sub(circleId, 'members'), uid), {
    displayName: displayName.trim(),
    role: '代表者' satisfies Role,
    joinedAt: serverTimestamp(),
  })
  batch.set(
    doc(db, 'users', uid),
    { circles: { [circleId]: { name: circleName.trim(), at: Date.now() } } },
    { merge: true },
  )
  try {
    await batch.commit()
  } catch (e) {
    throw new CreateCircleError('circle', errorCode(e))
  }

  if (seed) {
    const { items, event } = seed(circleId, uid)
    try {
      await Promise.all([
        ...items.map((item) => setDoc(doc(sub(circleId, 'items'), item.id), item)),
        setDoc(doc(sub(circleId, 'events'), event.id), event),
      ])
    } catch (e) {
      throw new CreateCircleError('sample', errorCode(e), circleId)
    }
  }
  return circleId
}

/** 招待リンクを作る（代表者だけ） */
export async function createInvite(circleId: string, uid: string): Promise<string> {
  const code = newId().replaceAll('-', '')
  await setDoc(doc(sub(circleId, 'invites'), code), {
    createdBy: uid,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  })
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('join', `${circleId}.${code}`)
  return url.toString()
}

/** 招待リンクの「?join=サークルid.招待コード」を読み取る */
export function parseInvite(search: string): { circleId: string; code: string } | null {
  const value = new URLSearchParams(search).get('join')
  const m = value?.match(/^([\w-]+)\.(\w+)$/)
  return m ? { circleId: m[1], code: m[2] } : null
}

/** 招待されたサークルの名前（見つからなければ null） */
export async function getCircleName(circleId: string): Promise<string | null> {
  const snap = await getDoc(circleDoc(circleId))
  return snap.exists() ? String(snap.data().name) : null
}

/** 招待を使ってサークルに入る。招待が無効ならエラーになる */
export async function joinCircle(
  uid: string,
  circleId: string,
  code: string,
  circleName: string,
  displayName: string,
): Promise<void> {
  const batch = writeBatch(db)
  batch.set(doc(sub(circleId, 'members'), uid), {
    displayName: displayName.trim(),
    role: 'メンバー' satisfies Role,
    joinedAt: serverTimestamp(),
    inviteCode: code,
  })
  batch.set(
    doc(db, 'users', uid),
    { circles: { [circleId]: { name: circleName, at: Date.now() } } },
    { merge: true },
  )
  await batch.commit()
}

export interface CircleData {
  members: Member[]
  items: Item[]
  events: CircleEvent[]
  txs: Transaction[]
  /** まだサーバーに届いていない取引の数 */
  pending: number
  /** 読み込みに失敗した（メンバーでない、解散した、など） */
  denied: boolean
  /** 解散したサークル（代表者だけが過去の記録を見られる） */
  dissolved: boolean
}

/** サークルのデータをまとめて見張る。端末の中のデータがあれば、電波がなくてもすぐ出る */
export function useCircleData(circleId: string): CircleData | undefined {
  const [state, setState] = useState<{ circleId: string; data: Partial<CircleData> }>()

  useEffect(() => {
    let data: Partial<CircleData> = {}
    const put = (patch: Partial<CircleData>) => {
      data = { ...data, ...patch }
      setState({ circleId, data })
    }
    const fail = () => put({ denied: true })

    const unsubs = [
      onSnapshot(
        circleDoc(circleId),
        (snap) => put({ dissolved: snap.data({ serverTimestamps: 'estimate' })?.dissolvedAt != null }),
        () => put({ dissolved: false }),
      ),
      onSnapshot(
        sub(circleId, 'members'),
        (s) =>
          put({
            members: s.docs.map((d) => ({
              id: d.id,
              circleId,
              displayName: String(d.data().displayName ?? ''),
              role: d.data().role === '代表者' ? '代表者' : 'メンバー',
            })),
          }),
        fail,
      ),
      onSnapshot(sub(circleId, 'items'), (s) => put({ items: s.docs.map((d) => d.data() as Item) }), fail),
      onSnapshot(
        sub(circleId, 'events'),
        (s) => put({ events: s.docs.map((d) => d.data() as CircleEvent) }),
        fail,
      ),
      onSnapshot(
        query(sub(circleId, 'txs'), orderBy('at')),
        { includeMetadataChanges: true },
        (s) =>
          put({
            txs: s.docs.map((d) => d.data() as Transaction),
            pending: s.docs.filter((d) => d.metadata.hasPendingWrites).length,
          }),
        fail,
      ),
    ]
    return () => unsubs.forEach((u) => u())
  }, [circleId])

  if (state?.circleId !== circleId) return undefined
  const { members, items, events, txs, pending, denied, dissolved } = state.data
  if (denied) {
    if (dissolved === undefined) return undefined
    return { members: [], items: [], events: [], txs: [], pending: 0, denied: true, dissolved }
  }
  if (!members || !items || !events || !txs || dissolved === undefined) return undefined
  return { members, items, events, txs, pending: pending ?? 0, denied: false, dissolved }
}

/**
 * 取引を1件追記する。
 * 電波がなくても端末の中にすぐ記録され、画面にも反映される。サーバーへは、つながったときに送られる。
 * サーバーに断られたとき（権限がないなど）は onRejected が呼ばれる。
 */
export function appendTx(tx: Transaction, onRejected: (error: unknown) => void): void {
  setDoc(doc(sub(tx.circleId, 'txs'), tx.id), tx).catch(onRejected)
}

/** 頒布物を登録・更新する（代表者だけ）。電波がなくても端末にすぐ反映される */
export function saveItem(item: Item, onRejected: (error: unknown) => void): void {
  setDoc(doc(sub(item.circleId, 'items'), item.id), item).catch(onRejected)
}

export function deleteItem(circleId: string, itemId: string, onRejected: (error: unknown) => void): void {
  deleteDoc(doc(sub(circleId, 'items'), itemId)).catch(onRejected)
}

/** イベントを登録・更新する（代表者だけ） */
export function saveEvent(event: CircleEvent, onRejected: (error: unknown) => void): void {
  setDoc(doc(sub(event.circleId, 'events'), event.id), event).catch(onRejected)
}

export function deleteEvent(circleId: string, eventId: string, onRejected: (error: unknown) => void): void {
  deleteDoc(doc(sub(circleId, 'events'), eventId)).catch(onRejected)
}

/**
 * サークルを解散する（代表者だけ。取り消しはできない）。
 * データは消さず、代表者だけが過去の記録を見られるようにする。新しい記録はできなくなる。
 */
export async function dissolveCircle(circleId: string, uid: string): Promise<void> {
  await updateDoc(circleDoc(circleId), { dissolvedAt: serverTimestamp(), dissolvedBy: uid })
}

/** 自分のサークル一覧から外す（解散したサークルや、外されたサークル） */
export async function removeFromMyCircles(uid: string, circleId: string): Promise<void> {
  await setDoc(doc(db, 'users', uid), { circles: { [circleId]: deleteField() } }, { merge: true })
}
