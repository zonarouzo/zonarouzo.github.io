// 共通部品（ヘッダー・フッター・作品カード・リンクカードなど）
// すべてのページはここの部品を組み合わせて生成する。
import { ogpPathOf, OGP_WIDTH, OGP_HEIGHT } from './ogp.mjs';
import { hasWorkPage, workPath, workListTagNames, TAG_CATEGORIES, readLinksOf, specialPageOf, hasInternalPage, awardsOf, youtubeId, parseStart, versionsOf, parentOf, spinoffsOf, pvsOf } from './data.mjs';

/** 虫眼鏡アイコン（Lucide「search」ISC License をもとにしたインラインSVG） */
const SEARCH_SVG = '<svg class="search-svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></g></svg>';

/** HTMLエスケープ */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 複数行テキスト → 段落（空行で段落、単独改行で <br>） */
export const paragraphs = (text) =>
  String(text ?? '')
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');

/** 値がある時だけ描画するためのヘルパー */
export const when = (cond, fn) => (cond ? fn() : '');

export const isExternal = (p) => /^https?:\/\//i.test(String(p ?? ''));

/**
 * 画像の縮小版URLを返せるホストと、そのパラメーター名。
 * ここに登録されたホストの画像は、表示サイズに合わせた縮小版（1x/2x）を読み込む。
 * パラメーターが無視されても元画像が表示されるだけなので安全。
 */
const RESIZABLE_HOSTS = { 'caita-image.com': 'w' };

export function resized(src, w) {
  try {
    const u = new URL(src);
    const param = RESIZABLE_HOSTS[u.hostname];
    if (!param) return null;
    u.searchParams.set(param, String(w));
    return u.href;
  } catch { return null; }
}

/**
 * 画像タグの共通出力。
 * - 既定で遅延読み込み（loading="lazy"）・非同期デコード
 * - 外部画像はリファラーを送らず、縮小版が使えるホストでは表示幅に合わせた 1x/2x を指定
 * - 読み込みに失敗した画像は非表示にし、背後のプレースホルダーを見せる
 * @param {object} o  { src, alt, width(表示幅px), height, className, eager }
 */
export function img(ctx, { src, alt = '', width, height, className = '', eager = false }) {
  let url = ctx.url(src);
  let srcset = '';
  if (isExternal(src) && width) {
    const one = resized(src, width);
    const two = resized(src, width * 2);
    if (one && two) { url = one; srcset = `${two} 2x`; }
  }
  const attrs = [
    className && `class="${esc(className)}"`,
    `src="${esc(url)}"`,
    srcset && `srcset="${esc(srcset)}"`,
    `alt="${esc(alt)}"`,
    width && `width="${width}"`,
    height && `height="${height}"`,
    eager ? 'fetchpriority="high"' : 'loading="lazy"',
    'decoding="async"',
    isExternal(src) && 'referrerpolicy="no-referrer"',
    `onerror="this.onerror=null;this.hidden=true"`,
  ].filter(Boolean);
  return `<img ${attrs.join(' ')}>`;
}

const present = (v) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0);

/**
 * ページごとの描画コンテキスト。
 * サイト内リンクはすべて相対パスで出力するため、
 * ユーザーサイト（/）でもリポジトリ名付きURL（/repo/）でも動作する。
 */
export function makeCtx(data, pagePath = '') {
  const depth = pagePath.split('/').filter(Boolean).length;
  const prefix = depth ? '../'.repeat(depth) : './';
  return {
    data,
    pagePath,
    // 外部URL（https://〜）はそのまま、サイト内パスは相対パスに変換
    url: (p = '') => (isExternal(p) ? p : prefix + p),
    abs: (p = '') => new URL(p, data.site.siteUrl).href,
  };
}

const NAV = [
  { key: 'home', label: 'トップ', path: '' },
  { key: 'mermaid', label: '人魚と姫', path: 'mermaid/' },
  { key: 'novels', label: 'その他の小説', path: 'novels/' },
  { key: 'about', label: 'About', path: 'about/' },
];

const SUB_NAV = [
  { key: 'main', label: '本編', path: 'mermaid/' },
  { key: 'spinoffs', label: 'スピンオフ', path: 'mermaid/spinoffs/' },
  { key: 'timeline', label: '年表', path: 'mermaid/timeline/', note: '後日公開' },
];

/** <a> の aria-current / is-active 属性 */
function navAttrs(ctx, path, key, section) {
  if (ctx.pagePath === path) return ' aria-current="page" class="is-active"';
  if (key === section) return ' class="is-active"';
  return '';
}

export function siteHeader(ctx, section) {
  const { site } = ctx.data;
  const headerLogo = site.headerLogo || site.logo;
  const logo = headerLogo
    ? `<img src="${esc(ctx.url(headerLogo))}" alt="${esc(site.logoAlt || site.siteName)}" width="480" height="160">`
    : `<span class="site-logo__text">${esc(site.siteName)}</span>`;
  return `<header class="site-header">
  <div class="site-header__inner">
    <a class="site-logo" href="${ctx.url('')}">${logo}</a>
    <div class="site-header__right">
      <nav class="main-nav" aria-label="メインナビゲーション">
        <ul>
${NAV.map((n) => `          <li><a href="${ctx.url(n.path)}"${navAttrs(ctx, n.path, n.key, section)}>${esc(n.label)}</a></li>`).join('\n')}
        </ul>
      </nav>
      <span class="site-header__sep" aria-hidden="true"></span>
      <a class="search-open${section === 'search' ? ' is-active' : ''}" href="${ctx.url('search/')}"${section === 'search' ? ' aria-current="page"' : ''} aria-label="作品を探す" title="作品を探す">${SEARCH_SVG}</a>
    </div>
  </div>
</header>`;
}

export function siteFooter(ctx) {
  const { site } = ctx.data;
  return `<footer class="site-footer">
  <div class="site-footer__inner">
    <nav aria-label="フッターナビゲーション">
      <ul class="footer-nav">
${NAV.map((n) => `        <li><a href="${ctx.url(n.path)}">${esc(n.label)}</a></li>`).join('\n')}
      </ul>
    </nav>
    <p class="site-footer__note">作品本文は各小説投稿サイトで公開しています。</p>
    <p class="site-footer__copy"><small>&copy; ${esc(site.authorName)} / ${esc(site.siteName)}</small></p>
  </div>
</footer>`;
}

/**
 * 作品のリンクカード画像（og:image）：作者が用意した画像（作品の ogImage。static/ に保存したもの）→ ビルドで自動生成した画像（ogp.mjs）。
 * Caita の表紙など外部の画像は使わない（作者の指定）。どちらもなければ null（共通のOGP画像）。
 */
