import { useEffect, useState } from 'react'

type View = 'reg' | 'gift' | 'log' | 'stock'

const TABS: { id: View; label: string }[] = [
  { id: 'reg', label: 'レジ' },
  { id: 'gift', label: '譲渡' },
  { id: 'log', label: '履歴' },
  { id: 'stock', label: '在庫' },
]

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

export default function App() {
  const [view, setView] = useState<View>('reg')
  const online = useOnline()

  return (
    <div className="app">
      <header className="top">
        <h1>
          即売会レジ<small>イベント未選択</small>
        </h1>
        <span className="sync">
          <span className={online ? 'dot' : 'dot off'} />
          {online ? 'オンライン' : 'オフライン（端末に保存）'}
        </span>
      </header>

      <main className="body">
        {/* 各画面は次の段階で試作品から移す */}
        <p className="empty">{TABS.find((t) => t.id === view)?.label}画面（準備中）</p>
      </main>

      <nav className="tabs" aria-label="画面の切り替え">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={view === t.id ? 'page' : undefined}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
