// 各ページの組み立て。戻り値は { path, html }。
import { workPath, workTagNames } from './data.mjs';
import {
  esc, paragraphs, when, makeCtx, layout, cover, tagChips, workList,
  groupedWorks, gallery, platformLinks, platformIcon, mermaidHero, shareX, heroCatch, seriesLogo, visualPositionStyle, img,
} from './components.mjs';

const resolveIds = (data, ids) => (ids ?? []).map((id) => data.workMap.get(id)).filter(Boolean);

export function homePage(data) {
  const ctx = makeCtx(data, '');
  const { site, mermaid, layout: lay } = data;
  const main = data.workMap.get(mermaid.mainWorkId);
  const featured = resolveIds(data, lay.featured);
  const logo = site.logo
    ? `<img src="${esc(ctx.url(site.logo))}" alt="${esc(site.logoAlt || site.siteName)}" width="1400" height="467">`
    : `<span class="home-logo__text">${esc(site.siteName)}</span>`;
  const seriesLogoHtml = seriesLogo(ctx);

  const body = `<section class="home-intro">
  <h1 class="home-logo">${logo}</h1>
  <p class="home-intro__sub">作家「${esc(site.authorName)}」の小説作品紹介サイト</p>
  <div class="home-intro__text">${paragraphs(site.intro)}</div>
</section>

<section class="home-feature theme-mermaid" aria-labelledby="home-feature-title">
  <div class="home-feature__visual${mermaid.mainVisual ? '' : ' series-hero__visual--placeholder'}"${visualPositionStyle(ctx)}>${when(mermaid.mainVisual, () => img(ctx, { src: mermaid.mainVisual, alt: mermaid.mainVisualAlt || '', width: 2000, height: 667 }))}</div>
  <div class="home-feature__body">
    <p class="home-feature__label">メイン連載</p>
    <h2 class="home-feature__title" id="home-feature-title">${seriesLogoHtml}</h2>
    ${when(mermaid.catchcopy, () => `<p class="home-feature__catch">${esc(mermaid.catchcopy)}</p>`)}
    ${when(main?.tagline, () => `<p class="home-feature__text">${esc(main.tagline)}</p>`)}
    <p class="button-row">
      <a class="button button--primary" href="${ctx.url('mermaid/')}">シリーズページへ</a>
      <a class="button" href="${ctx.url('mermaid/spinoffs/')}">スピンオフ一覧</a>
    </p>
  </div>
</section>

${when(featured.length, () => `<section class="home-section" aria-labelledby="featured-title">
  <h2 class="section-title" id="featured-title">おすすめ作品</h2>
  ${gallery(ctx, featured)}
</section>`)}

<section class="home-section home-other" aria-labelledby="other-title">
  <h2 class="section-title" id="other-title">その他の小説</h2>
  <p>『${esc(mermaid.title)}』とは別の、中編・短編小説を紹介しています。</p>
  <p class="button-row"><a class="button" href="${ctx.url('novels/')}">その他の小説を見る</a></p>
</section>`;

  return { path: '', html: layout(ctx, { section: 'home', mainClass: 'page-home', body }) };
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
  ${shareX(ctx, `『${mermaid.title}』 | ${data.site.siteName}`)}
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
    <p class="page-lead">『${esc(data.mermaid.title)}』とは関係のない、中編・短編などの小説です。</p>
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
  const about = site.about ?? {};
  const authorLinks = [];
  if (about.x) authorLinks.push({ name: 'X', url: about.x });
  for (const p of site.platforms ?? []) {
    for (const l of about.authorPages?.[p.id] ?? []) authorLinks.push({ name: p.name, url: l.url, label: l.label, platform: p });
  }
  const body = `<div class="container container--narrow">
  <header class="page-header">
    <h1 class="page-title">About</h1>
  </header>
  <section class="profile">
    ${when(about.icon, () => `<img class="profile__icon" src="${esc(ctx.url(about.icon))}" alt="${esc(site.authorName)}のアイコン" width="120" height="120">`)}
    <div class="profile__body">
      <p class="profile__label">作者</p>
      <h2 class="profile__name">${esc(site.authorName)}</h2>
      ${when(about.bio, () => `<div class="prose">${paragraphs(about.bio)}</div>`)}
    </div>
  </section>
  ${when(authorLinks.length, () => `<section class="prose-section">
    <h2 class="section-title">リンク</h2>
    <ul class="platform-links">
${authorLinks.map((l) => `      <li><a class="platform-link" href="${esc(l.url)}" target="_blank" rel="noopener">${platformIcon(ctx, l.platform)}${esc(l.name)}${when(l.label, () => `<span class="platform-link__label">${esc(l.label)}</span>`)}<span class="ext-icon" aria-hidden="true">↗</span><span class="visually-hidden">（外部サイトが新しいタブで開きます）</span></a></li>`).join('\n')}
    </ul>
  </section>`)}
  <section class="prose-section">
    <h2 class="section-title">このサイトについて</h2>
    <div class="prose">${paragraphs(site.intro)}</div>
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
    ${shareX(ctx, `『${work.title}』 | ${data.site.siteName}`)}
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