export function workOgImage(data, work) {
  if (!work) return null;
  if (work.ogImage) return { path: work.ogImage };
  if (data.ogpGenerated?.has(work.id)) return { path: ogpPathOf(work), width: OGP_WIDTH, height: OGP_HEIGHT };
  return null;
}

/** ページ全体のHTML（head の OGP タグは静的に出力する。ogImage はパス、または workOgImage() の結果） */
export function layout(ctx, { title, description, ogImage, ogType = 'website', section, mainClass = '', body, noindex = false, baseHref, scripts = [] }) {
  const { site } = ctx.data;
  const fullTitle = title ? `${title} | ${site.siteName}` : site.siteName;
  const desc = description || site.description || '';
  const og = typeof ogImage === 'string' ? { path: ogImage } : (ogImage || null);
  const image = ctx.abs(og?.path || site.ogImage || '');
  const imageSize = og?.width ? `<meta property="og:image:width" content="${og.width}">\n<meta property="og:image:height" content="${og.height}">\n` : '';
  const pageUrl = ctx.abs(ctx.pagePath);
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${baseHref ? `<base href="${esc(baseHref)}">\n` : ''}<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${esc(pageUrl)}">\n`}<meta property="og:site_name" content="${esc(site.siteName)}">
<meta property="og:locale" content="ja_JP">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:image" content="${esc(image)}">
${imageSize}<meta name="twitter:card" content="summary_large_image">
${site.xAccount ? `<meta name="twitter:site" content="${esc(site.xAccount)}">\n` : ''}<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="${ctx.url('favicon.png')}" sizes="48x48" type="image/png">
<link rel="icon" href="${ctx.url('images/site/icon-192.png')}" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="${ctx.url('apple-touch-icon.png')}">
<link rel="stylesheet" href="${ctx.url('assets/css/style.css')}">
<script src="${ctx.url('assets/js/share.js')}" defer></script>
<script src="${ctx.url('assets/js/group-tabs.js')}" defer></script>
${scripts.map((s) => `<script src="${ctx.url(s)}" defer></script>
`).join('')}
</head>
<body>
<a class="skip-link" href="#main">本文へ移動</a>
${siteHeader(ctx, section)}
<main id="main" class="${esc(mainClass)}">
${body}
</main>
${siteFooter(ctx)}
</body>
</html>
`;
}

/** 表紙。画像が未登録ならタイトル入りのプレースホルダーを表示 */
export function cover(ctx, work, { lazy = true, width = 240, decorative = false } = {}) {
  const variant = work.series === 'mermaid' ? ' cover-placeholder--mermaid' : '';
  // decorative: リンク内などでタイトルが隣にある場合は、読み上げの重複を避けるため代替テキストを空にする
  if (work.cover) {
    // 読み込み中・読み込み失敗時は背後のタイトル入りプレースホルダーが見える
    return `<div class="cover cover-frame cover-placeholder${variant}"><span aria-hidden="true">${esc(work.title)}</span>${img(ctx, {
      src: work.cover, alt: decorative ? '' : work.coverAlt || `『${work.title}』表紙`, width, height: Math.round((width * 4) / 3), eager: !lazy,
    })}</div>`;
  }
  if (decorative) return `<div class="cover cover-placeholder${variant}" aria-hidden="true"><span>${esc(work.title)}</span></div>`;
  return `<div class="cover cover-placeholder${variant}" role="img" aria-label="『${esc(work.title)}』（表紙画像未登録）"><span>${esc(work.title)}</span></div>`;
}

/** 作品検索ページの URL（タグを指定する場合は search/?tag=タグ名。日本語はエンコードする） */
export function searchUrl(ctx, tag) {
  return ctx.url('search/') + (tag ? `?tag=${encodeURIComponent(tag)}` : '');
}

/**
 * タグ一覧。配色は data/tags.json の分類で決まり、どのページでも同じ。未分類のタグは共通色（tag--other）。
 * 各タグは作品検索ページへのリンクで、押すとそのタグだけを選んだ状態（検索対象「すべて」）で検索ページを開く。
 * 検索ページの中では、search.js がページを再読み込みせずに現在の条件へタグを追加する。
 */
export function tagChips(ctx, names, { className = '' } = {}) {
  if (!names?.length) return '';
  const cls = ['tag-list', className].filter(Boolean).join(' ');
  return `<ul class="${cls}" aria-label="タグ">${names
    .map((t) => {
      const cat = ctx.data.tagMap?.get(t);
      return `<li><a class="tag tag--${TAG_CATEGORIES.includes(cat) ? cat : 'other'} tag--button" href="${esc(searchUrl(ctx, t))}" data-search-tag="${esc(t)}" aria-label="${esc(t)}（このタグで作品を探す）">${esc(t)}</a></li>`;
    })
    .join('')}</ul>`;
}

/**
 * 外部リンクアイコン（サイト全体で共通。四角＋右上の矢印。Lucide「external-link」ISC License をもとにしたインラインSVG）。
 * 外部サイトへのリンクはすべてこのアイコンで示す（矢印「↗」だけの表現は使わない）。サイト内のページへのリンクは › で区別する。
 * リンクカード・アカウントカードは EXT_SVG をそのまま、本文中・補助リンクは extIcon() を使う（大きさは style.css の .ext-icon と各部品のクラス）。
 */
const EXT_SVG = '<svg class="ext-svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** 文中・補助リンク用の外部リンクアイコン（テキストの大きさに合わせる） */
export function extIcon(className = '') {
  return `<span class="ext-icon${className ? ` ${className}` : ''}" aria-hidden="true">${EXT_SVG}</span>`;
}
/** テキストの最後の1文字と後ろの要素（外部リンクアイコンなど）を同じ行にまとめる（アイコンだけが次の行に送られないように） */
function withTail(text, tail) {
  if (!tail) return esc(text);
  const chars = Array.from(String(text));
  const last = chars.pop() ?? '';
  return `${esc(chars.join(''))}<span class="nowrap">${esc(last)}${tail}</span>`;
}

/** メダルのアイコン（受賞。Lucide「medal」ISC License をもとにしたインラインSVG） */
const MEDAL_SVG = '<svg class="award__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/></g></svg>';
/** メダルのアイコン（検索ページの「受賞作品」など、受賞歴の表示以外で使う） */
export const medalIcon = (className) => MEDAL_SVG.replace('class="award__icon"', `class="${className}"`);
/** 星のアイコン（受賞以外の実績。Lucide「star」ISC License をもとにしたインラインSVG） */
const STAR_SVG = '<svg class="award__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M12 2.8l2.75 5.57 6.15.9-4.45 4.33 1.05 6.12L12 16.83l-5.5 2.89 1.05-6.12L3.1 9.27l6.15-.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

/** トロフィーのアイコン（銀賞・金賞。Lucide「trophy」ISC License をもとにしたインラインSVG） */
const TROPHY_SVG = '<svg class="award__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></g></svg>';
/** 王冠のアイコン（優秀賞。Lucide「crown」ISC License をもとにしたインラインSVG） */
const CROWN_SVG = '<svg class="award__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></g></svg>';

/**
 * 受賞ランクの共通定義（賞名 prize → アイコンとランク）。色は style.css の .award--rank-* と --color-award-rank-* で管理する。
 * Caita のランク：奨励賞 ＜ 銀賞 ＜ 金賞 ＜ 優秀賞。ここにない賞名（他の文学賞など）は共通のメダル・落ち着いた色（--color-award-default）。
 * 作品ごとの指定は不要（作品データの prize から自動で決まる）。受賞以外の実績（kind: achievement）は星のアイコン・共通色。
 */
export const AWARD_RANKS = {
  '奨励賞': { rank: 'encouragement', icon: MEDAL_SVG },
  '銀賞': { rank: 'silver', icon: TROPHY_SVG },
  '金賞': { rank: 'gold', icon: TROPHY_SVG },
  '優秀賞': { rank: 'excellence', icon: CROWN_SVG },
};
const awardStyle = (a) => (a.kind === 'award' ? AWARD_RANKS[a.prize] ?? { rank: '', icon: MEDAL_SVG } : { rank: '', icon: STAR_SVG });

/** 受賞歴の補足：主催・開催年（あれば「（Caita・2026年）」の形で名称の後ろに付ける。どちらもなければ空） */
const awardNote = (a) => {
  const parts = [a.organizer, a.year ? `${a.year}年` : ''].filter(Boolean);
  return parts.length ? `（${parts.join('・')}）` : '';
};
/** 受賞歴の正式な表記（共有テキスト・ツールチップ用。短縮しない） */
const awardFullName = (a) => `${a.contest} ${a.prize}${awardNote(a)}`;

/**
 * 受賞歴（共通部品）。作品カード・『人魚と姫』本編ページ・トップページのメイン連載カードで使う。
 * - 作品データの awards を作者指定の順のまま、すべて縦に並べる（自動で並べ替え・省略しない）。受賞歴がなければ何も出力しない
 * - 公式の受賞発表ページの URL があれば、アイコンと受賞名を含む領域を外部リンクにする（なければ通常のテキスト）
 * - variant：'card'（作品カード）／'series'（本編ページ。中央寄せ）／'feature'（トップのメイン連載カード）。見た目の差は style.css の .awards--* だけ
 */
export function awardList(ctx, work, { variant = 'card', className = '' } = {}) {
  const list = awardsOf(work);
  if (!list.length) return '';
  const cls = ['awards', `awards--${variant}`, className].filter(Boolean).join(' ');
  const label = list.every((a) => a.kind === 'award') ? '受賞歴' : '受賞歴・実績';
  return `<ul class="${cls}" aria-label="${label}">${list.map((a) => {
    const { rank, icon } = awardStyle(a);
    const cls = `award award--${a.kind}${rank ? ` award--rank-${rank}` : ''}`;
    // 短縮名称を使う場合だけ、マウスを重ねたときに正式名称を表示する
    const tip = a.shortName ? ` title="${esc(awardFullName(a))}"` : '';
    // 表示：コンテスト名（短縮名称があればそれ。通常の太さ）＋賞名（太字）＋（主催・開催年）（小さく控えめ）＋外部リンクアイコン
    const note = awardNote(a);
    const tail = a.url ? extIcon('award__ext') : '';
    const text = `<span class="award__contest">${esc(a.shortName || a.contest)}</span> <strong class="award__prize">${note ? esc(a.prize) : withTail(a.prize, tail)}</strong>${when(note, () => `<span class="award__note">${withTail(note, tail)}</span>`)}`;
    return a.url
      ? `<li><a class="${cls}" href="${esc(a.url)}" ${EXT_ATTRS}${tip}>${icon}<span class="award__text">${text}</span><span class="visually-hidden">（受賞発表ページ・外部サイトが新しいタブで開きます）</span></a></li>`
      : `<li><span class="${cls}"${tip}>${icon}<span class="award__text">${text}</span></span></li>`;
  }).join('')}</ul>`;
}

/** 外部リンク（新しいタブ）の共通属性 */
const EXT_ATTRS = 'target="_blank" rel="noopener"';
/** 本のアイコン（特集ページ） */
const BOOK_SVG = '<svg class="book-svg" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

/** 投稿サイトの表示名（shortName があれば略称）。略称のときは正式名を返す */
const platformLabel = (p) => ({ short: p.shortName || p.name, full: p.name });

/** 外部の特集ページへのリンク（作品カードの下部。サイト内の特集ページはカードのメイン領域から移動する） */
function specialLink(ctx, work, className) {
  const sp = specialPageOf(work);
  if (!sp) return '';
  return sp.internal
    ? `<a class="${className}" href="${ctx.url(sp.href)}">${BOOK_SVG}<span>特集ページ</span><span class="${className}-mark" aria-hidden="true">›</span></a>`
    : `<a class="${className}" href="${esc(sp.href)}" ${EXT_ATTRS}>${BOOK_SVG}<span>特集ページ</span>${extIcon(`${className}-mark`)}${EXT_NOTE}</a>`;
}

/** 検索結果で表示する作品の分類（スピンオフは categoryLabel() の「親作品 › スピンオフ」） */
export const CATEGORY_LABEL = { main: '人魚と姫・本編', spinoff: '人魚と姫・スピンオフ', other: 'その他の小説' };

/** 所属ラベルの区切り（小さな右向きのシェブロン） */
const CHEVRON_SVG = '<svg class="crumb__chevron" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** 親作品のページ（『人魚と姫』本編はシリーズページ、それ以外はサイト内の作品ページ） */
function parentHref(parent) {
  return workPath(parent);
}

/**
 * 作品の所属ラベル（作品カード上部・特集ページの作品情報で共通）。
 * スピンオフ（parentOf() で親作品が分かる作品）はパンくずに近い「親作品 › スピンオフ」。親作品名だけを同じタブで開くサイト内リンクにする
 * （親作品のページ＝ctx.parentPage と同じなら自己参照になるのでリンクにしない。親作品にページがない場合もテキストのまま）。
 * それ以外は従来どおり CATEGORY_LABEL。
 */
export function categoryLabel(ctx, work) {
  const parent = parentOf(ctx.data, work);
  if (!parent) return esc(CATEGORY_LABEL[work.category] ?? '');
  const href = ctx.parentPage === parent.id ? null : parentHref(parent);
  const name = href ? `<a class="crumb__link" href="${ctx.url(href)}">${esc(parent.title)}</a>` : `<span class="crumb__parent">${esc(parent.title)}</span>`;
  return `<span class="crumb">${name}<span class="crumb__sep">${CHEVRON_SVG}<span class="visually-hidden">の</span></span><span class="crumb__rel">スピンオフ</span></span>`;
}

/**
 * 作品カード（スピンオフ・その他の小説・関連作品・作品検索の結果で共通）。
 * カードだけで作品紹介が完結し、投稿サイトへ直接誘導する。リンク・ボタンは入れ子にせず、次がそれぞれ独立している：
 *   1. メイン領域 … タイトルのリンクをメイン領域全体に広げる（表紙・タイトル・紹介文の部分を押すと代表URLへ）
 *   2. タグ … 作品検索ページへのリンク（メイン領域のリンクより手前に重ねる）。押すとタグ検索
 *   3. サブリンク（代表URL以外の投稿サイト・URL）… 登録がある時だけ
 *   4. シェアボタン（汎用シェア。全作品）
 *   5. 外部の特集ページ … 登録がある時だけ（サイト内の特集ページはメイン領域の「特集ページへ ›」）
 * 投稿サイトのURLが1件もない作品はメイン領域をリンクにしない（リンクを捏造しない）。
 * 『人魚と姫』本編（作品検索の結果でのみ表示）は、メイン領域をサイト内の本編ページへのリンクにし、投稿サイトのリンクはすべてサブリンクに並べる。
 * @param {object} o  headingLevel, showCategory（作品の分類を表示。作品検索の結果用）
 */
export function workCard(ctx, work, { headingLevel = 3, showCategory = false } = {}) {
  const h = `h${headingLevel}`;
  const isMain = work.category === 'main';
  // サイト内の特集ページがある作品：メイン領域は特集ページへ（本編の「シリーズページへ」と同じ形）、投稿サイトはすべて下部へ
  const hasFeature = !isMain && hasInternalPage(work);
  const { main, subs, all } = readLinksOf(ctx.data, work);
  const internalTarget = (label) => ({ href: ctx.url(workPath(work)), internal: true, site: `<span class="work-card__site work-card__site--internal">${label}</span><span class="work-card__ext work-card__ext--internal" aria-hidden="true">›</span>`, note: `（${label}）` });
  // メイン領域のリンク先
  const target = isMain
    ? internalTarget('シリーズページへ')
    : hasFeature
      ? internalTarget('特集ページへ')
      : main
      ? {
        href: main.l.url, internal: false,
        site: `<span class="work-card__site">${platformIcon(ctx, main.p)}<span class="work-card__site-name">${esc(main.p.name)}</span>${when(main.l.label, () => `<span class="work-card__site-label">${esc(main.l.label)}</span>`)}</span><span class="work-card__ext">${EXT_SVG}</span>`,
        note: `（${main.p.name}${main.l.label ? ` ${main.l.label}` : ''}・外部サイトが新しいタブで開きます）`,
      }
        : null;
  const titleHtml = target
    ? `<a class="work-card__link" href="${esc(target.href)}"${target.internal ? '' : ` ${EXT_ATTRS}`}>${esc(work.title)}<span class="visually-hidden">${esc(target.note)}</span></a>`
    : esc(work.title);
  // 下部のリンク：通常版の投稿先 → 別バージョン（versions の showOnCard。「Caita（声劇台本版）」）の順
  const subList = [
    ...(isMain || hasFeature ? all : subs),
    ...versionsOf(ctx.data, work).filter((v) => v.showOnCard).map((v) => ({ p: v.p, l: { url: v.url, version: v.label } })),
  ];
  // 所属ラベル：作品の分類を出す場所（検索結果など）に加え、『人魚と姫』以外の作品のスピンオフは常に「親作品 › スピンオフ」を出す（その他の小説一覧など）
  const parent = parentOf(ctx.data, work);
  const showLabel = showCategory || (parent && parent.category !== 'main');
  // メイン領域はグリッド配置：PC は表紙の右にタイトル・紹介文・タグ・投稿サイト、スマホはタグと投稿サイトをカード全幅に
  const mainArea = `<div class="work-card__main${target ? '' : ' work-card__main--static'}">
    <div class="work-card__cover">${cover(ctx, work, { width: 96, decorative: !!target })}</div>
    <div class="work-card__head">
      ${when(showLabel, () => `<p class="work-card__category">${categoryLabel(ctx, work)}</p>`)}
      ${awardList(ctx, work, { className: 'work-card__awards' })}
      <${h} class="work-card__title">${titleHtml}</${h}>
      ${when(work.tagline, () => `<p class="work-card__tagline">${esc(work.tagline)}</p>`)}
    </div>
    ${tagChips(ctx, workListTagNames(work), { className: 'work-card__tags' })}
    ${when(target, () => `<div class="work-card__footer" aria-hidden="true">${target.site}</div>`)}
  </div>`;
  const subHtml = subList.length
    ? `<ul class="work-card__subs" aria-label="${isMain || hasFeature ? '投稿サイト' : 'ほかの投稿サイト・話'}">
${subList.map(({ p, l }) => {
  const { short, full } = platformLabel(p);
  const name = full + (l.version ? `（${l.version}）` : l.label ? ` ${l.label}` : '');
  return `      <li><a class="work-card__sub" href="${esc(l.url)}" ${EXT_ATTRS}${short !== full ? ` title="${esc(name)}"` : ''}>${platformIcon(ctx, p)}<span class="work-card__sub-text">${short !== full
    ? `<span aria-hidden="true">${esc(short)}</span><span class="visually-hidden">${esc(full)}</span>`
    : esc(full)}${l.version ? `<span class="work-card__sub-label">（${esc(l.version)}）</span>` : when(l.label, () => ` <span class="work-card__sub-label">${esc(l.label)}</span>`)}</span>${extIcon('work-card__sub-ext')}${EXT_NOTE}</a></li>`;
}).join('\n')}
    </ul>`
    : '';
  const special = isMain || hasFeature ? '' : specialLink(ctx, work, 'work-card__special');
  // 下部：サブリンクとシェアボタン（右寄せ。収まらなければ次の行の右端へ）、その下に外部の特集ページ
  return `<li class="work-card" data-work-id="${esc(work.id)}">
  ${mainArea}
  <div class="work-card__links">
    <div class="work-card__actions">
      ${subHtml}
      ${workShareButton(ctx, work, { className: 'work-card__share' })}
    </div>
    ${special}
  </div>
</li>`;
}

export function workList(ctx, works, opts) {
  if (!works.length) return '';
  return `<ul class="work-list">\n${works.map((w) => workCard(ctx, w, opts)).join('\n')}\n</ul>`;
}

/**
 * グループのタブで表示を切り替える作品一覧（スピンオフ一覧・その他の小説一覧で共通）。
 * @param lst  data.mjs の listing(data, key) の結果（all：「すべて」の作品、visible：作品のあるグループ）
 * - 作品カードは「すべて」の掲載順で1回だけ出力し、タブの切り替えは group-tabs.js がカードを並べ替え・表示切替する
 *   （作品カードを複製しない。JavaScript が動かない環境では「すべて」の一覧として表示される）
 * - タブ：「すべて」＋作品のあるグループ（作者指定の順）。0作品のグループは出さない
 * - 選択中のグループは URL の ?group=<グループID> で表す（未指定・存在しないIDは「すべて」）
 */
export function groupTabs(ctx, lst, { label = '作品のグループ' } = {}) {
  if (!lst.all.length) return '<p class="empty-note">現在掲載している作品はありません。</p>';
  const json = JSON.stringify({
    groups: lst.visible.map((g) => ({ id: g.id, title: g.title, description: g.description || '', works: g.items.map((w) => w.id) })),
  }).replace(/</g, '\\u003c');
  const tab = (id, title, selected) => `<button type="button" class="group-tab" role="tab" id="group-tab-${esc(id || 'all')}" data-group="${esc(id)}" aria-selected="${selected}" aria-controls="group-panel"${selected ? '' : ' tabindex="-1"'}>${esc(title)}</button>`;
  return `<div class="group-tabs" data-group-tabs>
  <div class="group-tabs__bar" role="tablist" aria-label="${esc(label)}" hidden data-group-tabs-bar>
    ${[tab('', 'すべて', true), ...lst.visible.map((g) => tab(g.id, g.title, false))].join('\n    ')}
  </div>
  <div class="group-tabs__panel" id="group-panel" data-group-panel>
    <p class="group-tabs__desc" data-group-desc hidden></p>
    <p class="group-tabs__count" data-group-count aria-live="polite">${lst.all.length}作品</p>
    ${workList(ctx, lst.all, { headingLevel: 2 })}
  </div>
  <script type="application/json" data-group-data>${json}</script>
</div>`;
}

/** 投稿サイトのアイコン（site.json の platforms[].icon。未登録なら出力しない） */
export function platformIcon(ctx, p) {
  if (!p?.icon) return '';
  return img(ctx, { src: p.icon, width: 16, height: 16, className: 'platform-icon' });
}

const EXT_NOTE = '<span class="visually-hidden">（外部サイトが新しいタブで開きます）</span>';

/** 投稿サイトへのリンク。display:"card" のサイトはリンクカード、他は控えめなボタン */
export function platformLinks(ctx, work, links, { cardHeading = true } = {}) {
  const { site } = ctx.data;
  if (!links) return '';
  const cards = [];
  const buttons = [];
  for (const p of site.platforms ?? []) {
    const list = links[p.id];
    if (!Array.isArray(list) || !list.length) continue;
    if (p.display === 'card') cards.push({ p, list });
    else buttons.push({ p, list });
  }
  let html = '';
  for (const { p, list } of cards) {
    html += `<section class="read-section">
${when(cardHeading, () => `<h2 class="section-title">${esc(p.name)}で読む</h2>`)}
<ul class="link-cards">
${list.map((l) => linkCard(ctx, work, p, l)).join('\n')}
</ul>
</section>\n`;
  }
  if (buttons.length) {
    html += `<section class="read-section read-section--sub">
<h2 class="section-title section-title--sub">${cards.length ? 'その他の投稿サイトで読む' : '投稿サイトで読む'}</h2>
<ul class="platform-links">
${buttons
  .flatMap(({ p, list }) => list.map((l) => `  <li><a class="platform-link" href="${esc(l.url)}" target="_blank" rel="noopener">${platformIcon(ctx, p)}${esc(p.name)}${when(l.label, () => `<span class="platform-link__label">${esc(l.label)}</span>`)}${extIcon()}${EXT_NOTE}</a></li>`))
  .join('\n')}
</ul>
</section>\n`;
  }
  return html;
}


/**
 * リンクカード（Caitaなど display:"card" の投稿サイト）
 * 構成：左に表紙／右上にタイトル・補足／右下の左端にサイト名、右端に外部リンクアイコン
 * タイトルは displayTitle（表示用）→ title（正式タイトル）→ 作品タイトルの順に使う。
 */
function linkCard(ctx, work, p, l) {
  const image = l.image || work?.cover;
  const title = l.displayTitle || l.title || work?.title || '';
  const thumb = `<div class="link-card__placeholder"><span aria-hidden="true">${esc(p.name)}</span>${when(image, () =>
    img(ctx, { src: image, alt: '', width: 88, height: 117 }))}</div>`;
  return `  <li><a class="link-card" href="${esc(l.url)}" target="_blank" rel="noopener"${l.title && l.title !== title ? ` title="${esc(l.title)}"` : ''}>
    <div class="link-card__thumb">${thumb}</div>
    <div class="link-card__body">
      <span class="link-card__title">${esc(title)}</span>
      ${when(l.label, () => `<span class="link-card__label">${esc(l.label)}</span>`)}
      ${when(l.note, () => `<span class="link-card__note">${esc(l.note)}</span>`)}
      <span class="link-card__footer">
        <span class="link-card__site">${platformIcon(ctx, p)}${esc(p.name)}</span>
        <span class="link-card__ext">${EXT_SVG}</span>
      </span>
    </div>${EXT_NOTE}
  </a></li>`;
}

/** 『人魚と姫』シリーズ共通ヘッダー（大：本編／小：スピンオフ・年表・スピンオフ詳細） */
/** 『人魚と姫』のロゴ（画像がなければ文字） */
export function seriesLogo(ctx, { eager = false } = {}) {
  const { mermaid } = ctx.data;
  return mermaid.logo
    ? img(ctx, { src: mermaid.logo, alt: mermaid.logoAlt || mermaid.title, className: 'series-logo', width: 1200, height: 480, eager })
    : `<span class="series-logo-text">${esc(mermaid.title)}</span>`;
}

/**
 * メインビジュアルの表示位置（object-position）を CSS 変数として渡す style 属性。
 * mermaid.json の mainVisualPosition: { large, compact, compactPc, mobile, home }
 */
export function visualPositionStyle(ctx) {
  const pos = ctx.data.mermaid.mainVisualPosition ?? {};
  const vars = { large: '--mv-pos', compact: '--mv-pos-compact', compactPc: '--mv-pos-compact-pc', mobile: '--mv-pos-sp', home: '--mv-pos-home' };
  const decls = Object.entries(vars).filter(([k]) => pos[k]).map(([k, v]) => `${v}: ${pos[k]}`);
  // スマホ用画像の上のロゴの縦位置（ロゴの中心が領域の高さの何%か）。mermaid.json の logoPositionSp
  if (ctx.data.mermaid.logoPositionSp) decls.push(`--logo-y-sp: ${ctx.data.mermaid.logoPositionSp}`);
  const decl = decls.join('; ');
  return decl ? ` style="${esc(decl)}"` : '';
}

/** メインビジュアル上に表示するキャッチコピー（作者の了承を得て、末尾の「。」を表示時のみ省く） */
export function heroCatch(mermaid) {
  return (mermaid.catchcopy ?? '').replace(/。$/, '');
}

export function mermaidHero(ctx, { large = false, current, headingIsTitle = false }) {
  const { mermaid } = ctx.data;
  const logo = seriesLogo(ctx, { eager: large });
  const pcVisual = mermaid.mainVisual
    ? img(ctx, { src: mermaid.mainVisual, alt: mermaid.mainVisualAlt || '', width: 2000, height: 667, eager: large })
    : '';
  // 本編の大きなビジュアルは、スマホ用画像（mainVisualSp）があれば 640px 以下で出し分ける（読み込まれるのはどちらか1枚）
  const spVisual = large && mermaid.mainVisual && mermaid.mainVisualSp;
  const visual = spVisual
    ? `<picture><source media="(max-width: 640px)" srcset="${esc(ctx.url(mermaid.mainVisualSp))}" width="1290" height="751">${pcVisual}</picture>`
    : pcVisual;
  const titleEl = headingIsTitle
    ? `<h1 class="series-hero__title">${logo}</h1>`
    : `<p class="series-hero__title"><a href="${ctx.url('mermaid/')}">${logo}</a></p>`;
  // メインビジュアルがある場合はタイトルを左寄せ（画像の右側に人物がいる構図に合わせる）
  const mod = (visual ? ' series-hero--with-visual' : '') + (spVisual ? ' series-hero--with-sp-visual' : '');
  return `<div class="series-hero ${large ? 'series-hero--large' : 'series-hero--compact'}${mod}"${visualPositionStyle(ctx)}>
  <div class="series-hero__visual${visual ? '' : ' series-hero__visual--placeholder'}">${visual}</div>
  <div class="series-hero__caption">
    ${titleEl}
    ${when(large && mermaid.catchcopy, () => `<p class="series-hero__catch">${esc(heroCatch(mermaid))}</p>`)}
  </div>
</div>
${seriesSubNav(ctx, current)}`;
}

/** 『人魚と姫』のサブナビ（本編・スピンオフ・年表）。バナーの下と、スピンオフの特集ページ（バナーなし）で共通 */
export function seriesSubNav(ctx, current) {
  const { mermaid } = ctx.data;
  return `<nav class="sub-nav" aria-label="『${esc(mermaid.title)}』メニュー">
  <ul>
${SUB_NAV.map((n) => {
  const isCurrent = ctx.pagePath === n.path;
  const attrs = isCurrent ? ' aria-current="page" class="is-active"' : n.key === current ? ' class="is-active"' : '';
  return `    <li><a href="${ctx.url(n.path)}"${attrs}>${esc(n.label)}${when(n.note, () => `<small>${esc(n.note)}</small>`)}</a></li>`;
}).join('\n')}
  </ul>
</nav>`;
}

/**
 * 作者アイコン（site.json の author.icon）。未登録の間は作者名の頭文字の丸い仮アイコン。
 */
export function authorIcon(ctx, { size = 72, eager = false } = {}) {
  const author = ctx.data.site.author ?? {};
  const name = ctx.data.site.authorName;
  if (author.icon) {
    return img(ctx, { src: author.icon, alt: `${name}のアイコン`, width: size, height: size, className: 'author-icon', eager });
  }
  return `<span class="author-icon author-icon--placeholder" role="img" aria-label="${esc(name)}のアイコン（仮）">${esc([...name][0] ?? '')}</span>`;
}

/**
 * 小説投稿サイトの作者ページへのリンク集（トップページ・About で共通の部品）。
 * site.json の author.accounts の順に表示し、URL未登録のサイトは出力しない。
 * カードはアイコン（上）・サイト名（下）・外部リンクアイコン（右上）。見た目は style.css の .account-links / .account-card だけで管理する。
 * 個別作品の投稿サイトリンク（platformLinks）とは別の部品。
 */
export function accountLinks(ctx) {
  const { site, platformMap } = ctx.data;
  const items = (site.author?.accounts ?? [])
    .filter((a) => a?.url && platformMap.has(a.platform))
    .map((a) => ({ ...a, p: platformMap.get(a.platform) }));
  if (!items.length) return '';
  return `<ul class="account-links">
${items.map(({ url, p }) => `  <li><a class="account-card" href="${esc(url)}" target="_blank" rel="noopener">
    <span class="account-card__icon">${p.icon ? platformIcon(ctx, p) : `<span class="account-card__initial" aria-hidden="true">${esc([...p.name][0])}</span>`}</span>
    <span class="account-card__name">${esc(p.name)}<span class="visually-hidden">の作者ページ</span></span>
    <span class="account-card__ext">${EXT_SVG}</span>${EXT_NOTE}
  </a></li>`).join('\n')}
</ul>`;
}

/* ---------- シェア（特定のSNSに依存しない汎用シェア） ----------
 * 共有テキストはビルド時に管理データから生成し、ボタンの data-share-text に埋め込む。
 * ボタンを押すと static/assets/js/share.js が端末の標準共有メニュー（Web Share API）を開き、
 * 非対応・失敗時はコピー用のダイアログを表示する。共有文にハッシュタグ・作者名・タグ等は自動追加しない。
 */

/** リンクの補足（章・巻など）。displayTitle が作品タイトルで始まる場合は重複部分を省く（例：人魚と姫【１】＋一章〜四章 → 【１】一章〜四章） */
function linkNote(work, l) {
  let head = l.displayTitle ?? '';
  if (head && work.title && head.startsWith(work.title)) head = head.slice(work.title.length).trim();
  return `${head}${l.label ?? ''}`.trim();
}

/**
 * ZOvel 上の作品のページ（共有用。本編は『人魚と姫』本編ページ、それ以外は作品ページ works/{id}/）。
 * label は「URLだけコピー」での補足（特設ページ／特集ページ／作品ページ）
 */
function zovelPageOf(ctx, work) {
  if (work.category === 'main' && work.series === 'mermaid') return { url: ctx.abs(workPath(work)), label: '特設ページ' };
  if (!hasWorkPage(work)) return null;
  return { url: ctx.abs(workPath(work)), label: specialPageOf(work)?.internal ? '特集ページ' : '作品ページ' };
}

/** 外部の特集ページ（specialPage に URL を指定した作品）。なければ null */
function externalSpecialPage(work) {
  const sp = specialPageOf(work);
  return sp && !sp.internal ? sp.href : null;
}

/**
 * 作品の共有テキスト：『タイトル』と ZOvel の作品ページURL（本編は特設ページ）／受賞歴（あれば。🏅＋正式名称。受賞以外の実績は ◇）／一行紹介文／投稿サイトごとの全URL（site.json の platforms の順、サイト内は登録順）／別バージョン。
 * 未登録の項目は行ごと省略する。URLは登録されたものをそのまま使う。
 */
export function workShareText(ctx, work) {
  // 先頭：作品名と ZOvel の作品ページ（X などではこのページのリンクカード（作品名・紹介文・タグ入りの画像）が表示される）
  const page = zovelPageOf(ctx, work);
  const blocks = [[`『${work.title}』`, page?.url].filter(Boolean).join('\n')];
  // 受賞歴（作者指定の順にすべて。正式名称で、受賞発表ページの URL は含めない）
  const awards = awardsOf(work);
  if (awards.length) blocks.push(awards.map((a) => `${a.kind === 'award' ? '🏅' : '◇'} ${awardFullName(a)}`).join('\n'));
  if (work.tagline) blocks.push(work.tagline);
  // 投稿サイトごと（特集ページも）に空行で区切る
  for (const p of ctx.data.site.platforms ?? []) {
    const list = (work.links?.[p.id] ?? []).filter((l) => l?.url);
    if (!list.length) continue;
    const lines = [`■ ${p.name}`];
    for (const l of list) {
      const note = linkNote(work, l);
      if (note) lines.push(note);
      lines.push(l.url);
    }
    blocks.push(lines.join('\n'));
  }
  // 別バージョン（声劇台本版など）は通常版の後に「■ Caita（声劇台本版）」として
  for (const v of versionsOf(ctx.data, work)) blocks.push(`■ ${v.p.name}（${v.label}）\n${v.url}`);
  const ext = externalSpecialPage(work);
  if (ext) blocks.push(`■ 特集ページ\n${ext}`);
  return blocks.join('\n\n');
}

/**
 * 作品の URL だけをコピーするための一覧（シェアのウィンドウの「URLだけコピー」）。
 * 先頭に ZOvel の作品ページ（特設ページ／特集ページ／作品ページ）、続いて投稿サイト（site.json の platforms の順、同じサイトの複数URLは登録順。補足は共有テキストと同じ）。
 */
export function workShareLinks(ctx, work) {
  const out = [];
  const page = zovelPageOf(ctx, work);
  if (page) out.push({ site: ctx.data.site.siteName, note: page.label, url: page.url });
  for (const p of ctx.data.site.platforms ?? []) {
    for (const l of (work.links?.[p.id] ?? []).filter((x) => x?.url)) out.push({ site: p.name, note: linkNote(work, l), url: l.url });
  }
  for (const v of versionsOf(ctx.data, work)) out.push({ site: `${v.p.name}（${v.label}）`, note: '', url: v.url });
  const ext = externalSpecialPage(work);
  if (ext) out.push({ site: '特集ページ', note: '', url: ext });
  return out;
}

/** サイト・ページそのものの共有テキスト：タイトル／短い説明（あれば）／ページURL */
export function pageShareText(ctx, { title, description } = {}) {
  return [title || ctx.data.site.siteName, description, ctx.abs(ctx.pagePath)].filter(Boolean).join('\n\n');
}

/** 共有アイコン（Lucide「share-2」ISC License をもとにしたインラインSVG） */
const SHARE_SVG = '<svg class="share-svg" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/></g></svg>';

/**
 * シェアボタン（共通）。押すとシェアのウィンドウ（static/assets/js/share.js）を開き、共有テキスト全文または各URLをコピーする。
 * label は読み上げ用の補足（例：作品名）、links は workShareLinks() の結果（URLだけコピーする候補）
 */
export function shareButton(text, { label = '', className = '', links = [] } = {}) {
  const cls = ['share-button', className].filter(Boolean).join(' ');
  return `<button type="button" class="${cls}" data-share-text="${esc(text)}"${links.length ? ` data-share-links="${esc(JSON.stringify(links))}"` : ''}${label ? ` data-share-title="${esc(label)}" aria-label="${esc(label)}をシェア"` : ''}>${SHARE_SVG}<span>シェア</span></button>`;
}

/** 作品のシェアボタン（共有テキスト全文と各URL） */
export function workShareButton(ctx, work, opts = {}) {
  return shareButton(workShareText(ctx, work), { label: `『${work.title}』`, links: workShareLinks(ctx, work), ...opts });
}

/** ページ下部のシェア欄（本編ページ・作品の特集ページ）。作品の共有テキストと各URLを使う */
export function shareSection(ctx, work) {
  return `<div class="share">
  ${workShareButton(ctx, work)}
</div>`;
}

/**
 * 特集ページの「小説を読む」：登録済みの投稿先をすべて表示する（Caita などリンクカードのサイト → その他のサイトのボタン）。
 * 見出しは「小説を読む」1つにまとめ、既存のリンクカード（linkCard）・ボタン（.platform-link）を使う
 */
export function readSection(ctx, work) {
  const { site } = ctx.data;
  const links = work?.links ?? {};
  const cards = [];
  const buttons = [];
  for (const p of site.platforms ?? []) {
    const list = (links[p.id] ?? []).filter((l) => l?.url);
    for (const l of list) (p.display === 'card' ? cards : buttons).push({ p, l });
  }
  if (!cards.length && !buttons.length) return '';
  return `<section class="read-section feature-read" aria-labelledby="feature-read-title">
  <h2 class="section-title" id="feature-read-title">小説を読む</h2>
  ${when(cards.length, () => `<ul class="link-cards">\n${cards.map(({ p, l }) => linkCard(ctx, work, p, l)).join('\n')}\n</ul>`)}
  ${when(buttons.length, () => `<ul class="platform-links">\n${buttons.map(({ p, l }) => `  <li><a class="platform-link" href="${esc(l.url)}" ${EXT_ATTRS}>${platformIcon(ctx, p)}${esc(p.name)}${when(l.label, () => `<span class="platform-link__label">${esc(l.label)}</span>`)}${extIcon()}${EXT_NOTE}</a></li>`).join('\n')}\n</ul>`)}
</section>`;
}

/** YouTube の視聴ページの URL（再生開始時間があれば t=秒 を付ける。それ以外は登録された URL のまま） */
function youtubeWatchUrl(url, start) {
  if (start == null) return url;
  const u = new URL(url);
  u.searchParams.set('t', String(start));
  return u.href;
}

/**
 * 特集ページの YouTube 動画。プライバシー強化モード（youtube-nocookie.com）で埋め込み、自動再生しない。
 * 16:9・最大幅あり・遅延読み込み・全画面表示可。下に「YouTubeで見る」（埋め込みが制限されている動画もここから見られる）
 */
function youtubeItem(ctx, item, sectionTitle) {
  const id = youtubeId(item.url);
  if (!id) return '';
  const start = parseStart(item.start);
  const src = `https://www.youtube-nocookie.com/embed/${id}${start != null ? `?start=${start}` : ''}`;
  const label = item.title || `${sectionTitle}（YouTube動画）`;
  return `<figure class="feature-video">
  <div class="feature-video__frame"><iframe src="${esc(src)}" title="${esc(label)}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
  <figcaption class="feature-video__caption">
    ${when(item.title, () => `<p class="feature-video__title">${esc(item.title)}</p>`)}
    ${when(item.description, () => `<p class="feature-video__desc">${esc(item.description).replace(/\n/g, '<br>')}</p>`)}
    <p class="feature-video__more"><a href="${esc(youtubeWatchUrl(item.url, start))}" ${EXT_ATTRS}>YouTubeで見る${extIcon()}${EXT_NOTE}</a></p>
  </figcaption>
</figure>`;
}

