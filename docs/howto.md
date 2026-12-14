# 更新手順

すべての更新は `data/` の編集 → `npm run build`（エラー0件を確認）→ 表示確認 → main へ反映、の流れです。
HTMLを直接編集する必要はありません。

## GitHub Actions からの更新（作者向け）

トップのおすすめと作品情報の一部は、GitHub の画面（スマートフォンのブラウザでも可）から直接更新できます。

1. リポジトリの「Actions」タブを開き、左の一覧から「トップのおすすめを更新」または「作品情報を修正」を選ぶ。
2. 右側の「Run workflow」を押し、ブランチが `main` のまま入力欄に書き込んで、緑の「Run workflow」を押す。
3. 1〜2分ほどで完了。実行結果のページの「Summary」に変更前・変更後の一覧が表示される。続けて「Build and deploy」が自動で実行され、サイトに反映される。

- 実行できるのはリポジトリへの書き込み権限を持つ人だけ（GitHub の仕様。Public リポジトリでも他の人は実行できない）。実行記録（ログ）は誰でも見られるため、公開してよい情報だけを入力する。
- 入力内容は通常のビルドと同じ検証を通る。存在しない作品ID・R18サイトへのリンク・不正なURLなどがあれば**何も保存せずに停止**する（Summary に理由が表示される）。
- 変更は「github-actions[bot]」のコミットとして main に記録される。間違えた場合も履歴から元に戻せる。
- 作品IDは、掲載順マネージャー（https://zonarouzo.github.io/tools/order-editor/）の「作品ID」タブで、全作品の作品名と並べて確認できる。
- 「作品情報を修正」で変更できる項目の現在の内容も、同じ「作品ID」タブで作品の「内容」を押すと確認・コピーできる（公開中のサイトの内容。Actions で修正した直後は反映まで1〜2分かかる）。

### トップのおすすめを更新（`.github/workflows/edit-pickups.yml`）
- 入力：載せる作品IDを表示したい順に、カンマか読点で区切る（例：`sennen-majo、xxx`）。空欄で実行するとおすすめをすべて外す。
- `layout.json` の `homePickups` を、入力した内容で置き換える。

### 作品情報を修正（`.github/workflows/edit-work.yml`）
- 作品ID（必須）と、修正したい項目だけを入力する。**空欄の項目は変更しない。**
- 項目を削除したいときは `-`（半角ハイフン1文字）を入力する（タイトルは削除不可）。
- 修正できる項目：タイトル／一行紹介／タグ（すべてを表示順に、カンマか読点で区切る）／表紙の画像URL／Caita・小説家になろう・原石航路・カクヨムのURL／カードのメインにする投稿サイト。
- 同じサイトに複数のURLが登録されている作品（『人魚と姫』本編のCaitaなど）は、そのサイトのURLを変更できない（章ごとのラベル等を保つため。Claude Code への依頼か、データを直接編集する）。
- 新しいタグは共通色で表示される。配色の分類（`data/tags.json`）は別途 Claude Code に依頼する。
- 表紙は作者の作品の掲載ページの画像（Caita の表紙など）のURLだけを使う。
- 作品の新規追加・グループや掲載順の変更・あらすじ等その他の項目は対象外（従来どおり）。

## 新規作品の追加

※ 作品検索（ヘッダーの虫眼鏡）のデータはビルド時に自動生成されるため、作品・タグを追加・修正しても検索用の作業は不要です（GitHub Actions からの修正も同様）。

一般作品は**一覧の作品カードだけで紹介が完結**します（個別ページは作りません）。カードから投稿サイトへ直接リンクします。
必要な情報は「タイトル・分類（スピンオフ／その他の小説）・表紙・一行紹介文・タグ・投稿サイトのURL」です。あらすじは不要です（任意）。

