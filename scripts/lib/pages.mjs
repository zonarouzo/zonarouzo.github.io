// 各ページの組み立て。戻り値は { path, html }。
import { workPath, workTagNames, searchOrder, TAG_CATEGORIES } from './data.mjs';
import {
  esc, paragraphs, when, makeCtx, layout, cover, tagChips, workList, workCard,
  groupedWorks, gallery, platformLinks, platformIcon, mermaidHero, shareSection, workShareText, heroCatch, seriesLogo, visualPositionStyle, img, authorIcon, accountLinks,
} from './components.mjs';

const resolveIds = (data, ids) => (ids ?? []).map((id) => data.workMap.get(id)).filter(Boolean);

export function homePage(data) {
  const ctx = makeCtx(data, '');
  const { site, mermaid, layout: lay } = data;
  const author = site.author ?? {};
  // トップページ「その他の小説」のピックアップ：layout.json の homePickups（作者が指定した順。自動選出しない）
  const pickups = resolveIds(data, lay.homePickups);
  const seriesLogoHtml = seriesLogo(ctx);
  const xLink = author.x
    ? `<a class="author-profile__x" href="${esc(author.x)}" target="_blank" rel="noopener">X（旧Twitter）<span class="visually-hidden">（外部サイトが新しいタブで開きます）</span></a>`
    : '';
  const accounts = accountLinks(ctx);

  const body = `<section class="author-profile" aria-labelledby="author-name">
  ${authorIcon(ctx, { size: 72, eager: true })}
  <h1 class="author-profile__name" id="author-name">${esc(site.authorName)}</h1>
  ${when(author.intro, () => `<p class="author-profile__intro">${esc(author.intro)}</p>`)}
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
  ${pickups.length ? gallery(ctx, pickups, { className: 'gallery--pickup' }) : `<p class="home-other__lead">『${esc(mermaid.title)}』とは別の、中編・短編小説を紹介しています。</p>`}
  <p class="button-row home-other__more"><a class="button" href="${ctx.url('novels/')}">その他の小説をすべて見る</a></p>
</section>`;

  return {
    path: '',
    html: layout(ctx, { section: 'home', mainClass: 'page-home', body, description: author.intro || site.description }),
  };
}

export function mermaidMainPage(data) {
  const ctx = makeCtx(data, 'mermaid/');
  const { mermaid } = data;
  const main = data.workMap.get(mermaid.mainWorkId);
  // スピンオフ一覧に掲載されている作品数（複数グループに掲載されていても1作品として数える）
  const spinoffIds = new Set(
    (data.layout.spinoffGroups ?? []).flatMap((g) => g.works ?? []).filter((id) => data.workMap.has(id)),
  );
  const spinoffCount = spinoffIds.size;

  const body = `${mermaidHero(ctx, { large: true, current: 'main', headingIsTitle: true })}
<div class="container container--narrow">
  ${when(data.mermaid.mainVisual && data.mermaid.catchcopy, () => `<p class="series-catch">${esc(heroCatch(data.mermaid))}</p>`)}
  ${tagChips(ctx, workTagNames(main), { className: 'series-tags' })}
  ${when(main?.spoilerWarning, () => `<div class="notice notice--warning"><p class="notice__title">ネタバレについて</p><p>${esc(main.spoilerWarning)}</p></div>`)}
  ${when(main?.synopsis, () => `<section class="prose-section">
    <h2 class="section-title">あらすじ</h2>
    <div class="prose">${paragraphs(main.synopsis)}</div>
  </section>`)}
  ${platformLinks(ctx, main, main?.links)}
  <section class="guide-card-section" aria-labelledby="guide-spinoff-title">
    <a class="guide-card" href="${ctx.url('mermaid/spinoffs/')}">
      <span class="guide-card__text">
        <span class="guide-card__title" id="guide-spinoff-title">スピンオフ作品</span>
        ${when(mermaid.spinoffCardText, () => `<span class="guide-card__desc">${esc(mermaid.spinoffCardText)}</span>`)}
      </span>
      <span class="guide-card__more">${spinoffCount ? `${spinoffCount}作品を見る` : '一覧を見る'}<span class="guide-card__arrow" aria-hidden="true">›</span></span>
    </a>
  </section>
  ${when(main, () => shareSection(workShareText(ctx, main)))}
</div>`;

  return {
    path: 'mermaid/',
    html: layout(ctx, {
      title: mermaid.title,
      description: mermaid.description || main?.tagline,
      ogImage: mermaid.ogImage || main?.ogImage,
      section: 'mermaid',
      mainClass: 'theme-mermaid page-mermaid',
      body,
    }),
  };
}