/** 作品PVの見出し（全作品共通。朗読配信など用途の違う動画は feature.sections の見出しのまま） */
export const PV_HEADING = '作品PV';

/**
 * 作品PVのセクション（特集ページ・『人魚と姫』本編ページで共通）。作品の pvs を、特集ページの動画と同じ埋め込み（youtubeItem）で順に並べる。
 * 投稿先へのリンク（小説を読む）の後に置く。未登録なら見出しごと出力しない。
 */
export function pvSection(ctx, work) {
  const items = pvsOf(work).map((v) => youtubeItem(ctx, v, PV_HEADING)).filter(Boolean);
  if (!items.length) return '';
  return `<section class="feature-section pv-section" aria-labelledby="pv-title">
  <h2 class="section-title" id="pv-title">${PV_HEADING}</h2>
  ${items.join('\n  ')}
</section>`;
}

const platformOf = (ctx, id) => (id ? (ctx.data.site.platforms ?? []).find((x) => x.id === id) : null) ?? null;

/**
 * 特集ページの外部コンテンツ（朗読配信・外部の関連作品など）。投稿先と同じリンクカード（.link-card）で表示する。
 * 画像は登録した時だけ（imageShape：portrait＝表紙と同じ 3:4、wide＝配信・動画のサムネイル 16:9）。画像がなければ文字だけ（空白を作らない）。
 * 下段はサイトのアイコンと、action（「Caitaで聴く」など。なければサイト名）
 */
