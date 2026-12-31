// 各ページの組み立て。戻り値は { path, html }。
import { workPath, workTagNames, searchOrder, TAG_CATEGORIES, orderWorks, orderRevision, listing, isAwarded, featureSections } from './data.mjs';
import { normalizeOrder } from '../../static/assets/js/order-core.mjs';
import {
  esc, paragraphs, when, makeCtx, layout, workOgImage, cover, tagChips, workList, workCard,
  groupTabs, awardList, medalIcon, extIcon, seriesSubNav, readSection, featureContent, pvSection, categoryLabel, resized, platformLinks, platformIcon, mermaidHero, shareSection, workShareText, heroCatch, seriesLogo, visualPositionStyle, img, authorIcon, accountLinks,
} from './components.mjs';

const resolveIds = (data, ids) => (ids ?? []).map((id) => data.workMap.get(id)).filter(Boolean);

export function homePage(data) {
  const ctx = makeCtx(data, '');
  const { site, mermaid, layout: lay } = data;
  const author = site.author ?? {};
  // トップページ「その他の小説」のピックアップ：layout.json の homePickups（作者が指定した順。自動選出しない）。
  // 一覧ページと同じ共通の作品カード（workList / workCard）で表示する（トップページ専用のカードは作らない）
  // 「その他の小説」と「スピンオフ」から選べる。スピンオフが含まれる場合は、各カードに分類（「人魚と姫・スピンオフ」など）を添えて区別する
  const pickups = resolveIds(data, lay.homePickups);
  const pickupHasSpinoff = pickups.some((w) => w.category === 'spinoff');
  const seriesLogoHtml = seriesLogo(ctx);
  const xLink = author.x
    ? `<a class="author-profile__x" href="${esc(author.x)}" target="_blank" rel="noopener">X（旧Twitter）${extIcon()}<span class="visually-hidden">（外部サイトが新しいタブで開きます）</span></a>`
    : '';
  const accounts = accountLinks(ctx);
  // 『人魚と姫』本編の作品データ（受賞歴は本編の作品データで管理し、メイン連載カードにも表示する）
  const main = data.workMap.get(mermaid.mainWorkId);

  const body = `<section class="author-profile" aria-labelledby="author-name">
  ${authorIcon(ctx, { size: 72, eager: true })}
  <h1 class="author-profile__name" id="author-name">${esc(site.authorName)}</h1>
  ${when(author.intro, () => `<p class="author-profile__intro">${esc(author.intro).replace(/\n/g, '<br>')}</p>`)}
  ${xLink}
</section>

${when(accounts, () => `<section class="home-accounts" aria-labelledby="accounts-title">
  <h2 class="home-accounts__title" id="accounts-title">小説投稿サイト</h2>
  ${accounts}
</section>`)}

<section class="home-feature theme-mermaid" aria-labelledby="home-feature-title">
  <div class="home-feature__visual${mermaid.mainVisual ? '' : ' series-hero__visual--placeholder'}"${visualPositionStyle(ctx)}>${when(mermaid.mainVisual, () => img(ctx, { src: mermaid.mainVisual, alt: mermaid.mainVisualAlt || '', width: 2000, height: 667 }))}</div>
  <div class="home-feature__body">
    <p class="home-feature__label">メイン連載</p>
    <h2 class="home-feature__title" id="home-feature-title">${seriesLogoHtml}</h2>
    ${when(main, () => awardList(ctx, main, { variant: 'feature' }))}
    ${when(mermaid.catchcopy, () => `<p class="home-feature__catch">${esc(mermaid.catchcopy)}</p>`)}
    ${tagChips(ctx, mermaid.homeTags ?? [], { className: 'home-feature__tags' })}
    <p class="button-row">
      <a class="button button--primary" href="${ctx.url('mermaid/')}">シリーズページへ</a>
      <a class="button" href="${ctx.url('mermaid/spinoffs/')}">スピンオフ一覧</a>
    </p>
  </div>
</section>

<section class="home-section home-other" aria-labelledby="other-title">
  <h2 class="section-title" id="other-title">その他の小説</h2>
  ${pickups.length ? workList(ctx, pickups, { headingLevel: 3, showCategory: pickupHasSpinoff }) : `<p class="home-other__lead">『${esc(mermaid.title)}』とは別の、中編・短編小説を紹介しています。</p>`}
  <p class="button-row home-other__more"><a class="button" href="${ctx.url('novels/')}">その他の小説をすべて見る</a></p>
</section>`;

  return {
    path: '',
    html: layout(ctx, { section: 'home', mainClass: 'page-home', body, description: (author.intro || '').replace(/\s*\n\s*/g, '') || site.description }),
  };
}

