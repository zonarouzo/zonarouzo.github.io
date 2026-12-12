# 管理データの仕様

すべて `data/` 配下の JSON です。JSONにはコメントが書けないため、仕様はこのファイルに記載します。
**配列の順番がそのまま公開画面の掲載順になります。** 自動ソートは一切行いません。

画像は次のどちらかで指定します。
- サイト内の画像: `static/` からの相対パス（例: `images/covers/work-x.jpg` → `static/images/covers/work-x.jpg`）
- 外部画像: `https://` から始まるURL（Caita の表紙・投稿サイトのfaviconなど。保存せず直接表示します。docs/howto.md 参照）

## data/works.json — 作品情報

```json
{ "works": [ { 作品 }, { 作品 }, ... ] }
```

works.json 内の並び順は表示に影響しません（管理しやすい順で構いません）。

| 項目 | 必須 | 型 | 内容 |
|---|---|---|---|
| `id` | ○ | 文字列 | 作品固有ID。半角英小文字・数字・ハイフンのみ。タイトルとは独立させ、**公開後は変更しない**（URL `/works/{id}/` になる） |
| `title` | ○ | 文字列 | 作品タイトル |
| `category` | ○ | `main` / `spinoff` / `other` | 作品分類。`main`=『人魚と姫』本編（1つだけ）、`spinoff`=スピンオフ、`other`=その他の小説 |
| `series` | △ | `"mermaid"` | 所属シリーズ。`main` と `spinoff` では必須。`other` では省略 |
| `tagline` | 推奨 | 文字列 | 一行紹介文（30〜50文字程度）。一覧・詳細・OGP description に使用 |
| `synopsis` | | 文字列 | 正式なあらすじ（詳細ページのみ）。空行で段落、`\n` で改行 |
| `description` | | 文字列 | OGP/検索用の説明文。省略時は `tagline` |
| `cover` | | 画像パス | 表紙画像。省略時はタイトル入りの仮表紙 |
| `coverAlt` | | 文字列 | 表紙の代替テキスト（省略時『タイトル』表紙） |
| `ogImage` | | 画像パス | SNS共有用画像（推奨 1200×630）。省略時は `cover` → サイト共通画像 |
| `tags` | | 文字列配列 | タグ（表示のみ） |
| `length` | | 文字列 | 作品の長さ（例: 短編 / 中編 / 長編 / 約3万字） |
| `status` | | 文字列 | 連載状況（例: 連載中 / 完結） |
| `links` | | オブジェクト | 投稿サイト別リンク（下記） |
| `related` | | 作品ID配列 | 関連作品（この順で表示） |
| `readingGuide` | | 文字列 | 本編の読了推奨箇所（例: 本編第2章読了後推奨） |
| `readableWithoutMain` | | true / false | `true`=本編未読でも楽しめる、`false`=本編読了後推奨。省略時は非表示 |
| `spoilerWarning` | | 文字列 | ネタバレ注意書き。あらすじより前に表示 |

### links — 投稿サイト別リンク

キーは `data/site.json` の `platforms[].id`。値はリンクの配列（1サイトに複数登録可、配列順に表示）。

```json
"links": {
  "caita": [
    { "url": "https://...", "label": "第1章 ○○", "note": "補足", "image": "images/cards/xxx.jpg", "title": "カード表示用タイトル" }
  ],
  "narou":    [ { "url": "https://..." } ],
  "kakuyomu": [ { "url": "https://..." } ],
  "genseki":  [ { "url": "https://...", "label": "上巻" } ]
}
```

| 項目 | 必須 | 内容 |
|---|---|---|
| `url` | ○ | 掲載ページURL（https） |
| `label` | | 章の範囲などの補足（例: `一章〜四章`。カードではタイトルの下、ボタンでは小さく併記） |
| `note` | | 補足情報（カードのみ） |
| `image` | | カード用画像。省略時は作品の `cover`、それもなければ仮画像（カードのみ） |
| `imageAlt` | | カード画像の代替テキスト |
| `title` | | 掲載先での正式なタイトル（カードのみ）。`displayTitle` があればマウスを重ねたときの補足表示に使う |
| `displayTitle` | | カードに表示するタイトル（例: `人魚と姫【１】`）。省略時は `title` → 作品タイトル |

URLが登録されていない投稿サイトは表示されません。Caita未掲載でも他サイトのリンクだけで正常に表示されます。

### 『人魚と姫』本編の扱い

- 本編ページのサブナビゲーション直下には `tags` → `length` → `status` を並べて表示します（クリック不可の表示のみ）。`tagline`（一行紹介文）は本編ページには表示せず、トップページの紹介枠・おすすめ作品などで使います。
- `synopsis` は空行で段落を区切ります。

- 本編は `category: "main"` の作品1件として登録し（現在の ID は `mermaid-main`）、`data/mermaid.json` の `mainWorkId` で参照します。
- Caita で章ごとに別作品として掲載されている分は、本編作品の `links.caita` に**章ごとのリンクとして順番に**並べます（スピンオフとして登録しない）。
- 小説家になろう・カクヨムなどシリーズ全体へのリンクは `links.narou` などに登録します。