1. `data/works.json` の `works` 配列に作品を追加する。
   ```json
   {
     "id": "kitchen-of-fiore",
     "title": "作品タイトル",
     "series": "mermaid",
     "category": "spinoff",
     "tagline": "一行紹介文",
     "tags": ["短編"],
     "length": "短編",
     "status": "完結",
     "links": { "caita": [ { "url": "https://..." } ] }
   }
   ```
   - `id` はタイトルと無関係な、変更しない英数字のIDにする（例: 作品の通称、`spinoff-012` などの連番）。
   - その他の小説は `"category": "other"` とし、`series` は書かない。
   - 不明な項目は書かない（空文字や「未設定」を入れない）。
   - 投稿サイトのURLは `links` に、作者から提供された実在のURLだけを登録する。Caita があれば自動的にカードのメイン（表紙・タイトル部分のリンク先）になり、他のサイトはカード下部のサブリンクになる。
   - メインを Caita 以外にしたい場合は `"mainPlatform": "narou"` のように指定する。同じサイトに複数URLがある場合は各リンクに `label` を付け、代表にしたいリンクに `"main": true` を付ける（省略時は先頭）。
   - 作品一覧のカードには登録したタグがすべて表示される（一部だけ出したい場合は `listTags`）。
   - 特設ページは作者から希望があった作品だけ（下記「作品特設ページの作成」）。
2. `data/layout.json` に作品IDを追加する（スピンオフは `spinoffOrder` / `spinoffGroups`、その他の小説は `otherNovelOrder` / `otherNovelGroups`）。**新規作品は「すべて」の掲載順（`*Order`）の先頭と、作者が指定したグループの `works` の先頭に追加する**（詳細は docs/order-editor.md の「新規作品の掲載順ルール」）。
   - 作者が位置を指定した場合はその指定を優先する。複数作品をまとめて登録するときは、指定順（なければ依頼に書かれた順）のまま先頭に追加する（順番を逆転させない）。
   - 所属グループは作者が決める（複数可）。タグから推測して決めない。指定がなければ作者に確認する（確認できないまま登録する場合は通常グループに入れず、「その他」に表示されることを報告する）。
   - 他の作品の順番・グループ自体の順番は変えない。トップのピックアップ（`homePickups`）には、作者の指示がない限り追加しない。
3. 表紙があれば `static/images/covers/` に置き、`cover` に指定する（後述）。
4. `npm run build` → 警告「どの通常グループにも入っていません」「「すべて」の掲載順にありません」が出ていないか確認（出ていれば作業完了報告で作者に伝える）。（検索用データ・掲載順マネージャー用データも自動で更新される）

## 既存作品の変更

- `data/works.json` の該当作品を編集する。タイトルを変えても `id` は変えない（URL・掲載順・関連作品の参照が維持される）。
- 作者から提供された文章は、そのまま反映する（改変しない）。
- 作品を非掲載にする場合は、作者の意向を確認のうえ `works.json` から削除し、`layout.json`（`*Order`・各グループの `works`・`homePickups`）と他作品の `related` からも削除する（一覧の「すべて」には分類が同じ全作品が表示されるため、グループから外すだけでは非掲載にならない。参照切れは検証で検出される）。

## 作品特設ページの作成

一般作品には個別ページを作りません。**作者が特設ページを希望した作品だけ**、`works.json` の作品に `specialPage` を設定します。

- サイト内に特設ページを作る: `"specialPage": true`
  - `/works/{作品ID}/` に、表紙・タイトル・一行紹介・全タグ・シリーズ情報・ネタバレ注意・あらすじ（`synopsis`）・投稿サイトのリンクカード・Xで共有・関連作品（`related`）のページを生成する（テンプレートは `pages.mjs` の `workPage`）。
  - スピンオフは『人魚と姫』テーマ、その他の小説は ZOvel 標準の配色。
- 外部の特設ページへリンクする: `"specialPage": "https://〜"`（作者から提供された実在のURLのみ）
- 作品カードの下部に「作品特設ページ」（サイト内は ›、外部は ↗）が表示され、トップページのピックアップにも小さなリンクが付く。
- 特設ページをやめる場合は `specialPage` を削除する（`/works/{作品ID}/` は生成されなくなる）。

## 掲載順の変更

