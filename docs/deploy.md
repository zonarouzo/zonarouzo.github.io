# GitHub Pages への公開

## 仕組み

- `.github/workflows/deploy.yml` が `main` への push で実行され、検証 → ビルド → GitHub Pages への公開を行います。
- ドキュメント（`README.md` / `CLAUDE.md` / `GEMINI.md` / `docs/`）や非公開の原本素材（`design/`）のみの変更で公開サイトに影響がない場合は、コミットメッセージに `[skip ci]` を含めると Actions の実行をスキップできます。
- `main` 以外のブランチ・プルリクエストでは検証とビルドのみ実行します（公開しません）。データにエラーがあると Actions が失敗するので、push 後に Actions の結果を確認してください。
- 公開URLは `actions/configure-pages` から取得して `SITE_URL` としてビルドに渡すため、OGP の絶対URLは常に実際の公開URLになります。

## 初回設定（作者が一度だけ行う）

1. https://github.com/zonarouzo/zonarouzo.github.io/settings/pages を開く
2. **Build and deployment → Source** で **GitHub Actions** を選ぶ（保存は自動）
3. Actions タブ → 「Build and deploy」→ 「Run workflow」（ブランチ: main）で再実行する

4. https://github.com/zonarouzo/zonarouzo.github.io/settings/environments → **github-pages** →
   **Deployment branches and tags** に `main` が許可されていることを確認する（別ブランチのみ許可されている場合は `main` を追加）

よくあるエラー:
- build ジョブが `Get Pages site failed` → Source が GitHub Actions になっていない
- deploy ジョブが `Branch "main" is not allowed to deploy to github-pages due to environment protection rules` → 手順4の設定
- トップページに README.md が表示される → Source が「Deploy from a branch」になっている（手順2）
（Claude Code の作業環境からは Pages 設定APIにアクセスできないため、この操作は作者側で行います。）

## 公開URL

リポジトリ名が `zonarouzo.github.io` のため、ユーザーサイトとして https://zonarouzo.github.io/ で公開されます。
リポジトリ名を変更した場合（プロジェクトサイト `https://zonarouzo.github.io/リポジトリ名/` になる場合）も、
サイト内リンクは相対パスのため修正不要です。`data/site.json` の `siteUrl` だけ新しいURLに更新してください（ローカルビルド用）。

## 独自ドメインを使う場合（将来）

Settings → Pages → Custom domain で設定し、`data/site.json` の `siteUrl` を更新します。

## 手動で再公開する

GitHub の Actions タブ → 「Build and deploy」→ 「Run workflow」で main を指定して実行します。