export function mermaidMainPage(data) {
  const ctx = makeCtx(data, 'mermaid/');
  ctx.parentPage = data.works.find((w) => w.category === 'main')?.id; // シリーズページ内では親作品（本編）への自己参照リンクを出さない
  const { mermaid } = data;
  const main = data.workMap.get(mermaid.mainWorkId);
  // スピンオフ一覧の作品数（「すべて」の作品数。複数グループに所属していても1作品として数える）
  const spinoffCount = listing(data, 'spinoffGroups').all.length;

  const body = `${mermaidHero(ctx, { large: true, current: 'main', headingIsTitle: true })}
<div class="container container--narrow">
  ${when(data.mermaid.mainVisual && data.mermaid.catchcopy, () => `<p class="series-catch">${esc(heroCatch(data.mermaid))}</p>`)}
  ${when(main, () => awardList(ctx, main, { variant: 'series' }))}
  ${tagChips(ctx, workTagNames(main), { className: 'series-tags' })}
  ${when(main?.spoilerWarning, () => `<div class="notice notice--warning"><p class="notice__title">ネタバレについて</p><p>${esc(main.spoilerWarning)}</p></div>`)}
  ${when(main?.synopsis, () => `<section class="prose-section">
    <h2 class="section-title">あらすじ</h2>
    <div class="prose">${paragraphs(main.synopsis)}</div>
  </section>`)}
  ${platformLinks(ctx, main, main?.links)}
  ${when(main, () => pvSection(ctx, main))}
  <section class="guide-card-section" aria-labelledby="guide-spinoff-title">
    <a class="guide-card" href="${ctx.url('mermaid/spinoffs/')}">
      <span class="guide-card__text">
        <span class="guide-card__title" id="guide-spinoff-title">スピンオフ作品</span>
        ${when(mermaid.spinoffCardText, () => `<span class="guide-card__desc">${esc(mermaid.spinoffCardText)}</span>`)}
      </span>
      <span class="guide-card__more">${spinoffCount ? `${spinoffCount}作品を見る` : '一覧を見る'}<span class="guide-card__arrow" aria-hidden="true">›</span></span>
    </a>
  </section>
  ${when(main, () => shareSection(ctx, main))}
</div>`;

  return {
    path: 'mermaid/',
    html: layout(ctx, {
      title: mermaid.title,
      description: mermaid.description || main?.tagline,
      ogImage: mermaid.ogImage || workOgImage(data, main),
      section: 'mermaid',
      mainClass: 'theme-mermaid page-mermaid',
      body,
    }),
  };
}

export function spinoffsPage(data) {
  const ctx = makeCtx(data, 'mermaid/spinoffs/');
  ctx.parentPage = data.works.find((w) => w.category === 'main')?.id; // シリーズページ内では親作品（本編）への自己参照リンクを出さない
  const { mermaid } = data;
  const body = `${mermaidHero(ctx, { current: 'spinoffs' })}
<div class="container">
  <header class="page-header">
    <h1 class="page-title">スピンオフ作品</h1>
  </header>
  ${groupTabs(ctx, listing(data, 'spinoffGroups'), { label: 'スピンオフのグループ' })}
</div>`;
  return {
    path: 'mermaid/spinoffs/',
    html: layout(ctx, {
      title: `スピンオフ - ${mermaid.title}`,
      description: mermaid.spinoffIntro || mermaid.description,
      ogImage: mermaid.ogImage,
      section: 'mermaid',
      mainClass: 'theme-mermaid page-spinoffs',
      body,
    }),
  };
}

export function timelinePage(data) {
  const ctx = makeCtx(data, 'mermaid/timeline/');
  ctx.parentPage = data.works.find((w) => w.category === 'main')?.id; // シリーズページ内では親作品（本編）への自己参照リンクを出さない
  const { mermaid } = data;
  const body = `${mermaidHero(ctx, { current: 'timeline' })}
<div class="container container--narrow">
  <header class="page-header">
    <h1 class="page-title">年表</h1>
  </header>
  <div class="coming-soon">
    <p class="coming-soon__label">後日公開</p>
    ${when(mermaid.timelineMessage, () => `<p>${esc(mermaid.timelineMessage)}</p>`)}
    <p class="button-row"><a class="button" href="${ctx.url('mermaid/')}">本編ページへ</a></p>
  </div>
</div>`;
  return {
    path: 'mermaid/timeline/',
    html: layout(ctx, {
      title: `年表 - ${mermaid.title}`,
      description: mermaid.timelineMessage,
      ogImage: mermaid.ogImage,
      section: 'mermaid',
      mainClass: 'theme-mermaid page-timeline',
      body,
    }),
  };
}