作者は **掲載順マネージャー**（`/tools/order-editor/`。docs/order-editor.md）で掲載順・グループ構成を編集し、出力した JSON を渡してくれる。受け取ったら `npm run apply-order -- <JSON> --check` で検証してから反映する（手順は docs/order-editor.md の「JSON の反映」）。既存作品の更新（タイトル・タグ・URL 等の修正）では掲載順を変えない。

手で直接編集する場合：

- おすすめ作品: `layout.json` の `featured` の順を入れ替える。
- 「すべて」の作品の順: `spinoffOrder` / `otherNovelOrder` の順を入れ替える（グループ内の順には影響しない）。
- グループ内の作品: 該当グループの `works` の順を入れ替える（「すべて」や他のグループには影響しない）。
- グループ（タブ）の順: `spinoffGroups` / `otherNovelGroups` 内のグループの順を入れ替える。
- Caitaの章の順: 本編作品の `links.caita` の順を入れ替える。
- 関連作品: 作品の `related` の順を入れ替える。

## グループの作成・変更

一覧ページ（スピンオフ・その他の小説）のグループは、公開ページではタブとして表示される（仕様は docs/data.md の「一覧ページのグループ（タブ）」）。作者は掲載順マネージャーでも編集できる。**作者の指示なく、グループの作成・削除・改名・並べ替えや、作品の所属の変更はしない。** グループと作品タグは別の情報なので、どの操作でも works.json のタグは変更しない。スピンオフは `spinoffGroups`、その他の小説は `otherNovelGroups` を編集する（以下は例。両者を混ぜない）。

- **新しいグループの作成**: 配列の指定された位置（指定がなければ「その他」の直前）にオブジェクトを追加する。`id` は作品名・グループ名と無関係でよい、変更しない英小文字・数字・ハイフンのIDにする（全グループで一意。URL `?group=<id>` になる）。
  ```json
  { "id": "prequel", "title": "前日譚", "description": "任意の説明文", "works": ["作品ID", "作品ID"] }
  ```
  作品がまだなければ `"works": []` でよい（タブは作品が入るまで表示されない）。
- **グループ名の変更**: `title`（と必要なら `description`）だけを書き換える。`id` は変えない（所属情報・URL はそのまま）。
- **グループの掲載順（タブの順）の変更**: 配列内のグループの順番を入れ替える。「すべて」は常に先頭で、配列には含めない。
- **グループの削除**: 配列からそのグループを取り除く。作品データは削除しない。そのグループだけに入っていた作品は、他の通常グループに入れない限り「その他」に表示される（作者に報告する）。
- **作品のグループへの追加・削除**: そのグループの `works` に作品IDを追加・削除する。追加位置は作者の指定どおり（指定がなければ先頭）。「すべて」の掲載順（`*Order`）は変えない。
- **複数グループへの所属**: 所属させたいすべてのグループの `works` に同じ作品IDを入れる（作品情報は複製しない）。各グループ内での位置はそれぞれ独立して決められる。
- **グループ内の作品掲載順の変更**: そのグループの `works` の順を入れ替える。他のグループと「すべて」には影響しない。
- **「すべて」の作品掲載順の変更**: `spinoffOrder` / `otherNovelOrder` の順を入れ替える。グループ内の順には影響しない。
- **「その他」（未分類作品の自動表示）**: `{ "id": "others", "title": "その他", "unassigned": true }` のように `works` を持たないグループとして置く。名前・位置・説明は変更できるが、削除しても末尾に自動で「その他」が加わる（未分類作品が一覧の分類から漏れないため）。
- 変更後は `npm run build` でエラー0件を確認し、警告（通常グループ未所属・「すべて」からの漏れ）も確認して報告する。

## タグの追加・変更

- タグの**表記と順番は作者が決める**。作品の `tags` に、指定どおりの表記・順番で書く（省略・言い換え・並べ替えをしない）。長さ・連載状況は `length` / `status` に書く（タグの後ろに表示される）。
- 新しいタグを使うときは、`data/tags.json` に分類を登録する（4カテゴリ `relationship` / `genre` / `tone` / `format` から選ぶ。迷ったら作者に確認）。
  - 登録しなくても表示は共通色で正常に行われ、ビルド時に「未分類のタグ」の警告が出る。