## data/layout.json — 掲載順・グループ構成

```json
{
  "featured": ["作品ID", "作品ID"],
  "spinoffGroups": [
    { "id": "beginners", "title": "はじめての方におすすめ", "description": "任意", "works": ["作品ID", "作品ID"] }
  ],
  "otherNovelGroups": [
    { "id": "all", "works": ["作品ID", "作品ID"] }
  ]
}
```

- `featured`: トップページのおすすめ作品（この順で表示）。本編 `mermaid-main` も指定可能。
- `spinoffGroups` / `otherNovelGroups`: グループの配列（この順で表示）。
  - `id`（必須）: ページ内リンク用ID（半角英小文字・数字・ハイフン）。全グループで一意。
  - `title`（任意）: グループ名。**省略すると見出しなし**の単純な一覧になり、目次にも出ません。
  - `description`（任意）: 説明文。
  - `works`（必須）: 作品IDの配列（この順で表示）。同じ作品を複数グループに入れて構いません。
- 作品が空のグループは表示されません。

## data/site.json — サイト共通設定

| 項目 | 内容 |
|---|---|
| `siteName` / `authorName` | サイト名 / 作者名 |
| `siteUrl` | 公開URL（ローカルビルド時のOGP用。Actions では実際の公開URLで上書き） |
| `description` | サイトの説明（OGP/検索用の既定値） |
| `intro` | トップ・Aboutのサイト紹介文 |
| `logo` / `logoAlt` | サイトロゴ画像（トップページに大きく表示。null の間は文字ロゴ） |
| `headerLogo` | ヘッダー用の小さいロゴ画像（省略時は `logo`） |
| `ogImage` | 共通OGP画像 |
| `xAccount` | X のアカウント名（`@xxx`。設定すると `twitter:site` を出力） |
| `platforms` | 投稿サイトの定義。配列順が表示順。`display: "card"` はリンクカード、`"button"` は控えめなボタン。`icon` にサイトのfaviconのURL（またはサイト内の画像パス）を指定するとリンクの横に表示 |
| `about.icon` | 作者アイコン画像 |
| `about.bio` | 自己紹介文 |
| `about.x` | X プロフィールURL |
| `about.authorPages` | 投稿サイトの作者ページ。形式は作品の `links` と同じ（例: `{"caita": [{"url": "..."}]}`） |

## data/mermaid.json — 『人魚と姫』シリーズページ

| 項目 | 内容 |
|---|---|
| `title` | シリーズタイトル |
| `mainWorkId` | 本編作品のID |
| `logo` / `logoAlt` | シリーズ専用タイトルロゴ（null の間は文字表示） |
| `mainVisual` / `mainVisualAlt` | メインビジュアル（null の間は水のグラデーション） |
| `logoPositionSp` | 任意。スマホ用メインビジュアルの上のロゴの縦位置。ロゴの中心がメインビジュアルの高さの何%に来るかを `"33%"` のように指定（小さいほど上。未設定なら 44%） |
| `tagColors` | 任意。本編ページのタグの色。`{ "百合": "rose", "王道ファンタジー": "lavender" }` のように、タグ名に `rose` / `lavender` / `blue` のいずれかを指定。未指定のタグは共通色、長さ・連載状況は常に `blue` |
| `mainVisualSp` | 任意。スマートフォン用メインビジュアル（本編ページで画面幅640px以下のときに表示。未設定ならPC用を使用） |
| `mainVisualPosition` | 任意。メインビジュアルの表示位置。`large`（本編PC）・`compact`（コンパクトヘッダー）・`mobile`（本編スマホ）・`home`（トップの紹介枠）に `"50% 22%"` のような「横% 縦%」を指定。詳細は docs/image-specs.md |
| `catchcopy` | キャッチコピー |
| `description` | OGP/検索用の説明文 |
| `ogImage` | シリーズページのOGP画像 |
| `spinoffIntro` | スピンオフページの導入文 |
| `spinoffCardText` | 本編ページのスピンオフ誘導カードの説明文（作品数は `layout.json` のスピンオフグループから重複なしで自動集計） |
| `timelineMessage` | 年表ページの案内文 |

## 検証（`npm run validate` / `npm run build`）

エラー（ビルド中止）:
- 作品ID・グループID・投稿サイトIDの重複、IDの書式違反
- 存在しない作品IDの参照（featured / グループ / related / mainWorkId）
- 必須項目の不足（id, title, category, series など）
- 不正なURL、http(s) 以外のURL、掲載禁止サイト（ムーンライトノベルズ等）へのリンク
- 存在しないローカル画像、https でない外部画像URL
- 未定義の投稿サイトID

警告（ビルドは続行）:
- テスト用URL（example.com）、https でないURL
- 一行紹介文の未設定、未知の項目名（綴りミス検出）
- どのグループにも入っていないスピンオフ/その他の小説
- グループ内・featured 内の重複、分類とグループの不一致
