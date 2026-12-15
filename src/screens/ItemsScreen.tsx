// 頒布物の一覧・登録・編集（代表者だけが変更できる）

import { useState, type ReactNode } from 'react'
import { newId } from '../data/device'
import { formatYen } from '../domain/money'
import {
  ITEM_TYPES,
  deleteItemProblem,
  itemFromDraft,
  itemProblems,
  sortItems,
  type ItemDraft,
} from '../domain/prep'
import type { Item, Member, Transaction } from '../domain/types'
import { deleteItem, saveItem } from '../firebase/circles'

/** 項目の区切り（全角の空白） */
const SP = '\u3000'

interface Props {
  circleId: string
  items: readonly Item[]
  members: readonly Member[]
  txs: readonly Transaction[]
  isRep: boolean
  /** 一覧の上に出すもの（登録タブの切り替えなど） */
  header?: ReactNode
  /** なければ「戻る」を出さない */
  onBack?: () => void
  onToast: (text: string) => void
}

const emptyDraft = (authorId: string): ItemDraft => ({
  name: '',
  type: '新刊',
  price: '',
  authorId,
  parts: [],
})

const draftOf = (item: Item): ItemDraft => ({
  name: item.name,
  type: item.type,
  price: String(item.price),
  authorId: item.authorId,
  parts: item.parts?.map((p) => ({ ...p })) ?? [],
})