- 作者の指示なく、タグの追加・削除・表記変更、既存タグの分類変更、新しいカテゴリの追加をしない。
- 作品一覧のカードに出すタグを選びたいときは、作品の `listTags` に表示したいタグを並べる（省略時は登録されている全タグ）。

## 作者プロフィール・アカウントの変更

作者情報は `data/site.json` の `author` だけで管理し、トップページと About の両方に反映される。

- 紹介文・詳細プロフィール・作風: `author.intro` / `author.bio` / `author.style`。**作者から提供された文章だけを使い、創作・変更しない。**
- X: `author.x` にプロフィールURL。
- 投稿サイトの作者ページ: `author.accounts` の `url` に登録（URLが null のサイトは表示されない）。表示順は配列の順（作者が指定）。
  ```json
  { "platform": "genseki", "url": "https://..." }
  ```
- 新しい投稿サイトの場合は、先に `platforms` にサイトを追加し、`accounts` に並べたい位置で追加する。
- URLは推測しない。作者から提供されたもの、または作品掲載ページの作者リンクで確認できたものだけを登録する。

## トップページ「その他の小説」の作品の指定

- `data/layout.json` の `homePickups` に作品IDを表示したい順に並べる（3〜4作品が目安）。
  ```json
  "homePickups": ["work-a", "work-b", "work-c"]
  ```
- 作者が指定した作品だけを表示し、自動では選ばない。空 `[]` の場合は案内文と一覧ページへのボタンのみ。

## 投稿サイトへのリンク追加

- 作品の `links` に投稿サイトIDをキーとして追加する（`caita` / `narou` / `genseki` / `kakuyomu`）。
- 1サイトに複数URLを登録する場合は配列に追加する（配列順に表示）。
- Caitaで本編の新しい章が公開されたら、本編作品（`mermaid-main`）の `links.caita` の末尾に追加する。
  ```json
  { "url": "https://...", "label": "第3章 ○○", "image": "images/cards/mermaid-ch3.jpg" }
  ```
- **新しい投稿サイトを追加**する場合は `data/site.json` の `platforms` に `{ "id": "newsite", "name": "サイト名", "display": "button" }` を追加する（配列順が表示順）。
- 作者ページへのリンクは `site.json` の `author.accounts` に登録する（下記「作者プロフィール・アカウントの変更」）。
- R18サイト（ムーンライトノベルズ等）へのリンクは登録不可（検証でエラーになる）。

## 表紙画像の追加・変更

1. 作者から提供された画像を `static/images/covers/{作品ID}.jpg` などの名前で置く。
   - 推奨: JPEG または WebP、長辺 1200px 程度、300KB 前後まで。
   - 表示枠の縦横比は CSS 変数 `--cover-aspect`（現在 3 / 4）。表紙の比率が決まったら合わせて変更する。
2. `works.json` の作品に `"cover": "images/covers/{作品ID}.jpg"` を追加。
3. Caitaリンクカード専用の画像は `static/images/cards/` に置き、リンクの `image` に指定（省略時は表紙を使用）。
4. 差し替えは同じファイル名で上書きするだけでよい。
5. Caita などに掲載している表紙は、保存せずに外部画像のURLを直接指定できる（下記）。

### Caita 等の表紙・サムネイルを使う場合（外部画像を直接表示）

作者の作品の掲載ページにある画像は、**ダウンロードせず URL をそのまま指定**する。
1. 掲載ページの `<meta property="og:image" content="...">` の URL を確認する（Caita の画像は `https://caita-image.com/image/...`）
2. 作品の `cover`、またはリンクの `image` に URL をそのまま書く（Caita 作品ページの表紙は作者が責任を持って確認済みのため、画像内容の目視確認はスキップしてよい。「表紙イラスト連携」による第三者のイラストでも可。docs/content-policy.md）
   ```json
   "cover": "https://caita-image.com/image/01KGCQ8YMB2PBMSMPYWW4VHZJA.jpeg"
   ```