function externalItem(ctx, item) {
  const p = platformOf(ctx, item.platform);
  const footer = item.action || item.siteName || p?.name || '';
  const wide = item.imageShape === 'wide';
  const thumb = item.image
    ? `<div class="link-card__thumb${wide ? ' link-card__thumb--wide' : ''}"><div class="link-card__placeholder">${img(ctx, { src: item.image, alt: item.imageAlt || '', ...(wide ? { width: 128, height: 72 } : { width: 88, height: 117 }) })}</div></div>`
    : '';
  return `  <li><a class="link-card" href="${esc(item.url)}" ${EXT_ATTRS}>
    ${thumb}
    <div class="link-card__body">
      <span class="link-card__title">${esc(item.title)}</span>
      ${when(item.description, () => `<span class="link-card__note">${esc(item.description)}</span>`)}
      <span class="link-card__footer">
        <span class="link-card__site">${p ? platformIcon(ctx, p) : ''}${esc(footer)}</span>
        <span class="link-card__ext">${EXT_SVG}</span>
      </span>
    </div>${EXT_NOTE}
  </a></li>`;
}

/** 特集ページの別バージョン（作品の versions）。通常版の投稿先と同じリンクカード（表紙は省略時は作品の表紙。説明文は任意） */
function versionItem(ctx, work, item) {
  const v = versionsOf(ctx.data, work).find((x) => x.label === item.label);
  if (!v) return '';
  return linkCard(ctx, work, v.p, { url: v.url, displayTitle: v.title, image: v.cover, note: v.description || undefined });
}

