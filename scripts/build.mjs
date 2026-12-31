// 静的サイトのビルド: npm run build
//   1. data/ の管理データを検証（エラーがあれば中止）
//   2. static/ を _site/ にコピー
//   3. 全ページの HTML（OGPタグ込み）と sitemap.xml / robots.txt を生成
//      （作品検索ページ・掲載順マネージャーとその公開データも生成。管理ツールはサイトマップに含めない）
//      ※ 作品ページ（works/{id}/）は『人魚と姫』本編以外の全作品に生成する（specialPage: true の作品は特集ページとして作品カードからリンク）
//   4. 作品のリンクカード画像（OGP画像）を生成（scripts/lib/ogp.mjs。作者が ogImage を指定した作品は除く）
import fs from 'node:fs';
import path from 'node:path';
import { loadData, OUT_DIR, STATIC_DIR, hasWorkPage } from './lib/data.mjs';
import { generateOgpImages } from './lib/ogp.mjs';
import { validate, report } from './lib/validate.mjs';
import {
  homePage, mermaidMainPage, spinoffsPage, timelinePage, novelsPage, aboutPage, workPage, notFoundPage, searchPage, orderData, orderEditorPage,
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

// 作品のリンクカード画像（生成できた作品だけ og:image に使う。失敗時は共通のOGP画像）
try {
  data.ogpGenerated = await generateOgpImages(data, OUT_DIR);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const pages = [
  homePage(data),
  mermaidMainPage(data),
  spinoffsPage(data),
  timelinePage(data),
  novelsPage(data),
  aboutPage(data),
  searchPage(data),
  ...data.works.filter(hasWorkPage).map((w) => workPage(data, w)),
];

for (const p of pages) {
  const file = path.join(OUT_DIR, p.path, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, p.html);
}

// 掲載順マネージャー（管理ツール）とその公開データ。サイトマップ・ナビには載せない（noindex）
const order = orderData(data);
fs.mkdirSync(path.dirname(path.join(OUT_DIR, order.path)), { recursive: true });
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