export function novelsPage(data) {
  const ctx = makeCtx(data, 'novels/');
  const body = `<div class="container">
  <header class="page-header">
    <h1 class="page-title">その他の小説</h1>
  </header>
  ${groupTabs(ctx, listing(data, 'otherNovelGroups'), { label: 'その他の小説のグループ' })}
</div>`;
  return {
    path: 'novels/',
    html: layout(ctx, {
      title: 'その他の小説',
      description: `${data.site.authorName} の中編・短編小説の一覧です。`,
      section: 'novels',
      mainClass: 'page-novels',
      body,
    }),
  };
}

export function aboutPage(data) {
  const ctx = makeCtx(data, 'about/');
  const { site } = data;
  const author = site.author ?? {};
  const accounts = accountLinks(ctx);
  const logo = site.logo
    ? `<img class="about-site__logo" src="${esc(ctx.url(site.logo))}" alt="${esc(site.logoAlt || site.siteName)}" width="1400" height="467">`
    : `<p class="about-site__logo-text">${esc(site.siteName)}</p>`;
  const body = `<div class="container container--narrow">
  <header class="page-header">
    <h1 class="page-title">About</h1>
  </header>
  <section class="prose-section about-author" aria-labelledby="about-author-title">
    <h2 class="section-title" id="about-author-title">作者について</h2>
    <div class="profile">
      ${authorIcon(ctx, { size: 120 })}
      <div class="profile__body">
        <p class="profile__name">${esc(site.authorName)}</p>
        ${when(author.bio, () => `<div class="prose">${paragraphs(author.bio)}</div>`)}
        ${when(author.style, () => `<div class="prose profile__style">${paragraphs(author.style)}</div>`)}
        ${when(author.x, () => `<p class="profile__x"><a href="${esc(author.x)}" target="_blank" rel="noopener">X（旧Twitter）${extIcon()}<span class="visually-hidden">（外部サイトが新しいタブで開きます）</span></a></p>`)}
      </div>
    </div>
  </section>
  ${when(accounts, () => `<section class="prose-section" aria-labelledby="about-accounts-title">
    <h2 class="section-title" id="about-accounts-title">小説投稿サイト</h2>
    ${accounts}
  </section>`)}
  <section class="prose-section about-site" aria-labelledby="about-site-title">
    <h2 class="section-title" id="about-site-title">${esc(site.siteName)}について</h2>
    ${logo}
    ${when(site.catchcopy, () => `<p class="about-site__catch">${esc(site.catchcopy)}</p>`)}
    ${when(site.nameOrigin, () => `<dl class="about-site__origin"><dt>サイト名の由来</dt><dd>${esc(site.nameOrigin)}</dd></dl>`)}
    ${when(site.intro, () => `<div class="prose">${paragraphs(site.intro)}</div>`)}
  </section>
</div>`;
  return {
    path: 'about/',
    html: layout(ctx, {
      title: 'About',
      description: `作家「${site.authorName}」と、${site.siteName}について。`,
      section: 'about',
      mainClass: 'page-about',
      body,
    }),
  };
}

/**
 * 作品ページ（works/{id}/。『人魚と姫』本編以外の全作品に生成。共通テンプレート）。
 * specialPage: true の作品は「特集ページ」として作品カードからリンクし、関連コンテンツ（feature）を表示する。
 * それ以外の作品のページは共有（リンクカード）・検索からの入口で、作品カードのリンク先は変えない（投稿サイトへ直接）。
 * 構成：共通ヘッダー →（『人魚と姫』のスピンオフはサブナビ）→ 一覧への戻りリンク → 作品情報（表紙・所属・受賞歴・タイトル・紹介文・タグ）
 *       → あらすじ（あれば）→ 小説を読む → 関連コンテンツ（feature.sections。作者指定の見出し・順）→ シェア → 共通フッター
 * 配色は所属に応じた既存テーマ（シリーズ作品は main.theme-mermaid、その他の小説は ZOvel 共通）。専用のバナー・背景・ロゴは使わない。
 */
