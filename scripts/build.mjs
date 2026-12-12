// 静的サイトのビルド: npm run build
//   1. data/ の管理データを検証（エラーがあれば中止）
//   2. static/ を _site/ にコピー
//   3. 全ページの HTML（OGPタグ込み）と sitemap.xml / robots.txt を生成
//      （検索用データ・掲載順マネージャーとその公開データも生成。管理ツールはサイトマップに含めない）
//      ※ 作品の個別ページは、作者が指定した作品（works.json の specialPage: true）の特設ページだけを生成する
import fs from 'node:fs';
import path from 'node:path';
import { loadData, OUT_DIR, STATIC_DIR, hasInternalPage } from './lib/data.mjs';
import { validate, report } from './lib/validate.mjs';
import {
  homePage, mermaidMainPage, spinoffsPage, timelinePage, novelsPage, aboutPage, workPage, notFoundPage, searchData, orderData, orderEditorPage,
} from './lib/pages.mjs';

const data = loadData();
const result = validate(data);
report(result);
if (result.errors.length) {
  console.error('管理データにエラーがあるためビルドを中止しました。');
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.cpSync(STATIC_DIR, OUT_DIR, { recursive: true, filter: (src) => !path.basename(src).startsWith('.') || src === STATIC_DIR });
fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '');

const pages = [
  homePage(data),
  mermaidMainPage(data),
  spinoffsPage(data),
  timelinePage(data),
  novelsPage(data),
  aboutPage(data),
  ...data.works.filter(hasInternalPage).map((w) => workPage(data, w)),
];

for (const p of pages) {
  const file = path.join(OUT_DIR, p.path, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, p.html);
}
// 作品検索用データ（管理データから自動生成）
const search = searchData(data);
fs.mkdirSync(path.dirname(path.join(OUT_DIR, search.path)), { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, search.path), search.json);

// 掲載順マネージャー（管理ツール）とその公開データ。サイトマップ・ナビには載せない（noindex）
const order = orderData(data);
fs.writeFileSync(path.join(OUT_DIR, order.path), order.json);
const tool = orderEditorPage(data);
fs.mkdirSync(path.join(OUT_DIR, tool.path), { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, tool.path, 'index.html'), tool.html);

const nf = notFoundPage(data);
fs.writeFileSync(path.join(OUT_DIR, nf.file), nf.html);

const abs = (p) => new URL(p, data.site.siteUrl).href;
fs.writeFileSync(
  path.join(OUT_DIR, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((p) => `  <url><loc>${abs(p.path)}</loc></url>`)
    .join('\n')}\n</urlset>\n`,
);
fs.writeFileSync(path.join(OUT_DIR, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);

console.log(`ビルド完了: ${pages.length + 1} ページを _site/ に出力しました（siteUrl: ${data.site.siteUrl}）`);
