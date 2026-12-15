# 即売会レジ（doujin-register）

同人即売会のブースで、合同サークルのメンバーが各自のスマホから同時に会計・在庫・無償譲渡を記録するための Web アプリ（PWA）です。

- 要件定義書・画面設計：Claude Docs「同人即売会向け会計アプリ 要件定義書」
- 画面を確定した試作品：`prototype/index.html`（ブラウザで直接開けます）

## 構成

| 層 | 使うもの |
| --- | --- |
| 画面 | React + TypeScript（Vite） |
| オフライン対応 | PWA（vite-plugin-pwa）でアプリ本体を端末に保存 |
| サーバーと同期 | Firebase（Firestore・Authentication、無料の Spark プラン） |
| 公開 | Firebase Hosting（https://doujin-register.web.app） |
| テスト | Vitest |

## 開発環境

GitHub Codespaces で開発します（設定は `.devcontainer/`）。リポジトリの「Code → Codespaces」から開くと、Node.js の入った環境で `npm install` まで自動で済みます。

手元の Windows では、セキュリティ機能（スマート アプリ コントロール）がビルドツールの部品をブロックするため、ビルドとテストが動きません。

## 使い方

```powershell
npm install
npm run dev      # 開発用サーバー
npm test         # テスト
npm run build    # 本番用ビルド（dist/）
```

## 公開（Firebase Hosting）

```powershell
npm run firebase:login   # 最初の1回だけ。表示されたURLをブラウザで開いて許可し、出てきたコードを貼る
npm run deploy           # ビルドして、アプリとアクセスのルール（firestore.rules）を公開する
```

公開先：https://doujin-register.web.app

## フォルダ

- `src/domain/` 画面に依存しない計算とデータの型（在庫・売上・おつりなど）
- `src/firebase/` Firebase とのやりとり（ログイン・サークル・同期）
- `src/screens/` 画面
- `firestore.rules` アクセスのルール
- `prototype/` 画面設計を確かめた試作品（単体のHTML）