export function workPage(data, work) {
  const path = workPath(work);
  const ctx = makeCtx(data, path);
  const { mermaid } = data;
  const isSeries = work.series === 'mermaid';
  // 親作品のページ内では所属ラベルの親作品名をリンクにしない（シリーズ作品の特集ページは『人魚と姫』の中、それ以外はこの作品自身）
  ctx.parentPage = isSeries ? data.works.find((w) => w.category === 'main' && w.series === work.series)?.id : work.id;
  const related = resolveIds(data, work.related).filter((w) => w.id !== work.id);
  // 所属する一覧への戻りリンク（一覧から来た場合は back-link.js がブラウザの「戻る」と同じ動きにし、グループの選択・スクロール位置を保つ）
  const back = work.category === 'spinoff'
    ? { href: 'mermaid/spinoffs/', label: 'スピンオフ一覧へ' }
    : { href: 'novels/', label: 'その他の小説へ' };
  const hasReadInfo = work.readingGuide || typeof work.readableWithoutMain === 'boolean';
  const sections = featureSections(work);

  const body = `${when(isSeries, () => seriesSubNav(ctx, 'spinoffs'))}
<div class="container container--narrow">
  <p class="feature-back"><a href="${ctx.url(back.href)}" data-back-link>‹ ${esc(back.label)}</a></p>
  <article class="feature">
    <header class="feature-head">
      <div class="feature-head__cover">${cover(ctx, work, { lazy: false, width: 200 })}</div>
      <div class="feature-head__info">
        <p class="feature-head__category">${categoryLabel(ctx, work)}</p>
        ${awardList(ctx, work, { className: 'feature-head__awards' })}
        <h1 class="feature-head__title">${esc(work.title)}</h1>
        ${when(work.tagline, () => `<p class="feature-head__tagline">${esc(work.tagline)}</p>`)}
      </div>
      ${tagChips(ctx, workTagNames(work), { className: 'feature-head__tags' })}
    </header>
    ${when(hasReadInfo, () => `<dl class="read-info notice">
      ${when(typeof work.readableWithoutMain === 'boolean', () => `<div><dt>本編との関係</dt><dd>${work.readableWithoutMain ? '本編未読でもお楽しみいただけます。' : '本編を読んでからの閲覧をおすすめします。'}</dd></div>`)}
      ${when(work.readingGuide, () => `<div><dt>読了推奨</dt><dd>${esc(work.readingGuide)}</dd></div>`)}
    </dl>`)}
    ${when(work.spoilerWarning, () => `<div class="notice notice--warning"><p class="notice__title">ネタバレ注意</p><p>${esc(work.spoilerWarning)}</p></div>`)}
    ${when(work.synopsis, () => `<section class="prose-section">
      <h2 class="section-title">あらすじ</h2>
      <div class="prose">${paragraphs(work.synopsis)}</div>
    </section>`)}
    ${readSection(ctx, work)}
    ${pvSection(ctx, work)}
    ${featureContent(ctx, work, sections)}
    ${when(related.length, () => `<section class="feature-section">
      <h2 class="section-title">関連作品</h2>
      ${workList(ctx, related, { showCategory: true })}
    </section>`)}
    ${shareSection(ctx, work)}
  </article>
</div>`;

  return {
    path,
    html: layout(ctx, {
      title: work.title,
      description: work.description || work.tagline,
      ogImage: workOgImage(data, work),
      ogType: 'article',
      section: isSeries ? 'mermaid' : 'novels',
      mainClass: `${isSeries ? 'theme-mermaid ' : ''}page-work page-feature`,
      body,
      scripts: ['assets/js/back-link.js'],
    }),
  };
}

export function notFoundPage(data) {
  // 404.html はどの階層のURLでも表示されるため <base> で基準パスを固定する
  const ctx = makeCtx(data, '');
  const baseHref = new URL(data.site.siteUrl).pathname;
  const body = `<div class="container container--narrow">
  <header class="page-header">
    <h1 class="page-title">ページが見つかりません</h1>
    <p class="page-lead">お探しのページは移動または削除された可能性があります。</p>
  </header>
  <p class="button-row"><a class="button button--primary" href="./">トップページへ</a></p>
</div>`;
  return { file: '404.html', html: layout(ctx, { title: 'ページが見つかりません', section: '', body, noindex: true, baseHref }) };
}

