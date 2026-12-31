# ZOvel

作家「ぞ」の小説作品を紹介し、各小説投稿サイトへ読者を案内するWebサイトです。
サイト名は **ZO（ぞ）＋ Novel** に由来します。小説本文は掲載しません。

- 公開URL: https://zonarouzo.github.io/
- 掲載順マネージャー（作者用の管理ツール）: https://zonarouzo.github.io/tools/order-editor/
  - 作品の掲載順・グループ構成を編集して JSON を出力するツールです。ここでの操作だけでは公開サイトは変わりません（使い方は [docs/order-editor.md](docs/order-editor.md)）。
- メイン連載: 『人魚と姫』（多数のスピンオフあり）
- その他: 『人魚と姫』と関係のない中編・短編

## 提供待ちの素材・情報

テスト作品・テスト用グループは 2026-12 に削除しました（現在の掲載作品は `data/works.json` を参照）。以下が揃い次第、順に反映します。
受け取ったものは `[x]` にし、反映先を記録してください。
画像は作者が権利を持つもの（またはご自身で用意したもの）に限ります。Caita 等に掲載済みの表紙は、URLを指定して直接表示できます。

### 画像

| 状態 | 素材 | 推奨形式・サイズ | 用途・反映先 |
|---|---|---|---|
| [x] | ZOvel 横長ロゴ | 透過PNG | トップページ・ヘッダー（`design/logo/` に原本） |
| [x] | ZOvel 正方形ロゴ | 透過PNG | ファビコン・ホーム画面アイコン |
| [x] | 『人魚と姫』タイトルロゴ | 透過PNG、横長（`design/mermaid/` に原本） | シリーズページ・トップの紹介枠（`mermaid.json` の `logo`） |
| [x] | 『人魚と姫』メインビジュアル（PC用） | 2000×667 を受領・登録済み。詳細は docs/image-specs.md | 本編ページの大きなビジュアル、スピンオフ・年表のコンパクトなヘッダー、トップの紹介枠（`mainVisual`） |
| [x] | 『人魚と姫』メインビジュアル（スマホ用） | 1644×957 を受領・登録済み（`mainVisualSp`） | 本編ページのスマートフォン表示 |
| [ ] | 各作品の表紙 | JPEG/PNG、比率を統一（現在の表示枠は3:4）、長辺1200px程度 | 作品カード・トップのピックアップ・特集ページ（`works.json` の `cover`）。**表紙の縦横比を教えてください**（表示枠を合わせます） |
| [x] | 投稿サイトのアイコン（Caita・小説家になろう・原石航路・カクヨム） | 各サイトのfavicon | リンクの横に表示（`site.json` の `platforms[].icon`、外部URLを直接表示） |
| [x] | 作者アイコン（Xと同じ画像） | 1254×1254 を受領。円の外の黒い部分を透明にして 400px に縮小（`design/author/` に原本） | トップページの作者プロフィール・About（`site.json` の `author.icon`） |
| [ ] | Caitaリンクカード用画像（任意） | 縦長（3:4）、幅480px程度 | Caitaのリンクカード（未提供なら表紙を使用）。『人魚と姫』本編はCaitaの表紙画像を使用済み |
| [ ] | 作品別・シリーズ別のSNS共有画像（任意） | 1200×630 の JPEG/PNG | Xなどで共有したときの画像（未提供なら表紙 → 共通画像） |

### 文章・情報

**『人魚と姫』本編**
- [x] キャッチコピー
- [x] 一行紹介文
- [x] シリーズ全体のあらすじ
- [x] タグ、連載状況（連載中／完結など）
- [x] Caita の各章の章名・URL（表示したい順に）
- [x] Caita リンクカードのサムネイル（Caita掲載ページの画像を直接表示）
- [x] 本編の表紙（Caita【１】の表紙画像を直接表示）
- [x] 小説家になろう・カクヨムの作品URL
- [ ] 原石航路の作品URL（掲載したら）
- [ ] ネタバレ注意書き（必要なら）

