// サンプルのサークル・頒布物・イベント（試作品と同じ内容）。
// サーバーとつなぐまでの間、画面を動かすために使う。

import type { Circle, CircleEvent, Item, Member } from '../domain/types'

export const sampleCircle: Circle = { id: 'c-sample', name: 'サンプルサークル' }

export const sampleMembers: Member[] = [
  { id: 'm-midori', circleId: 'c-sample', displayName: 'みどり', role: '代表者' },
  { id: 'm-sora', circleId: 'c-sample', displayName: 'そら', role: 'メンバー' },
  { id: 'm-yuki', circleId: 'c-sample', displayName: 'ゆき', role: 'メンバー' },
]

const item = (
  id: string,
  name: string,
  type: Item['type'],
  price: number,
  authorId: string,
  parts?: Item['parts'],
): Item => ({ id, circleId: 'c-sample', name, type, price, authorId, parts })

export const sampleItems: Item[] = [
  item('n1', '新刊A', '新刊', 1000, 'm-midori'),
  item('n2', '新刊B', '新刊', 800, 'm-sora'),
  // 合同誌の売上は代表者に入る
  item('n3', '新刊C（合同誌）', '新刊', 1200, 'm-midori'),
  item('k1', '既刊A', '既刊', 500, 'm-midori'),
  item('k2', '既刊B', '既刊', 500, 'm-midori'),
  item('k3', '既刊C', '既刊', 700, 'm-yuki'),
  item('k4', '既刊D', '既刊', 600, 'm-yuki'),
  item('k5', '既刊E', '既刊', 500, 'm-sora'),
  item('g1', 'グッズA', 'グッズ', 300, 'm-yuki'),
  item('g2', 'グッズB', 'グッズ', 800, 'm-yuki'),
  item('g3', 'グッズC', 'グッズ', 150, 'm-midori'),
  item('g4', 'グッズD', 'グッズ', 200, 'm-sora'),
  item('g5', 'グッズE', 'グッズ', 400, 'm-midori'),
  item('s1', 'セットA（新刊A＋新刊B）', 'セット', 1600, 'm-midori', [
    { itemId: 'n1', qty: 1 },
    { itemId: 'n2', qty: 1 },
  ]),
  item('s2', 'セットB（既刊A＋B＋E）', 'セット', 1300, 'm-midori', [
    { itemId: 'k1', qty: 1 },
    { itemId: 'k2', qty: 1 },
    { itemId: 'k5', qty: 1 },
  ]),
]

export const sampleEvent: CircleEvent = {
  id: 'e-sample',
  circleId: 'c-sample',
  name: '冬の即売会',
  date: '2026-12-30',
  space: 'A-12',
  changeFund: 20000,
  brought: {
    n1: 40, n2: 30, n3: 25,
    k1: 10, k2: 3, k3: 0, k4: 6, k5: 8,
    g1: 30, g2: 12, g3: 50, g4: 40, g5: 15,
  },
}

/** この端末で操作しているメンバー（ログインを作るまでの仮） */
export const sampleMemberId = 'm-midori'