export function spinoffsPage(data) {
  const ctx = makeCtx(data, 'mermaid/spinoffs/');
  const { mermaid } = data;
  const body = `${mermaidHero(ctx, { current: 'spinoffs' })}
<div class="container">
  <header class="page-header">
    <h1 class="page-title">スピンオフ</h1>
    ${when(mermaid.spinoffIntro, () => `<p class="page-lead">${esc(mermaid.spinoffIntro)}</p>`)}
  </header>
  ${groupedWorks(ctx, data.layout.spinoffGroups ?? [], { toc: true })}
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
  ${groupedWorks(ctx, data.layout.otherNovelGroups ?? [], { toc: true })}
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
        ${when(author.x, () => `<p class="profile__x"><a href="${esc(author.x)}" target="_blank" rel="noopener">X（旧Twitter）<span class="ext-icon" aria-hidden="true">↗</span><span class="visually-hidden">（外部サイトが新しいタブで開きます）</span></a></p>`)}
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

export function workPage(data, work) {
  const path = workPath(work);
  const ctx = makeCtx(data, path);
  const { mermaid } = data;
  const isSeries = work.series === 'mermaid';
  const related = resolveIds(data, work.related).filter((w) => w.id !== work.id);
  const back = work.category === 'spinoff'
    ? { href: 'mermaid/spinoffs/', label: 'スピンオフ一覧へ戻る' }
    : { href: 'novels/', label: 'その他の小説一覧へ戻る' };

  const hasReadInfo = work.readingGuide || typeof work.readableWithoutMain === 'boolean';
  const seriesBox = isSeries
    ? `<aside class="notice notice--series" aria-label="シリーズ情報">
    <p class="notice__title">『${esc(mermaid.title)}』シリーズのスピンオフ作品です</p>
    ${when(hasReadInfo, () => `<dl class="read-info">
      ${when(typeof work.readableWithoutMain === 'boolean', () => `<div><dt>本編との関係</dt><dd>${work.readableWithoutMain ? '本編未読でもお楽しみいただけます。' : '本編を読んでからの閲覧をおすすめします。'}</dd></div>`)}
      ${when(work.readingGuide, () => `<div><dt>読了推奨</dt><dd>${esc(work.readingGuide)}</dd></div>`)}
    </dl>`)}
    <p><a href="${ctx.url('mermaid/')}">『${esc(mermaid.title)}』本編ページへ</a></p>
  </aside>`
    : '';

  const body = `${when(isSeries, () => mermaidHero(ctx, { current: 'spinoffs' }))}
<div class="container container--narrow">
  <article class="work-detail">
    <header class="work-detail__header">
      <div class="work-detail__cover">${cover(ctx, work, { lazy: false, width: 260 })}</div>
      <div class="work-detail__heading">
        ${when(isSeries, () => `<p class="work-detail__series">『${esc(mermaid.title)}』スピンオフ</p>`)}
        <h1 class="work-detail__title">${esc(work.title)}</h1>
        ${when(work.tagline, () => `<p class="work-detail__tagline">${esc(work.tagline)}</p>`)}
        ${tagChips(ctx, workTagNames(work))}
      </div>
    </header>
    ${seriesBox}
    ${when(work.spoilerWarning, () => `<div class="notice notice--warning"><p class="notice__title">ネタバレ注意</p><p>${esc(work.spoilerWarning)}</p></div>`)}
    ${when(work.synopsis, () => `<section class="prose-section">
      <h2 class="section-title">あらすじ</h2>
      <div class="prose">${paragraphs(work.synopsis)}</div>
    </section>`)}
    ${platformLinks(ctx, work, work.links)}
    ${shareSection(workShareText(ctx, work))}
    ${when(related.length, () => `<section class="related">
      <h2 class="section-title">関連作品</h2>
      ${workList(ctx, related)}
    </section>`)}
  </article>
  <p class="back-link"><a href="${ctx.url(back.href)}">← ${esc(back.label)}</a></p>
</div>`;

  return {
    path,
    html: layout(ctx, {
      title: work.title,
      description: work.description || work.tagline,
      ogImage: work.ogImage || work.cover,
      ogType: 'article',
      section: isSeries ? 'mermaid' : 'novels',
      mainClass: `${isSeries ? 'theme-mermaid ' : ''}page-work`,
      body,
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
 * 作品検索用のデータ（assets/data/search.json）。ビルドのたびに管理データから自動生成する（手動管理しない）。
 * - works: 作者指定の掲載順（searchOrder）・作品単位で重複なし。html は一覧と同じ共通作品カード
 *   （サイトのルートを基準にした相対パスで出力し、search.js が読み込み時にページの位置に合わせて解決する）
 * - tags: 検索候補の並び順（data/tags.json の順 → 未分類は作品での初出順）と配色カテゴリ
 */
export function searchData(data) {
  const ctx = makeCtx(data, '');
  const works = searchOrder(data);
  const used = [];
  for (const w of works) for (const t of workTagNames(w)) if (!used.includes(t)) used.push(t);
  const classified = [...data.tagMap.keys()].filter((t) => used.includes(t));
  const tags = [...classified, ...used.filter((t) => !data.tagMap.has(t))].map((name) => {
    const c = data.tagMap.get(name);
    return { name, category: TAG_CATEGORIES.includes(c) ? c : 'other' };
  });
  return {
    path: 'assets/data/search.json',
    json: JSON.stringify({
      tags,
      works: works.map((w) => ({
        id: w.id,
        title: w.title,
        scope: w.series === 'mermaid' ? 'mermaid' : 'other',
        tags: workTagNames(w),
        html: workCard(ctx, w, { showCategory: true }),
      })),
    }),
  };
}