**スピンオフ・その他の小説（1作品ごと）**
- [ ] タイトル
- [ ] 作品ID（任意。半角英小文字・数字・ハイフン。指定がなければこちらで提案します。公開後は変更しません）
- [ ] 分類（スピンオフ／その他の小説）
- [ ] 一行紹介文（30〜50文字程度）
- [ ] あらすじ（任意。一般作品は一覧カードで紹介が完結するため不要。特集ページを作る場合に使用）
- [ ] タグ、長さ（短編・中編など）、連載状況（任意）
- [ ] 各投稿サイトのURL（Caita・小説家になろう・原石航路・カクヨム。1サイトに複数可。Caita 以外をカードのメインにしたい場合はそのサイトも）
- [ ] 作品の特集ページの希望（任意。希望する作品のみ。載せたい関連コンテンツ（見出し・関連作品・外部リンク・YouTube 動画と開始時間）とその順番。外部ページの場合はそのURL）
  - [x] 『星降る夜の、神話語り』：特集ページ（朗読上映の YouTube 動画）を 2026-12 に公開（`works.json` の `specialPage`・`feature`）
  - [x] 『夢幻は恋を映す』：特集ページ（Caita の朗読配信・声劇台本版へのリンク）を 2026-12 に公開
- [ ] 関連作品（任意、表示したい順に）
- [ ] スピンオフのみ：本編の読了推奨箇所、本編未読でも楽しめるか、ネタバレ注意書き（いずれも任意）

**掲載順・グループ**
- [ ] トップページ「その他の小説」に載せる作品と並び順（`layout.json` の `homePickups`。3〜4作品が目安。スピンオフも選べる）
- [ ] スピンオフのグループ構成（グループ名・説明文・並び順・各グループの作品と並び順。2026-12 に「チェリーとキウイ」を作成。以降は作品の追加時に指定）
- [x] その他の小説のグループ分け（2026-12：タブ表示。百合／恋愛（男女）／甘々／共依存／その他。1作品が複数グループに所属可）

**作者プロフィール（トップページ・About）**
- [x] 短い紹介文（トップページの作者名の下。2026-12 に作者の文章へ差し替え）
- [x] 詳細プロフィール（About に表示。作者の希望で短い紹介文と同じ文章）
- [ ] 作風についての紹介（About に表示。任意）
- [ ] X のプロフィールURL（共有カードに出すアカウント名 `@xxx` も）
- [x] Caita・小説家になろう・原石航路・カクヨムの作者ページURL（作者確認済み）

**受賞歴（受賞した作品ごと。2026-12 に表示・検索・シェアの仕組みを用意済み）**
- [x] 『人魚と姫』本編：Caita「2月の月例賞」金賞・「企画小説賞」奨励賞（2026年。受賞発表ページURLとも登録済み）
- [x] 『星降る夜の、神話語り』：Caita「9月の月例賞」奨励賞（2026年。受賞発表ページURLとも登録済み）
- [x] 『きゅうりの国』：Caita「3月の月例賞」奨励賞（2026年。受賞発表ページURLとも登録済み）
- [x] 『姫君は人魚に愛される』：Caita「1月の月例賞」奨励賞（2026年。受賞発表ページURLとも登録済み）
- [x] 『来年の七夕祭りも、貴女と』：Caita「夏の季節賞」奨励賞（2026年。受賞発表ページURLとも登録済み）
- [ ] ほかの作品の受賞歴（今後受賞したら）：正式名称・賞名・主催・開催年・受賞発表ページのURL（任意）・表示順
- [ ] 受賞ではない実績（最終選考通過など）を載せる場合は、その旨

**その他（任意）**
- [ ] サイト紹介文の修正（About の「ZOvelについて」。現在はこちらで書いた仮の文章です）
- [ ] 年表を公開するときの内容（時系列、作者推奨の読書順など。詳しくは docs/timeline-plan.md）

## しくみ（概要）

- `data/` の JSON（管理データ）から、`scripts/build.mjs` が全ページの静的HTMLを `_site/` に生成します。
- 外部ライブラリ・データベース・バックエンドは使用しません（Node.js のみ）。
- 各ページは固有URLを持つ普通のHTMLなので、直接アクセス・再読み込み・戻る/進むがそのまま動作します。
- OGP・Xカードのタグはビルド時に静的HTMLへ出力します。
- サイト内リンクはすべて相対パスで出力するため、リポジトリ名付きURL（`/repo/`）でも動作します。
- `main` に push すると GitHub Actions が検証 → ビルド → GitHub Pages 公開を行います。

## よく使うコマンド

```bash
npm run validate   # 管理データの検証のみ
npm run build      # 検証 + _site/ へビルド（エラーがあれば中止）
npm run preview    # _site/ を http://localhost:8000/ で表示
```

