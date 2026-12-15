// 在庫画面：単品ごとの搬入・頒布・譲渡・残り、作者ごとの売上、つり銭箱の金額

import { cashSummary, salesByAuthor, unitBreakdown } from '../domain/ledger'
import { formatYen } from '../domain/money'
import type { CircleEvent, Item, Member, Transaction } from '../domain/types'

interface Props {
  event: CircleEvent
  items: readonly Item[]
  itemMap: ReadonlyMap<string, Item>
  members: readonly Member[]
  remaining: ReadonlyMap<string, number>
  txs: readonly Transaction[]
}

export function StockScreen({ event, items, itemMap, members, remaining, txs }: Props) {
  const breakdown = unitBreakdown(txs, event.id, itemMap)
  const byAuthor = salesByAuthor(txs, event.id, itemMap)
  const cash = cashSummary(event, txs)
  const singles = items.filter((i) => i.type !== 'セット')
  const memberName = (id: string) =>
    members.find((m) => m.id === id)?.displayName ?? '不明なメンバー'

  return (
    <main className="body">
      <h2>在庫一覧</h2>
      <p className="note lead">セットで出た分は、中身の単品に含めて数えます。</p>
      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th scope="col">頒布物</th>
              <th scope="col">搬入</th>
              <th scope="col">頒布</th>
              <th scope="col">譲渡</th>
              <th scope="col">残り</th>
            </tr>
          </thead>
          <tbody>
            {singles.map((i) => {
              const b = breakdown.get(i.id)
              const left = remaining.get(i.id) ?? 0
              return (
                <tr key={i.id}>
                  <th scope="row">{i.name}</th>
                  <td>{event.brought[i.id] ?? 0}</td>
                  <td>{b?.sold ?? 0}</td>
                  <td>{b?.gifted ?? 0}</td>
                  <td className={left <= 0 ? 'z' : undefined}>
                    {left}
                    {left < 0 && <span className="visually-hidden">（売りすぎ）</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <h2 className="section">作者ごとの売上</h2>
      {byAuthor.size === 0 ? (
        <p className="empty">まだ売上はありません</p>
      ) : (
        <>
          {[...byAuthor].map(([memberId, amount]) => (
            <div key={memberId} className="row">
              <span>{memberName(memberId)}</span>
              <b>{formatYen(amount)}</b>
            </div>
          ))}
          <div className="row total">
            <span>合計</span>
            <span className="big">{formatYen(cash.sales)}</span>
          </div>
        </>
      )}

      <h2 className="section">つり銭箱</h2>
      <div className="row">
        <span>準備したおつり</span>
        <span>{formatYen(cash.changeFund)}</span>
      </div>
      <div className="row">
        <span>売上（{cash.saleCount}件）</span>
        <span>{formatYen(cash.sales)}</span>
      </div>
      <div className="row total">
        <span>箱に入っているはずの金額</span>
        <span className="big">{formatYen(cash.expected)}</span>
      </div>
      <p className="note">合同誌の売上は代表者に入ります。各作者への分配はアプリの外で行います。</p>
    </main>
  )
}
