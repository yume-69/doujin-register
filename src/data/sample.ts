// お試し用のサンプルの頒布物とイベント（試作品と同じ内容）。
// 準備画面（頒布物・イベントの登録）ができるまで、サークル作成時に入れられるようにする。
// 作者はすべて、サークルを作った代表者にする。

import type { CircleEvent, Item } from '../domain/types'
import { newId } from './device'

export function sampleSeed(circleId: string, repId: string): { items: Item[]; event: CircleEvent } {
  let order = 0
  const item = (
    id: string,
    name: string,
    type: Item['type'],
    price: number,
    parts?: Item['parts'],
  ): Item => {
    const it: Item = { id, circleId, name, type, price, authorId: repId, sort: ++order }
    if (parts) it.parts = parts
    return it
  }

  const items: Item[] = [
    item('n1', '新刊A', '新刊', 1000),
    item('n2', '新刊B', '新刊', 800),
    item('n3', '新刊C（合同誌）', '新刊', 1200),
    item('k1', '既刊A', '既刊', 500),
    item('k2', '既刊B', '既刊', 500),
    item('k3', '既刊C', '既刊', 700),
    item('k4', '既刊D', '既刊', 600),
    item('k5', '既刊E', '既刊', 500),
    item('g1', 'グッズA', 'グッズ', 300),
    item('g2', 'グッズB', 'グッズ', 800),
    item('g3', 'グッズC', 'グッズ', 150),
    item('g4', 'グッズD', 'グッズ', 200),
    item('g5', 'グッズE', 'グッズ', 400),
    item('s1', 'セットA（新刊A＋新刊B）', 'セット', 1600, [
      { itemId: 'n1', qty: 1 },
      { itemId: 'n2', qty: 1 },
    ]),
    item('s2', 'セットB（既刊A＋B＋E）', 'セット', 1300, [
      { itemId: 'k1', qty: 1 },
      { itemId: 'k2', qty: 1 },
      { itemId: 'k5', qty: 1 },
    ]),
  ]

  const event: CircleEvent = {
    id: newId(),
    circleId,
    name: 'サンプルの即売会',
    date: new Date().toISOString().slice(0, 10),
    space: 'A-12',
    changeFund: 20000,
    brought: {
      n1: 40, n2: 30, n3: 25,
      k1: 10, k2: 3, k3: 0, k4: 6, k5: 8,
      g1: 30, g2: 12, g3: 50, g4: 40, g5: 15,
    },
  }

  return { items, event }
}