export function ItemsScreen({ circleId, items, members, txs, isRep, header, onBack, onToast }: Props) {
  // null は一覧、'new' は新しく登録、それ以外は編集中の頒布物の id
  const [editing, setEditing] = useState<string | null>(null)
  const memberName = (id: string) => members.find((m) => m.id === id)?.displayName ?? '不明'
  const onRejected = () => onToast('保存できませんでした。代表者だけが変更できます')

  if (editing !== null) {
    const item = items.find((i) => i.id === editing)
    const rep = members.find((m) => m.role === '代表者')
    return (
      <ItemEditor
        key={editing}
        circleId={circleId}
        item={item}
        initial={item ? draftOf(item) : emptyDraft(rep?.id ?? members[0]?.id ?? '')}
        items={items}
        members={members}
        txs={txs}
        onSave={(saved, message) => {
          saveItem(saved, onRejected)
          onToast(message)
          setEditing(null)
        }}
        onDelete={(id) => {
          deleteItem(circleId, id, onRejected)
          onToast('頒布物を削除しました')
          setEditing(null)
        }}
        onBack={() => setEditing(null)}
      />
    )
  }

  const sorted = sortItems(items)

  return (
    <>
      <main className="body">
        {header}
        <h2>頒布物</h2>
        {!isRep && <p className="note lead">頒布物の登録と変更は代表者だけができます。</p>}
        {sorted.length === 0 ? (
          <p className="empty">まだ頒布物がありません</p>
        ) : (
          <ul className="log">
            {sorted.map((i) => (
              <li key={i.id}>
                <span className={i.archived ? 'gone' : undefined}>
                  <span className="tag">{i.type}</span>
                  {i.name}
                </span>
                <span className="k">
                  {formatYen(i.price)}
                  {SP}売上：{memberName(i.authorId)}
                  {i.parts && `${SP}中身：${i.parts.map((p) => `${items.find((x) => x.id === p.itemId)?.name ?? '？'}×${p.qty}`).join('・')}`}
                  {i.archived && `${SP}頒布をやめた`}
                </span>
                {isRep && (
                  <button type="button" className="x" onClick={() => setEditing(i.id)}>
                    編集
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
      <div className={isRep && onBack ? 'bar two' : 'bar one'}>
        {onBack && (
          <button type="button" onClick={onBack}>
            戻る
          </button>
        )}
        {isRep && (
          <button type="button" className="primary" onClick={() => setEditing('new')}>
            ＋ 頒布物を追加
          </button>
        )}
      </div>
    </>
  )
}

function ItemEditor({
  circleId,
  item,
  initial,
  items,
  members,
  txs,
  onSave,
  onDelete,
  onBack,
}: {
  circleId: string
  item: Item | undefined
  initial: ItemDraft
  items: readonly Item[]
  members: readonly Member[]
  txs: readonly Transaction[]
  onSave: (item: Item, message: string) => void
  onDelete: (id: string) => void
  onBack: () => void
}) {
  const [draft, setDraft] = useState<ItemDraft>(initial)
  const [tried, setTried] = useState(false)
  const [armDelete, setArmDelete] = useState(false)
  const problems = itemProblems(draft, items, item?.id)
  const set = (patch: Partial<ItemDraft>) => setDraft((d) => ({ ...d, ...patch }))

  // セットの中身にできるのは、セット以外で頒布中の頒布物
  const choices = sortItems(items).filter(
    (i) => i.type !== 'セット' && !i.archived && i.id !== item?.id,
  )
  const used = item ? txs.some((t) => t.kind !== 'cancel' && t.lines.some((l) => l.itemId === item.id)) : false
  const deleteProblem = item ? deleteItemProblem(item.id, items, txs) : null

  const save = (archived = item?.archived) => {
    setTried(true)
    if (problems.length > 0) return
    const saved = itemFromDraft(draft, {
      id: item?.id ?? newId(),
      circleId,
      sort: item?.sort ?? Date.now(),
      archived,
    })
    let message = item ? '頒布物を更新しました' : '頒布物を登録しました'
    if (item && archived !== item.archived) {
      message = archived ? '頒布をやめました（記録は残ります）' : '頒布を再開しました'
    }
    onSave(saved, message)
  }

  const addPart = () => {
    const next = choices.find((c) => !draft.parts.some((p) => p.itemId === c.id))
    if (next) set({ parts: [...draft.parts, { itemId: next.id, qty: 1 }] })
  }

  return (
    <>
      <main className="body">
        <h2>{item ? '頒布物を編集' : '頒布物を追加'}</h2>
        {used && (
          <p className="note lead">
            すでに記録がある頒布物です。値段を変えても、これまでの記録は記録したときの値段のままです。
          </p>
        )}

        <label htmlFor="iname">名前</label>
        <input
          id="iname"
          value={draft.name}
          maxLength={60}
          onChange={(e) => set({ name: e.target.value })}
          autoComplete="off"
        />

        <label id="itype-label">種別</label>
        <div className="chips" role="group" aria-labelledby="itype-label">
          {ITEM_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={draft.type === t}
              // 記録のあるセットを単品に変えると、在庫の計算が変わってしまうので変えられない
              disabled={used && (draft.type === 'セット') !== (t === 'セット')}
              onClick={() => set({ type: t, price: t === '無料配布' ? '0' : draft.price })}
            >
              {t}
            </button>
          ))}
        </div>

        <label htmlFor="iprice">値段（円）</label>
        <input
          id="iprice"
          className="paid"
          inputMode="numeric"
          value={draft.price}
          onChange={(e) => set({ price: e.target.value })}
          autoComplete="off"
        />

        <label htmlFor="iauthor">売上が入る人</label>
        <select id="iauthor" value={draft.authorId} onChange={(e) => set({ authorId: e.target.value })}>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.displayName}（{m.role}）
            </option>
          ))}
        </select>
        <p className="note">合同誌は代表者を選び、各作者への分配はアプリの外で行います。</p>

        {draft.type === 'セット' && (
          <>
            <label id="iparts-label">セットの中身</label>
            <p className="note lead">セットを1つ頒布すると、中身の在庫がこの数ずつ減ります。</p>
            <ul className="lines" aria-labelledby="iparts-label">
              {draft.parts.map((part, index) => (
                <li key={index} className="part">
                  <select
                    aria-label={`中身${index + 1}`}
                    value={part.itemId}
                    disabled={used}
                    onChange={(e) =>
                      set({
                        parts: draft.parts.map((p, i) =>
                          i === index ? { ...p, itemId: e.target.value } : p,
                        ),
                      })
                    }
                  >
                    {!choices.some((c) => c.id === part.itemId) && (
                      <option value={part.itemId}>
                        {items.find((i) => i.id === part.itemId)?.name ?? '選べない頒布物'}
                      </option>
                    )}
                    {choices.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <div className="step">
                    <button
                      type="button"
                      aria-label="1つ減らす"
                      disabled={used || part.qty <= 1}
                      onClick={() =>
                        set({
                          parts: draft.parts.map((p, i) => (i === index ? { ...p, qty: p.qty - 1 } : p)),
                        })
                      }
                    >
                      −
                    </button>
                    <span>{part.qty}</span>
                    <button
                      type="button"
                      aria-label="1つ増やす"
                      disabled={used}
                      onClick={() =>
                        set({
                          parts: draft.parts.map((p, i) => (i === index ? { ...p, qty: p.qty + 1 } : p)),
                        })
                      }
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label="中身から外す"
                      disabled={used}
                      onClick={() => set({ parts: draft.parts.filter((_, i) => i !== index) })}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {used ? (
              <p className="note">記録があるセットの中身は変えられません。新しいセットとして登録してください。</p>
            ) : (
              <button
                type="button"
                className="wide"
                onClick={addPart}
                disabled={choices.every((c) => draft.parts.some((p) => p.itemId === c.id))}
              >
                ＋ 中身を追加
              </button>
            )}
          </>
        )}

        {tried && problems.length > 0 && (
          <ul className="short problems" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        {item && (
          <>
            <h2 className="section">頒布をやめる・削除する</h2>
            <button type="button" className="wide" onClick={() => save(!item.archived)}>
              {item.archived ? '頒布を再開する' : '頒布をやめる（レジに出さない）'}
            </button>
            {deleteProblem ? (
              <p className="note">
                {deleteProblem === '記録あり'
                  ? '記録がある頒布物は削除できません。「頒布をやめる」にしてください。'
                  : 'セットの中身になっているので削除できません。先にセットから外してください。'}
              </p>
            ) : (
              <button
                type="button"
                className={armDelete ? 'wide gap danger' : 'wide gap'}
                onClick={() => (armDelete ? onDelete(item.id) : setArmDelete(true))}
              >
                {armDelete ? 'もう一度押すと削除します' : '削除する'}
              </button>
            )}
          </>
        )}
      </main>
      <div className="bar two">
        <button type="button" onClick={onBack}>
          戻る
        </button>
        <button type="button" className="primary" onClick={() => save()}>
          保存する
        </button>
      </div>
    </>
  )
}