- 表示時の処理（`components.mjs` の `img()`）
  - `loading="lazy"`（画面外の画像は表示位置に近づくまで読み込まない）と `decoding="async"`。作品特設ページの表紙だけは優先読み込み（`fetchpriority="high"`）
  - `caita-image.com` は `?w=幅` で縮小版を返すため、表示幅の 1x/2x の縮小版だけを読み込む（元画像は 1〜2.5MB あるため）。縮小に対応するホストは `RESIZABLE_HOSTS` で管理
  - `referrerpolicy="no-referrer"`（閲覧元URLを外部に送らない）
  - 読み込みに失敗した場合は画像を隠し、タイトル入りのプレースホルダーを表示
- 外部サイト側で画像が差し替え・削除されると表示も変わる（失敗時はプレースホルダー）。
- 作業環境から掲載ページを確認するには、ネットワークで該当サイトの許可が必要（環境「zonarouzo.github.io」で caita.ai / caita-image.com / ncode.syosetu.com / static.syosetu.com / kakuyomu.jp を許可済み）。

### 投稿サイトのアイコン（favicon）

- 各サイトの favicon の URL を `site.json` の `platforms[].icon` に直接指定する（保存しない）。
- 現在の登録: Caita `https://caita.ai/favicon.ico`、小説家になろう `https://static.syosetu.com/view/images/narou.ico`、カクヨム `https://kakuyomu.jp/images/brand/favicons/app-256.png`
- 原石航路は掲載作品ができた時点で同様に登録する。

その他の画像:
- サイトロゴ（現在は作者提供の正式ロゴ）
  - 原本: `design/logo/zovel-logo-horizontal.png`（横長・メイン）、`design/logo/zovel-logo-square.png`（正方形）。`design/` は公開されない
  - 横長ロゴ → `static/images/site/logo.webp`（幅1400px、トップページ用）、`logo-header.webp`（幅480px、ヘッダー用）。`site.json` の `logo` / `headerLogo` で指定
  - 正方形ロゴ → `static/favicon.png`（48px）、`static/images/site/icon-192.png`（192px）、`static/apple-touch-icon.png`（180px・白背景）、`static/images/site/logo-square.png`（512px）
  - ロゴを差し替えるときは、原本を置き換えたうえで上記サイズを作り直す（透過を保つため PNG / WebP を使う）
- 作者アイコン: 正方形の画像を `static/images/site/author-icon.webp` などに置き、`site.json` の `author.icon` にパスを指定（円形に切り抜いて表示）
- 『人魚と姫』ロゴ・メインビジュアル: `static/images/mermaid/` に置き `mermaid.json` の `logo` / `mainVisual` / `mainVisualSp`（スマホ用）。表示位置は `mainVisualPosition` で調整（docs/image-specs.md）
- スマホ版のロゴの縦位置: `data/mermaid.json` の `"logoPositionSp": "33%"` の数字を変える（小さくすると上へ、大きくすると下へ。ロゴの中心がメインビジュアルの高さの何%に来るか）
  - メインビジュアルは横長（16:9〜2:1程度、幅 2000px 前後）を推奨。

## OGP（SNS共有）の管理

- 各ページの `og:title` / `og:description` / `og:image` / `og:url` / X カード（`summary_large_image`）はビルド時に自動出力される。
- og:image の優先順位
  - 作品特設ページ: 作品の `ogImage` → `cover` → `site.json` の `ogImage`
  - 人魚と姫の各ページ: `mermaid.json` の `ogImage` → `site.json` の `ogImage`
  - その他: `site.json` の `ogImage`
- OGP画像は 1200×630 の PNG/JPEG を推奨（X は SVG 非対応）。`static/images/ogp/` に置く。
- 現在の `static/images/ogp/default.jpg` は、横長ロゴを生成り色の背景に配置した共通画像。専用のOGP画像が提供されたら差し替える。
- description は作品の `description` → `tagline` の順で使用。
- Xアカウントが決まったら `site.json` の `xAccount` に `@アカウント名` を設定。
- 変更後、X 側のキャッシュ反映には時間がかかる場合がある。

## 動作確認

```bash
npm run build && npm run preview     # http://localhost:8000/
```
PC幅とスマートフォン幅（375〜390px程度）の両方で確認する。