リポジトリ名付きURLでの確認:

```bash
SITE_URL=http://localhost:8000/zovel/ npm run build && BASE=/zovel/ npm run preview
```

## ディレクトリ構成

```
data/                 管理データ（作品情報・掲載順など）← 通常の更新はここだけ
  site.json           サイト共通設定・投稿サイト定義・About
  mermaid.json        『人魚と姫』シリーズページの設定（ロゴ・メインビジュアル等）
  works.json          全作品の情報（作品IDで管理）
  layout.json         掲載順・グループ（タブ）構成（ピックアップ・スピンオフ・その他の小説）
  tags.json           タグと配色カテゴリ（4系統）の対応表（サイト全体で共通）
static/               そのまま公開されるファイル
  assets/css/style.css  スタイル（配色・フォントはCSS変数）
  assets/js/share.js    シェア（共有テキスト全文・各URLをコピーするウィンドウ）
  assets/js/search.js   作品検索ページ（/search/）の絞り込み（データはビルド時に検索ページへ埋め込み）
  assets/js/group-tabs.js  一覧ページ（スピンオフ・その他の小説）のグループのタブ切り替え
  assets/js/order-editor.js / order-core.mjs / assets/css/order-editor.css
                        掲載順マネージャー（/tools/order-editor/。データは assets/data/order.json として自動生成）
  images/covers/      表紙画像
  images/cards/       リンクカード用画像
  images/mermaid/     『人魚と姫』ロゴ・メインビジュアル
  images/ogp/         OGP画像（default.jpg はロゴ入りの共通画像。作者が用意した作品のリンクカード画像もここ。自動生成分は _site/images/ogp/works/ に出力）
  images/site/        サイトロゴ（Web用に縮小済み）・アイコン・作者アイコン
  favicon.png / apple-touch-icon.png  ファビコン（正方形ロゴから生成）
design/logo/          ロゴの原本（公開されない。縮小版を作り直すときに使用）
design/mermaid/       『人魚と姫』メインビジュアル・ロゴの原本（公開されない）
design/author/        作者アイコンの原本（公開されない）
scripts/
  build.mjs           ビルド
  validate.mjs        データ検証
  preview.mjs         ローカル確認用サーバー
  edit-data.mjs       GitHub Actions（手動実行）からのデータ修正
  apply-order.mjs     掲載順マネージャーの JSON を layout.json に反映（npm run apply-order）
  lib/data.mjs        データ読み込み
  lib/validate.mjs    検証ルール
  lib/components.mjs  共通部品（ヘッダー・フッター・作品カード・受賞歴・リンクカード・特集ページの関連コンテンツ・シェア等）
  lib/pages.mjs       各ページの組み立て
docs/                 設計・運用ドキュメント
.github/workflows/deploy.yml        GitHub Pages へのデプロイ
.github/workflows/edit-pickups.yml  【手動実行】トップのおすすめを更新（使い方は docs/howto.md）
.github/workflows/edit-work.yml     【手動実行】作品情報を修正（使い方は docs/howto.md）
CLAUDE.md             Claude Code 向けの運用ルール
GEMINI.md             Gemini 向けの運用ルール（CLAUDE.md を参照）
```

## ドキュメント

| ファイル | 内容 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | サイトの目的・基本設計・ページ構成・URL・デザイン方針・未実装機能 |
| [docs/data.md](docs/data.md) | 作品データ・掲載順データの仕様 |
| [docs/order-editor.md](docs/order-editor.md) | 掲載順マネージャー（管理ツール）の使い方・JSON の反映手順・新規作品の掲載順ルール |
| [docs/howto.md](docs/howto.md) | 作品の追加/変更、掲載順・グループ、投稿サイトリンク、画像、OGPの管理手順 |
| [docs/deploy.md](docs/deploy.md) | GitHub Pages への公開方法 |
| [docs/image-specs.md](docs/image-specs.md) | メインビジュアル等の画像素材の仕様（表示サイズ・安全領域） |
| [docs/timeline-plan.md](docs/timeline-plan.md) | 年表の将来的な実装方針 |
| [docs/content-policy.md](docs/content-policy.md) | 公開コンテンツに関する注意事項 |
| [docs/pending-urls.md](docs/pending-urls.md) | 未登録作品の登録候補・投稿サイトURL控え・特集ページ予定 |
