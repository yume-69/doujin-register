// データモデル（要件定義書「データモデル案」に対応）
// 取引は追記のみで、書き換えない。在庫と売上は取引から計算する。

export type ItemType = '新刊' | '既刊' | 'グッズ' | '無料配布' | 'セット'

export type Role = '代表者' | 'メンバー'

export interface Circle {
  id: string
  name: string
}

export interface Member {
  id: string
  circleId: string
  displayName: string
  role: Role
}

/** セットの中身。セットを1つ頒布すると、各単品が qty ずつ減る */
export interface SetPart {
  itemId: string
  qty: number
}

export interface Item {
  id: string
  circleId: string
  name: string
  type: ItemType
  /** 円 */
  price: number
  /** 売上が入るメンバー（合同誌は代表者） */
  authorId: string
  /** セットのときだけ持つ */
  parts?: SetPart[]
  /** 並び順（登録した時刻）。同じ種別の中で小さい順に並べる */
  sort?: number
  /** 頒布をやめた（レジに出さない）。記録に使われた頒布物は消さずにこうする */
  archived?: boolean
}

export interface CircleEvent {
  id: string
  circleId: string
  name: string
  /** YYYY-MM-DD */
  date: string
  space?: string
  /** 準備したおつり（円） */
  changeFund: number
  /** 頒布物ごとの搬入数（セットは持たない） */
  brought: Record<string, number>
}

export type GiftReason = '知人・関係者' | '交換' | '見本誌の提出' | 'その他'

export interface TxLine {
  itemId: string
  qty: number
  /** 記録した時点の単価（譲渡は0） */
  price: number
}

export interface TxBase {
  id: string
  circleId: string
  eventId: string
  /** 記録した時刻（ミリ秒） */
  at: number
  memberId: string
  deviceId: string
}

export interface SaleTx extends TxBase {
  kind: 'sale'
  lines: TxLine[]
  total: number
  paid: number
}

export interface GiftTx extends TxBase {
  kind: 'gift'
  lines: TxLine[]
  to: string
  reason: GiftReason
  /** 交換で受け取った物（任意） */
  received?: string
}

export interface CancelTx extends TxBase {
  kind: 'cancel'
  /** 取り消す取引の id */
  targetId: string
}

export type Transaction = SaleTx | GiftTx | CancelTx
