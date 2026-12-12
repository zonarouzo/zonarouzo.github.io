// 共通部品（ヘッダー・フッター・作品カード・リンクカードなど）
// すべてのページはここの部品を組み合わせて生成する。
import { workPath, workListTagNames, TAG_CATEGORIES } from './data.mjs';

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

function resized(src, w) {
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
    <nav class="main-nav" aria-label="メインナビゲーション">
      <ul>
${NAV.map((n) => `        <li><a href="${ctx.url(n.path)}"${navAttrs(ctx, n.path, n.key, section)}>${esc(n.label)}</a></li>`).join('\n')}
      </ul>
    </nav>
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

/** ページ全体のHTML（head の OGP タグは静的に出力する） */
export function layout(ctx, { title, description, ogImage, ogType = 'website', section, mainClass = '', body, noindex = false, baseHref }) {
  const { site } = ctx.data;
  const fullTitle = title ? `${title} | ${site.siteName}` : site.siteName;
  const desc = description || site.description || '';
  const image = ctx.abs(ogImage || site.ogImage || '');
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
<meta name="twitter:card" content="summary_large_image">
${site.xAccount ? `<meta name="twitter:site" content="${esc(site.xAccount)}">\n` : ''}<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="${ctx.url('favicon.png')}" sizes="48x48" type="image/png">
<link rel="icon" href="${ctx.url('images/site/icon-192.png')}" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="${ctx.url('apple-touch-icon.png')}">
<link rel="stylesheet" href="${ctx.url('assets/css/style.css')}">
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
export function cover(ctx, work, { lazy = true, width = 240 } = {}) {
  const variant = work.series === 'mermaid' ? ' cover-placeholder--mermaid' : '';
  if (work.cover) {
    // 読み込み中・読み込み失敗時は背後のタイトル入りプレースホルダーが見える
    return `<div class="cover cover-frame cover-placeholder${variant}"><span aria-hidden="true">${esc(work.title)}</span>${img(ctx, {
      src: work.cover, alt: work.coverAlt || `『${work.title}』表紙`, width, height: Math.round((width * 4) / 3), eager: !lazy,
    })}</div>`;
  }
  return `<div class="cover cover-placeholder${variant}" role="img" aria-label="『${esc(work.title)}』（表紙画像未登録）"><span>${esc(work.title)}</span></div>`;
}

/**
 * タグ一覧（表示のみ。クリック不可）。配色は data/tags.json の分類で決まり、どのページでも同じ。
 * 未分類のタグは共通色（tag--other）で表示する。
 */
export function tagChips(ctx, names, { className = '' } = {}) {
  if (!names?.length) return '';
  const cls = ['tag-list', className].filter(Boolean).join(' ');
  return `<ul class="${cls}" aria-label="タグ">${names
    .map((t) => {
      const cat = ctx.data.tagMap?.get(t);
      return `<li class="tag tag--${TAG_CATEGORIES.includes(cat) ? cat : 'other'}">${esc(t)}</li>`;
    })
    .join('')}</ul>`;
}

/** リスト形式の作品カード（スピンオフ・その他の小説・関連作品で共通） */
export function workCard(ctx, work, { headingLevel = 3 } = {}) {
  const href = ctx.url(workPath(work));
  const h = `h${headingLevel}`;
  return `<li class="work-card">
  <div class="work-card__cover">${cover(ctx, work, { width: 96 })}</div>
  <div class="work-card__body">
    <${h} class="work-card__title"><a href="${href}">${esc(work.title)}</a></${h}>
    ${when(work.tagline, () => `<p class="work-card__tagline">${esc(work.tagline)}</p>`)}
    ${tagChips(ctx, workListTagNames(work))}
  </div>
</li>`;
}

export function workList(ctx, works, opts) {
  if (!works.length) return '';
  return `<ul class="work-list">\n${works.map((w) => workCard(ctx, w, opts)).join('\n')}\n</ul>`;
}

/** グループ分けされた作品一覧。title のないグループは見出しなしで表示 */
export function groupedWorks(ctx, groups, { toc = false } = {}) {
  const { workMap } = ctx.data;
  const resolved = groups
    .map((g) => ({ ...g, items: (g.works ?? []).map((id) => workMap.get(id)).filter(Boolean) }))
    .filter((g) => g.items.length);
  const titled = resolved.filter((g) => g.title);
  const tocHtml = toc && titled.length
    ? `<nav class="group-toc" aria-label="グループ目次">
  <p class="group-toc__label">目次</p>
  <ul>
${titled.map((g) => `    <li><a href="#${esc(g.id)}">${esc(g.title)}<span class="group-toc__count">${g.items.length}</span></a></li>`).join('\n')}
  </ul>
</nav>`
    : '';
  const body = resolved
    .map((g) => `<section class="work-group"${g.title ? ` id="${esc(g.id)}" aria-labelledby="${esc(g.id)}-title"` : ''}>
${when(g.title, () => `<h2 class="work-group__title" id="${esc(g.id)}-title">${esc(g.title)}</h2>`)}
${when(g.description, () => `<p class="work-group__desc">${esc(g.description)}</p>`)}
${workList(ctx, g.items, { headingLevel: g.title ? 3 : 2 })}
</section>`)
    .join('\n');
  return tocHtml + '\n' + (body || '<p class="empty-note">現在掲載している作品はありません。</p>');
}

/** トップページ用のギャラリー（表紙中心） */
export function gallery(ctx, works, { className = '' } = {}) {
  if (!works.length) return '';
  return `<ul class="gallery${className ? ` ${className}` : ''}">
${works
  .map((w) => `  <li class="gallery__item">
    <a href="${ctx.url(workPath(w))}">
      <div class="gallery__cover">${cover(ctx, w, { width: 240 })}</div>
      <p class="gallery__title">${esc(w.title)}</p>
      ${when(w.tagline, () => `<p class="gallery__tagline">${esc(w.tagline)}</p>`)}
    </a>
  </li>`)
  .join('\n')}
</ul>`;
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
  .flatMap(({ p, list }) => list.map((l) => `  <li><a class="platform-link" href="${esc(l.url)}" target="_blank" rel="noopener">${platformIcon(ctx, p)}${esc(p.name)}${when(l.label, () => `<span class="platform-link__label">${esc(l.label)}</span>`)}<span class="ext-icon" aria-hidden="true">↗</span>${EXT_NOTE}</a></li>`))
  .join('\n')}
</ul>
</section>\n`;
  }
  return html;
}

/** 外部リンクアイコン（SVG） */
const EXT_SVG = '<svg class="ext-svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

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
 * mermaid.json の mainVisualPosition: { large, compact, mobile, home }
 */
export function visualPositionStyle(ctx) {
  const pos = ctx.data.mermaid.mainVisualPosition ?? {};
  const vars = { large: '--mv-pos', compact: '--mv-pos-compact', mobile: '--mv-pos-sp', home: '--mv-pos-home' };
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
<nav class="sub-nav" aria-label="『${esc(mermaid.title)}』メニュー">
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
 * 小説投稿サイトの作者ページへのリンク集（トップページ・About で共通）。
 * site.json の author.accounts の順に表示し、URL未登録のサイトは出力しない。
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

/** X 共有ボタン（JavaScript不要のインテントリンク） */
export function shareX(ctx, text) {
  const u = new URL('https://x.com/intent/tweet');
  u.searchParams.set('text', text);
  u.searchParams.set('url', ctx.abs(ctx.pagePath));
  return `<div class="share">
  <a class="share-x" href="${esc(u.href)}" target="_blank" rel="noopener"><span aria-hidden="true">𝕏</span> でシェア${EXT_NOTE}</a>
</div>`;
}