/**
 * 作品検索ページ（search/）。ヘッダーの虫眼鏡と、作品のタグ（search/?tag=タグ名）から開く。
 * - 条件欄（タイトル・検索対象・タグ）と、全公開作品の共通作品カード（作者指定の掲載順 searchOrder・作品単位で重複なし）を出力する。
 *   絞り込み・URL の更新は static/assets/js/search.js（条件に合わない作品を非表示にするだけで、並べ替えない）。
 * - 検索用データ（各作品のタイトル・検索対象・タグ、タグの候補と配色の分類）はページ内の JSON に埋め込む（ビルドのたびに自動生成）。
 * - URL の条件：q（タイトル）・scope（mermaid／other。省略時はすべて）・tag（複数可）。詳細は docs/architecture.md の「作品検索」
 */
export function searchPage(data) {
  const ctx = makeCtx(data, 'search/');
  const works = searchOrder(data);
  const used = [];
  for (const w of works) for (const t of workTagNames(w)) if (!used.includes(t)) used.push(t);
  const classified = [...data.tagMap.keys()].filter((t) => used.includes(t));
  const tags = [...classified, ...used.filter((t) => !data.tagMap.has(t))].map((name) => {
    const c = data.tagMap.get(name);
    return { name, category: TAG_CATEGORIES.includes(c) ? c : 'other' };
  });
  const json = JSON.stringify({
    tags,
    works: works.map((w) => ({ id: w.id, title: w.title, scope: w.series === 'mermaid' ? 'mermaid' : 'other', tags: workTagNames(w), awarded: isAwarded(w) })),
  }).replace(/</g, '\\u003c');
  const scopes = [['all', 'すべて'], ['mermaid', '人魚と姫'], ['other', 'その他の小説']];
  const body = `<div class="container">
  <header class="page-header">
    <h1 class="page-title">作品を探す</h1>
  </header>
  <form class="search-form" role="search" aria-label="作品検索" data-search-form>
    <div class="search__field">${SEARCH_ICON}
      <input type="search" class="search__input" name="q" placeholder="小説のタイトルを入力" aria-label="小説のタイトルで検索" autocomplete="off" enterkeyhint="search" data-search-q>
      <button type="button" class="search__input-clear" aria-label="入力を消す" hidden data-search-clear-q><span aria-hidden="true">×</span></button>
    </div>
    <div class="search__row search__scope-row">
      <p class="search__label" id="search-scope-label">検索対象</p>
      <div class="search__scopes" role="group" aria-labelledby="search-scope-label">
${scopes.map(([k, v]) => `        <button type="button" class="search__scope" data-scope="${k}" aria-pressed="${k === 'all'}">${v}</button>`).join('\n')}
      </div>
    </div>
    <div class="search__row search__tagbox">
      <button type="button" class="search__tags-toggle" aria-expanded="false" aria-controls="search-tag-panel" data-search-toggle><span>タグで絞り込む<span class="search__tags-count" data-search-tag-count hidden></span></span><span class="search__chev" aria-hidden="true"></span></button>
      <div class="search__tag-panel" id="search-tag-panel" hidden data-search-panel></div>
      <div class="search__selected" hidden data-search-selected><span class="search__selected-label" id="search-selected-label">選択中：</span><ul class="search__chips" aria-labelledby="search-selected-label" data-search-chips></ul></div>
    </div>
    ${when(works.some(isAwarded), () => `<div class="search__row search__award-row">
      <label class="search__award"><input type="checkbox" class="search__award-input" name="awarded" value="1" data-search-awarded>${medalIcon('search__award-icon')}<span>受賞作品</span></label>
    </div>`)}
    <p class="search__notice" role="status" hidden data-search-notice></p>
  </form>
  <div class="search__status">
    <p class="search__count" role="status" aria-live="polite" data-search-count>全${works.length}作品</p>
    <button type="button" class="search__reset" data-search-reset>条件をクリア</button>
  </div>
  <div class="search__message" hidden data-search-message><p>該当する作品はありません。</p><p>検索条件を変更してください。</p><button type="button" class="search__reset-inline" data-search-reset>条件をクリア</button></div>
  <ul class="work-list search__results" data-search-results>
${works.map((w) => workCard(ctx, w, { showCategory: true })).join('\n')}
  </ul>
  <script type="application/json" data-search-data>${json}</script>
</div>`;
  return {
    path: 'search/',
    html: layout(ctx, {
      title: '作品を探す',
      description: `${data.site.authorName} の小説を、タイトル・シリーズ・タグで探せます。`,
      section: 'search',
      mainClass: 'page-search',
      body,
      scripts: ['assets/js/search.js'],
    }),
  };
}