/**
 * 特集ページの関連コンテンツ（見出しごと。見出し・中身の順は作者指定のまま。中身のない見出しは出さない）。
 * 登録済みの作品は共通の作品カード（workCard）で表示し、続けて並んだ作品はまとめて1つの一覧（PC 2列）にする。
 * 作品カードは作品データから作るだけで、関連作品の特集ページの中身は展開しない（相互参照しても繰り返さない）。
 */
export function featureContent(ctx, work, sections) {
  return sections.map((sec, si) => {
    // 続けて並んだ同じ形のものは1つの一覧にまとめる（作品カード／リンクカード（外部コンテンツ・別バージョン）。動画は1本ずつ全幅）
    const kind = (t) => (t === 'external' || t === 'version' ? 'cards' : t === 'spinoffs' ? 'work' : t);
    const runs = [];
    for (const it of sec.items) {
      const last = runs[runs.length - 1];
      if (last && last.type === kind(it.type) && it.type !== 'youtube') last.items.push(it);
      else runs.push({ type: kind(it.type), items: [it] });
    }
    const body = runs.map((r) => {
      // 作品カード：work（作品ID）と spinoffs（この作品の spinoffs に登録したスピンオフをその順で）。同じ作品は1回だけ
      if (r.type === 'work') {
        const list = r.items.flatMap((it) => (it.type === 'spinoffs' ? spinoffsOf(ctx.data, work) : [ctx.data.workMap.get(it.workId)])).filter(Boolean);
        return workList(ctx, list.filter((w, i) => list.indexOf(w) === i), { headingLevel: 3, showCategory: true });
      }
      if (r.type === 'cards') {
        const cards = r.items.map((it) => (it.type === 'version' ? versionItem(ctx, work, it) : externalItem(ctx, it))).filter(Boolean);
        return cards.length ? `<ul class="link-cards">\n${cards.join('\n')}\n</ul>` : '';
      }
      return youtubeItem(ctx, r.items[0], sec.title);
    }).filter(Boolean).join('\n');
    if (!body) return '';
    return `<section class="feature-section" aria-labelledby="feature-sec-${si}">
  <h2 class="section-title" id="feature-sec-${si}">${esc(sec.title)}</h2>
  ${body}
</section>`;
  }).join('\n');
}