const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></g></svg>';

/**
 * 掲載順マネージャーの「コピー」タブのタグ一覧。data/tags.json の order（作品へのタグの登録順に合わせたグループと順番）のとおりに並べる。
 * order にないタグ（登録済み・作品で使用中）は末尾の「その他」。色は配色カテゴリ（category）。
 */
function tagListOf(data) {
  const catOf = (name) => {
    const c = data.tagMap.get(name);
    return TAG_CATEGORIES.includes(c) ? c : 'other';
  };
  const list = [];
  const known = new Set();
  for (const g of data.tagOrder ?? []) {
    for (const name of Array.isArray(g?.tags) ? g.tags : []) {
      if (typeof name !== 'string' || known.has(name)) continue;
      known.add(name);
      list.push({ name, category: catOf(name), group: String(g.label ?? '') });
    }
  }
  const rest = [...data.tagMap.keys()];
  for (const w of data.works) rest.push(...(w.tags ?? []));
  for (const name of rest) if (!known.has(name)) { known.add(name); list.push({ name, category: catOf(name), group: 'その他' }); }
  return list;
}

export function orderData(data) {
  const works = orderWorks(data).map((w) => ({
    id: w.id,
    title: w.title,
    category: w.category,
    // 表紙：外部画像は縮小版（取得できるホストのみ）、サイト内の画像はルートからの相対パス
    thumb: w.cover ? resized(w.cover, 96) || w.cover : '',
  }));
  return {
    path: 'assets/data/order.json',
    json: JSON.stringify({
      revision: orderRevision(data), generatedAt: new Date().toISOString(), works, layout: normalizeOrder(data.layout),
      // 「作品ID」タブ用：全作品（『人魚と姫』本編を含む）の ID・タイトル・分類。並びはサイトの掲載順（searchOrder）
      // あわせて、GitHub Actions「作品情報を修正」で変更できる項目の現在の内容（公開済みの情報のみ）を含める
      idList: searchOrder(data).map((w) => ({
        id: w.id, title: w.title, category: w.category,
        tagline: w.tagline ?? '', tags: w.tags ?? [], cover: w.cover ?? '', mainPlatform: w.mainPlatform ?? '',
        links: Object.fromEntries((data.site.platforms ?? []).filter((p) => w.links?.[p.id]?.length)
          .map((p) => [p.id, w.links[p.id].map((l) => ({ url: l.url, ...(l.label ? { label: l.label } : {}) }))])),
      })),
      // 「コピー」タブ用：登録済みのタグ（data/tags.json の順。作品に付いていて未分類のタグは末尾）と配色の分類
      tagList: tagListOf(data),
      // 「作品ID」タブの投稿サイト名（表示順は site.json の platforms の順＝Actions の入力欄の順）
      platforms: (data.site.platforms ?? []).map((p) => ({ id: p.id, name: p.name })),
    }),
  };
}

/**
 * ZOvel 掲載順マネージャー（tools/order-editor/）。
 * 作者が掲載順・グループ構成を編集して JSON を出力するための管理ツール。公開サイトへは一切書き込まない。
 * - 共通ヘッダー・ナビ・フッターは使わず、専用の簡潔なヘッダーにする。ナビ・フッター・サイトマップには載せない。noindex。
 * - URL を知っていれば誰でも開けるページなので、認証情報やトークンは扱わない（編集内容は利用者のブラウザ内だけ）。
 * - 画面は static/assets/js/order-editor.js が組み立てる。
 */
export function orderEditorPage(data) {
  const ctx = makeCtx(data, 'tools/order-editor/');
  const { site } = data;
  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>掲載順マネージャー | ${esc(site.siteName)}</title>
<link rel="icon" href="${ctx.url('favicon.png')}" sizes="48x48" type="image/png">
<link rel="stylesheet" href="${ctx.url('assets/css/style.css')}">
<link rel="stylesheet" href="${ctx.url('assets/css/order-editor.css')}">
<script type="module" src="${ctx.url('assets/js/order-editor.js')}"></script>
</head>
<body class="oe-body">
<header class="oe-header">
  <div class="oe-header__inner">
    <p class="oe-header__title">${esc(site.siteName)} 掲載順マネージャー</p>
    <a class="oe-header__back" href="${ctx.url('')}">サイトへ戻る</a>
  </div>
</header>
<main id="oe-app" class="oe-main" data-root="${ctx.url('')}">
  <details class="oe-help">
    <summary>このツールについて・使い方</summary>
    <div class="oe-help__body">
      <p><strong>この画面での操作だけでは、公開サイトは変わりません。</strong>編集内容はこの端末のブラウザ内にだけ保存されます。</p>
      <ol>
        <li>作品の左の <span class="oe-help__grip" aria-hidden="true">⠿</span> をつかんで、上下にドラッグして並べ替えます（グループの見出しの <span class="oe-help__grip" aria-hidden="true">⠿</span> でグループ＝タブの順番を変更）。「すべて」の並び順と、各グループ内の並び順は別々に決められます。</li>
        <li>作品の行をクリックして選択すると、キーボードの ↑↓ で1つずつ移動できます（Home・End で先頭・末尾、Esc で選択解除）。</li>
        <li>「すべて」の作品をグループへドラッグすると、そのグループに追加されます（「すべて」からは外れません）。グループから別のグループへドラッグすると「移動」になります。同じ作品を複数のグループに入れるときは、作品の「⋯」→「別のグループにも追加」か、グループの「＋ 作品を追加」を使います。</li>
        <li>どの通常グループにも入っていない作品は、自動で「その他」に表示されます。</li>
        <li>編集が終わったら、下の「JSON出力」でファイルを保存するかコピーして、Claude Code に渡してください。内容を確認したうえで公開サイトに反映されます。</li>
      </ol>
      <p>このページはURLを知っていれば誰でも開けますが、ここでの操作が公開サイトに影響することはありません。</p>
    </div>
  </details>
  <div class="oe-status" data-oe-status>
    <p class="oe-status__main" data-oe-status-main>公開中の掲載順を読み込んでいます…</p>
    <p class="oe-status__sub" data-oe-status-sub></p>
  </div>
  <div class="oe-tabs" role="tablist" aria-label="編集する一覧">
    <button type="button" role="tab" id="oe-tab-top" aria-controls="oe-panel" data-oe-tab="top">トップ</button>
    <button type="button" role="tab" id="oe-tab-spinoffGroups" aria-controls="oe-panel" data-oe-tab="spinoffGroups">スピンオフ</button>
    <button type="button" role="tab" id="oe-tab-otherNovelGroups" aria-controls="oe-panel" data-oe-tab="otherNovelGroups">その他の小説</button>
    <button type="button" role="tab" id="oe-tab-ids" aria-controls="oe-panel" data-oe-tab="ids">作品ID</button>
    <button type="button" role="tab" id="oe-tab-copy" aria-controls="oe-panel" data-oe-tab="copy">コピー</button>
  </div>
  <section class="oe-panel" id="oe-panel" role="tabpanel" data-oe-panel></section>
  <noscript><p class="oe-noscript">このツールを使うには JavaScript を有効にしてください。</p></noscript>
</main>
<nav class="oe-toolbar" aria-label="編集の操作">
  <div class="oe-toolbar__inner">
    <button type="button" class="oe-tool" data-oe-cmd="undo" disabled><span class="oe-tool__icon" aria-hidden="true">↶</span><span class="oe-tool__label">取り消し</span></button>
    <button type="button" class="oe-tool" data-oe-cmd="redo" disabled><span class="oe-tool__icon" aria-hidden="true">↷</span><span class="oe-tool__label">やり直し</span></button>
    <button type="button" class="oe-tool" data-oe-cmd="reset" disabled><span class="oe-tool__icon" aria-hidden="true">⟲</span><span class="oe-tool__label">リセット</span></button>
    <button type="button" class="oe-tool" data-oe-cmd="import" disabled><span class="oe-tool__icon" aria-hidden="true">⇩</span><span class="oe-tool__label">JSON読込</span></button>
    <button type="button" class="oe-tool oe-tool--primary" data-oe-cmd="export" disabled><span class="oe-tool__icon" aria-hidden="true">⇧</span><span class="oe-tool__label">JSON出力</span></button>
  </div>
</nav>
<div class="oe-toast" role="status" aria-live="polite" data-oe-toast></div>
</body>
</html>
`;
  return { path: 'tools/order-editor/', html };
}
