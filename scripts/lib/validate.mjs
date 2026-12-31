// 管理データの簡易検証。errors があればビルドを中止する。
import fs from 'node:fs';
import path from 'node:path';
import { STATIC_DIR, TAG_CATEGORIES, workTagNames, readLinksOf, AWARD_KINDS, awardsOf, FEATURE_ITEM_TYPES, FEATURE_IMAGE_SHAPES, youtubeId, parseStart } from './data.mjs';
import { LIST_KEYS, LIST_CATEGORY, LIST_LABEL, ORDER_KEY, resolveListing } from '../../static/assets/js/order-core.mjs';

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const CATEGORIES = ['main', 'spinoff', 'other'];
const SERIES = ['mermaid'];
const WORK_FIELDS = new Set([
  'id', 'title', 'series', 'category', 'cover', 'coverAlt', 'ogImage', 'tagline', 'synopsis',
  'tags', 'length', 'status', 'links', 'related', 'readingGuide', 'readableWithoutMain',
  'spoilerWarning', 'description', 'listTags', 'mainPlatform', 'specialPage', 'awards', 'feature', 'versions', 'spinoffs', 'pvs',
]);
const VERSION_FIELDS = ['label', 'title', 'platform', 'url', 'cover', 'description', 'showOnCard'];
const FEATURE_ITEM_FIELDS = {
  work: ['type', 'workId'],
  external: ['type', 'title', 'url', 'description', 'image', 'imageAlt', 'imageShape', 'platform', 'siteName', 'action'],
  youtube: ['type', 'url', 'title', 'description', 'start'],
  version: ['type', 'label'],
  spinoffs: ['type'],
};
const AWARD_FIELDS = new Set(['contest', 'prize', 'kind', 'year', 'organizer', 'url', 'shortName']);
const LINK_FIELDS = new Set(['url', 'label', 'title', 'displayTitle', 'note', 'image', 'imageAlt', 'main']);
// 公開リポジトリ方針により掲載禁止のホスト（ムーンライトノベルズ等のR18サイト）
const FORBIDDEN_HOSTS = ['noc.syosetu.com', 'mnlt.syosetu.com', 'mid.syosetu.com', 'novel18.syosetu.com', 'xmypage.syosetu.com'];
const TEST_HOSTS = ['example.com', 'example.org', 'example.net'];

export function validate(data) {
  const errors = [];
  const warnings = [];
  const { site, mermaid, works, layout } = data;
  const platformIds = new Set((site.platforms ?? []).map((p) => p.id));

  const checkImage = (where, p) => {
    if (p == null || p === '') return;
    if (typeof p !== 'string') return errors.push(`${where}: 画像パスは文字列で指定してください`);
    if (/^[a-z]+:\/\//i.test(p) || p.startsWith('//')) {
      // 外部画像（作者の作品の掲載ページの画像・投稿サイトのfavicon）は https のURLで直接表示する
      if (!/^https:\/\//i.test(p)) return errors.push(`${where}: 外部画像は https:// のURLで指定してください (${p})`);
      return checkUrl(where, p);
    }
    if (p.startsWith('/')) return errors.push(`${where}: 画像パスは先頭の / なしで指定してください (${p})`);
    if (!fs.existsSync(path.join(STATIC_DIR, p))) errors.push(`${where}: 画像ファイルが存在しません: static/${p}`);
  };

  const checkUrl = (where, u) => {
    if (typeof u !== 'string' || !u) return errors.push(`${where}: URLがありません`);
    let url;
    try { url = new URL(u); } catch { return errors.push(`${where}: 不正なURLです (${u})`); }
    if (!['http:', 'https:'].includes(url.protocol)) return errors.push(`${where}: http(s) 以外のURLです (${u})`);
    if (url.protocol === 'http:') warnings.push(`${where}: https ではないURLです (${u})`);
    if (FORBIDDEN_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) {
      errors.push(`${where}: 掲載禁止のサイトへのリンクです (${u})`);
    }
    if (TEST_HOSTS.includes(url.hostname)) warnings.push(`${where}: テスト用URLです (${u})`);
  };

  const checkLinks = (where, links) => {
    if (links == null) return;
    if (typeof links !== 'object' || Array.isArray(links)) return errors.push(`${where}: links はオブジェクトで指定してください`);
    for (const [pid, list] of Object.entries(links)) {
      if (!platformIds.has(pid)) errors.push(`${where}: 未定義の投稿サイトID "${pid}"（data/site.json の platforms に追加してください）`);
      if (!Array.isArray(list)) { errors.push(`${where}.${pid}: 配列で指定してください`); continue; }
      list.forEach((l, i) => {
        const w = `${where}.${pid}[${i}]`;
        if (!l || typeof l !== 'object') return errors.push(`${w}: オブジェクトで指定してください`);
        checkUrl(w, l.url);
        checkImage(`${w}.image`, l.image);
        for (const k of Object.keys(l)) if (!LINK_FIELDS.has(k)) warnings.push(`${w}: 未知の項目 "${k}"`);
        if (l.main != null && typeof l.main !== 'boolean') errors.push(`${w}: main は true / false です`);
      });
      if (list.filter((l) => l?.main === true).length > 1) warnings.push(`${where}.${pid}: "main": true が複数あります（先に書かれたものを代表URLにします）`);
      // 同じサイトに複数のURLがある場合、カードで区別できるよう label（章・巻など）が必要
      if (list.length > 1 && list.some((l) => !l?.label)) warnings.push(`${where}.${pid}: 同じサイトに複数のURLがあります。カードで区別できるよう各リンクに label を付けてください`);
    }
  };

  // 受賞歴・実績（works.json の awards）。名称・URL は作者の提供どおりに登録し、検証で書き換えない
  const checkAwards = (where, w) => {
    if (w.awards == null) return;
    if (!Array.isArray(w.awards)) return errors.push(`${where}: awards は配列で指定してください`);
    const seen = new Set();
    w.awards.forEach((a, i) => {
      const at = `${where} awards[${i}]`;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return errors.push(`${at}: オブジェクトで指定してください`);
      for (const k of ['contest', 'prize']) {
        if (typeof a[k] !== 'string' || !a[k].trim()) errors.push(`${at}: ${k === 'contest' ? 'コンテスト・文学賞の正式名称 (contest)' : '賞の名称 (prize)'} は必須です`);
      }
      if (a.kind != null && !AWARD_KINDS.includes(a.kind)) errors.push(`${at}: kind は ${AWARD_KINDS.join(' / ')} のいずれかです（省略時は award＝受賞）`);
      if (a.year != null && !(Number.isInteger(a.year) && a.year >= 1900 && a.year <= 2100)) errors.push(`${at}: year は西暦の数値です（例：2026）`);
      for (const k of ['organizer', 'shortName']) if (a[k] != null && (typeof a[k] !== 'string' || !a[k].trim())) errors.push(`${at}: ${k} は文字列です（不要なら項目ごと省略）`);
      if (a.url != null) checkUrl(`${at} url`, a.url);
      for (const k of Object.keys(a)) if (!AWARD_FIELDS.has(k)) warnings.push(`${at}: 未知の項目 "${k}"（綴りを確認してください）`);
      const key = [a.contest, a.prize, a.year ?? ''].map((x) => String(x ?? '').trim()).join('\u0000');
      if (seen.has(key)) errors.push(`${at}: 同じ受賞歴が重複しています（${a.contest} ${a.prize}${a.year ? ` ${a.year}年` : ''}）`);
      seen.add(key);
    });
    // 表示・共有・受賞作品の判定（検索の「受賞作品」）はすべて data.mjs の awardsOf() / isAwarded() で受賞歴から行う。
    // 表示できない受賞歴（必須項目の欠け）があると、表示と判定の対象から外れるため知らせる（上のエラーで中止される）
    if (awardsOf(w).length !== w.awards.length) warnings.push(`${where}: 表示・検索の対象にならない受賞歴があります（contest・prize を確認してください）`);
  };

  // 特集ページの関連コンテンツ（works.json の feature）。作品IDの参照は works.json 読み込み後に確認する（下の featureRefs）
  const featureRefs = [];
  const checkFeature = (where, w) => {
    if (w.feature == null) return;
    if (typeof w.feature !== 'object' || Array.isArray(w.feature)) return errors.push(`${where}: feature はオブジェクトで指定してください`);
    for (const k of Object.keys(w.feature)) if (k !== 'sections') warnings.push(`${where} feature: 未知の項目 "${k}"`);
    if (w.specialPage !== true) warnings.push(`${where}: feature がありますが specialPage が true ではないため、特集ページは公開されません`);
    const secs = w.feature.sections;
    if (secs == null) return;
    if (!Array.isArray(secs)) return errors.push(`${where} feature.sections は配列で指定してください`);
    secs.forEach((sec, si) => {
      const ws = `${where} feature.sections[${si}]`;
      if (!sec || typeof sec !== 'object') return errors.push(`${ws}: オブジェクトで指定してください`);
      if (typeof sec.title !== 'string' || !sec.title.trim()) errors.push(`${ws}: 見出し (title) は必須です`);
      for (const k of Object.keys(sec)) if (!['title', 'items'].includes(k)) warnings.push(`${ws}: 未知の項目 "${k}"`);
      if (!Array.isArray(sec.items)) return errors.push(`${ws}: items は配列で指定してください`);
      if (!sec.items.length) warnings.push(`${ws}: 中身がないため、見出し「${sec.title}」は表示されません`);
      sec.items.forEach((it, ii) => {
        const wi = `${ws}.items[${ii}]`;
        if (!it || typeof it !== 'object') return errors.push(`${wi}: オブジェクトで指定してください`);
        if (!FEATURE_ITEM_TYPES.includes(it.type)) return errors.push(`${wi}: type は ${FEATURE_ITEM_TYPES.join(' / ')} のいずれかです`);
        for (const k of Object.keys(it)) if (!FEATURE_ITEM_FIELDS[it.type].includes(k)) warnings.push(`${wi}: 未知の項目 "${k}"（type "${it.type}"）`);
        if (it.type === 'work') {
          if (typeof it.workId !== 'string' || !it.workId) errors.push(`${wi}: workId（作品ID）は必須です`);
          else featureRefs.push({ wi, self: w.id, id: it.workId });
        } else if (it.type === 'version') {
          const labels = (Array.isArray(w.versions) ? w.versions : []).map((v) => v?.label);
          if (typeof it.label !== 'string' || !it.label) errors.push(`${wi}: label（別バージョンの区別名）は必須です`);
          else if (!labels.includes(it.label)) errors.push(`${wi}: 作品の versions に label「${it.label}」の別バージョンがありません`);
        } else if (it.type === 'spinoffs') {
          // 作品の spinoffs に登録したスピンオフ（未登録の間は見出しごと表示しない。仮の作品は登録しない）
        } else if (it.type === 'external') {
          if (typeof it.title !== 'string' || !it.title.trim()) errors.push(`${wi}: title（表示タイトル）は必須です`);
          checkUrl(`${wi} url`, it.url);
          if (it.platform != null && !platformIds.has(it.platform)) errors.push(`${wi}: 未定義の投稿サイトID "${it.platform}"`);
          for (const k of ['description', 'siteName', 'action', 'imageAlt']) if (it[k] != null && typeof it[k] !== 'string') errors.push(`${wi}: ${k} は文字列で指定してください`);
          checkImage(`${wi} image`, it.image);
          if (it.imageShape != null && !FEATURE_IMAGE_SHAPES.includes(it.imageShape)) errors.push(`${wi}: imageShape は ${FEATURE_IMAGE_SHAPES.join(' / ')} のいずれかです`);
          if (it.imageShape != null && !it.image) warnings.push(`${wi}: image がないため imageShape は使われません`);
        } else {
          checkUrl(`${wi} url`, it.url);
          if (typeof it.url === 'string' && !youtubeId(it.url)) errors.push(`${wi}: YouTube の動画URLではないか、動画IDを読み取れません (${it.url})`);
          if (it.start != null && parseStart(it.start) == null) errors.push(`${wi}: start（再生開始時間）は秒の数値か "1:23:45" 形式で指定してください`);
        }
      });
    });
  };

  // 作品の別バージョン（works.json の versions。声劇台本版など）
  const checkVersions = (where, w) => {
    if (w.versions == null) return;
    if (!Array.isArray(w.versions)) return errors.push(`${where}: versions は配列で指定してください`);
    const seen = new Set();
    w.versions.forEach((v, i) => {
      const wv = `${where} versions[${i}]`;
      if (!v || typeof v !== 'object') return errors.push(`${wv}: オブジェクトで指定してください`);
      for (const k of Object.keys(v)) if (!VERSION_FIELDS.includes(k)) warnings.push(`${wv}: 未知の項目 "${k}"`);
      if (typeof v.label !== 'string' || !v.label.trim()) errors.push(`${wv}: label（区別名。例：声劇台本版）は必須です`);
      else if (seen.has(v.label)) errors.push(`${wv}: label「${v.label}」が重複しています`);
      else seen.add(v.label);
      if (v.title != null && (typeof v.title !== 'string' || !v.title.trim())) errors.push(`${wv}: title は文字列で指定してください`);
      if (v.description != null && typeof v.description !== 'string') errors.push(`${wv}: description は文字列で指定してください`);
      if (!platformIds.has(v.platform)) errors.push(`${wv}: platform（投稿サイトID）が未定義です (${v.platform})`);
      checkUrl(`${wv} url`, v.url);
      checkImage(`${wv} cover`, v.cover);
      if (v.showOnCard != null && typeof v.showOnCard !== 'boolean') errors.push(`${wv}: showOnCard は true / false で指定してください`);
      const dup = Object.values(w.links ?? {}).flat().some((l) => l?.url && l.url === v.url);
      if (dup) errors.push(`${wv}: 通常版の links と同じURLです（別バージョンは versions だけに登録してください）`);
    });
  };

  /** 特集ページの関連コンテンツに指定の type の項目があるか */
function featureSectionsHas(w, type) {
  return (w.feature?.sections ?? []).some((sec) => (sec?.items ?? []).some((it) => it?.type === type));
}

// --- site.json ---
  if (!site.siteName) errors.push('site.json: siteName は必須です');
  if (!site.authorName) errors.push('site.json: author.name は必須です');
  try { new URL(site.siteUrl); } catch { errors.push(`site.json: siteUrl が不正です`); }
  checkImage('site.json logo', site.logo);
  checkImage('site.json headerLogo', site.headerLogo);
  checkImage('site.json ogImage', site.ogImage);
  if (!site.ogImage) warnings.push('site.json: 共通OGP画像 (ogImage) が未設定です');
  const seenP = new Set();
  for (const p of site.platforms ?? []) {
    if (!p.id || !p.name) errors.push('site.json platforms: id と name は必須です');
    if (seenP.has(p.id)) errors.push(`site.json platforms: ID重複 "${p.id}"`);
    checkImage(`site.json platforms (${p.id}) icon`, p.icon);
    seenP.add(p.id);
  }
  // 作者プロフィール（トップページ・About で共通）
  const author = site.author ?? {};
  checkImage('site.json author.icon', author.icon);
  if (author.x) checkUrl('site.json author.x', author.x);
  if (author.accounts != null && !Array.isArray(author.accounts)) errors.push('site.json author.accounts は配列です');
  const seenA = new Set();
  for (const a of Array.isArray(author.accounts) ? author.accounts : []) {
    if (!seenP.has(a?.platform)) errors.push(`site.json author.accounts: 未定義の投稿サイトID "${a?.platform}"`);
    if (seenA.has(a?.platform)) errors.push(`site.json author.accounts: 投稿サイト "${a?.platform}" が重複しています`);
    seenA.add(a?.platform);
    if (a?.url) checkUrl(`site.json author.accounts (${a.platform})`, a.url);
  }

  // --- works.json ---
  const ids = new Set();
  works.forEach((w, i) => {
    const where = `works.json [${i}]${w?.id ? ` (${w.id})` : ''}`;
    if (!w || typeof w !== 'object') return errors.push(`${where}: オブジェクトではありません`);
    if (!w.id) errors.push(`${where}: id は必須です`);
    else {
      if (!ID_RE.test(w.id)) errors.push(`${where}: id は半角英小文字・数字・ハイフンのみ使用できます`);
      if (ids.has(w.id)) errors.push(`${where}: 作品IDが重複しています "${w.id}"`);
      ids.add(w.id);
    }
    if (!w.title) errors.push(`${where}: title は必須です`);
    if (!CATEGORIES.includes(w.category)) errors.push(`${where}: category は ${CATEGORIES.join(' / ')} のいずれかです`);
    if (w.series != null && !SERIES.includes(w.series)) errors.push(`${where}: 未知のシリーズ "${w.series}"`);
    if ((w.category === 'spinoff' || w.category === 'main') && w.series !== 'mermaid') {
      errors.push(`${where}: category "${w.category}" の作品は series: "mermaid" を指定してください`);
    }
    if (!w.tagline) warnings.push(`${where}: 一行紹介文 (tagline) が未設定です`);
    if (w.tags != null && !(Array.isArray(w.tags) && w.tags.every((t) => typeof t === 'string'))) errors.push(`${where}: tags は文字列の配列です`);
    if (w.related != null && !Array.isArray(w.related)) errors.push(`${where}: related は作品IDの配列です`);
    if (w.readableWithoutMain != null && typeof w.readableWithoutMain !== 'boolean') errors.push(`${where}: readableWithoutMain は true / false です`);
    checkImage(`${where} cover`, w.cover);
    // リンクカード画像は作者が用意して static/ に保存した画像だけ（Caita の表紙など外部の画像は使わない。作者の指定）
    if (typeof w.ogImage === 'string' && /^([a-z]+:)?\/\//i.test(w.ogImage)) errors.push(`${where} ogImage: リンクカード画像は static/images/ogp/ に保存した画像のパスで指定してください（外部の画像URLは使えません）`);
    else checkImage(`${where} ogImage`, w.ogImage);
    checkLinks(`${where} links`, w.links);
    // 一覧カードのリンク（メインの投稿サイト・特集ページ）
    if (w.mainPlatform != null) {
      if (!platformIds.has(w.mainPlatform)) errors.push(`${where}: mainPlatform "${w.mainPlatform}" は data/site.json の platforms にありません`);
      else if (!(w.links?.[w.mainPlatform] ?? []).length) warnings.push(`${where}: mainPlatform "${w.mainPlatform}" のURLが links にありません（既定の順でメインの投稿サイトを選びます）`);
    }
    if (w.specialPage != null) {
      if (w.category === 'main') warnings.push(`${where}: 本編の specialPage は使われません（本編ページは mermaid/ です）`);
      else if (w.specialPage === true) { /* サイト内に特集ページ works/{id}/ を生成 */ }
      else if (typeof w.specialPage === 'string') checkUrl(`${where} specialPage`, w.specialPage);
      else if (w.specialPage !== false) errors.push(`${where}: specialPage は true（サイト内に特集ページを作る）か、外部の特集ページのURLです`);
    }
    if (w.category !== 'main' && !readLinksOf(data, w).main) {
      warnings.push(`${where}: 投稿サイトのURLが1件も登録されていません（カードはリンクなしで表示されます）`);
    }
    checkAwards(where, w);
    checkVersions(where, w);
    checkFeature(where, w);
    // 作品PV（YouTube 動画の URL、または { url, title, description, start } の配列）
    if (w.pvs != null) {
      if (!Array.isArray(w.pvs)) errors.push(`${where} pvs: 配列で指定してください`);
      else w.pvs.forEach((v, i) => {
        const pi = `${where} pvs[${i}]`;
        const it = typeof v === 'string' ? { url: v } : v;
        if (!it || typeof it !== 'object') return errors.push(`${pi}: URL の文字列か { "url": … } で指定してください`);
        for (const k of Object.keys(it)) if (!['url', 'title', 'description', 'start'].includes(k)) warnings.push(`${pi}: 未知の項目 "${k}"`);
        checkUrl(`${pi} url`, it.url);
        if (typeof it.url === 'string' && !youtubeId(it.url)) errors.push(`${pi}: YouTube の動画URLではないか、動画IDを読み取れません (${it.url})`);
        if (it.start != null && parseStart(it.start) == null) errors.push(`${pi}: start（再生開始時間）は秒の数値か "1:23:45" 形式で指定してください`);
      });
    }
    for (const k of Object.keys(w)) if (!WORK_FIELDS.has(k)) warnings.push(`${where}: 未知の項目 "${k}"（綴りを確認してください）`);
  });

  // 特集ページの関連作品：works.json に登録済み（＝公開中）の作品だけを参照できる。カードとして表示するだけなので、相互参照しても繰り返し表示にはならない
  for (const r of featureRefs) {
    if (!ids.has(r.id)) errors.push(`${r.wi}: 存在しない作品ID "${r.id}"（works.json に登録された作品だけを指定できます）`);
    else if (r.id === r.self) warnings.push(`${r.wi}: 特集ページの作品自身を関連作品にしています`);
  }

  // スピンオフの関連付け（親作品の spinoffs。関係はここだけで管理し、スピンオフ側には登録しない）
  const spinoffParent = new Map();
  works.forEach((w) => {
    if (w.spinoffs == null) return;
    const where = `works.json (${w.id}) spinoffs`;
    if (!Array.isArray(w.spinoffs)) return errors.push(`${where}: 作品IDの配列で指定してください`);
    if (w.category === 'main') errors.push(`${where}: 『人魚と姫』のスピンオフは category "spinoff" で管理します（spinoffs は使いません）`);
    const seen = new Set();
    w.spinoffs.forEach((sid) => {
      if (seen.has(sid)) return errors.push(`${where}: 作品ID "${sid}" が重複しています`);
      seen.add(sid);
      const child = works.find((x) => x.id === sid);
      if (!child) return errors.push(`${where}: 存在しない作品ID "${sid}"（works.json に登録された作品だけを指定できます）`);
      if (sid === w.id) return errors.push(`${where}: 自分自身はスピンオフにできません`);
      if (child.category === 'main' || (child.category === 'spinoff' && child.series)) errors.push(`${where}: "${sid}" は『人魚と姫』の作品です（シリーズの所属で自動的に関連付けられます）`);
      if (spinoffParent.has(sid)) errors.push(`${where}: "${sid}" はすでに "${spinoffParent.get(sid)}" のスピンオフです（親作品は1つだけ）`);
      else spinoffParent.set(sid, w.id);
    });
  });
  works.forEach((w) => {
    if (w.spinoffs?.length && w.specialPage === true && !featureSectionsHas(w, 'spinoffs')) warnings.push(`works.json (${w.id}): spinoffs がありますが、特集ページの feature.sections に { "type": "spinoffs" } がないため特集ページには表示されません`);
  });
  works.forEach((w) => {
    (w.related ?? []).forEach((rid) => {
      if (!ids.has(rid)) errors.push(`works.json (${w.id}) related: 存在しない作品ID "${rid}"`);
      if (rid === w.id) warnings.push(`works.json (${w.id}) related: 自分自身を参照しています`);
    });
  });

  // --- mermaid.json ---
  if (!mermaid.title) errors.push('mermaid.json: title は必須です');
  const main = works.find((w) => w.id === mermaid.mainWorkId);
  if (!main) errors.push(`mermaid.json: mainWorkId "${mermaid.mainWorkId}" の作品が works.json にありません`);
  else if (main.category !== 'main') errors.push(`mermaid.json: mainWorkId の作品は category "main" にしてください`);
  if (works.filter((w) => w.category === 'main').length > 1) errors.push('works.json: category "main" の作品は1つだけにしてください');
  for (const k of ['logo', 'mainVisual', 'mainVisualSp', 'ogImage']) checkImage(`mermaid.json ${k}`, mermaid[k]);
  if (mermaid.logoPositionSp != null && !/^\d+(\.\d+)?%$/.test(String(mermaid.logoPositionSp))) {
    errors.push(`mermaid.json logoPositionSp: "33%" のように % で指定してください`);
  }
  if (mermaid.homeTags != null) {
    if (!Array.isArray(mermaid.homeTags) || mermaid.homeTags.some((t) => typeof t !== 'string')) errors.push('mermaid.json homeTags は文字列の配列です');
    else {
      const mainTags = workTagNames(data.workMap.get(mermaid.mainWorkId));
      for (const t of mermaid.homeTags) if (!mainTags.includes(t)) warnings.push(`mermaid.json homeTags の "${t}" が本編のタグにありません`);
    }
  }
  // タグの並び順（data/tags.json の order。掲載順マネージャーの「コピー」タブ用）
  {
    const seen = new Set();
    for (const [gi, g] of (data.tagOrder ?? []).entries()) {
      if (!g || typeof g.label !== 'string' || !g.label) errors.push(`tags.json order[${gi}]: label（グループ名）は必須です`);
      if (!Array.isArray(g?.tags)) { errors.push(`tags.json order[${gi}]: tags はタグ名の配列です`); continue; }
      for (const t of g.tags) {
        if (seen.has(t)) errors.push(`tags.json order: "${t}" が複数のグループにあります`);
        seen.add(t);
        if (!data.tagMap?.has(t)) warnings.push(`tags.json order: "${t}" は tags（配色分類）に登録されていません`);
      }
    }
    const missing = [...(data.tagMap?.keys() ?? [])].filter((t) => !seen.has(t));
    if ((data.tagOrder ?? []).length && missing.length) warnings.push(`tags.json order に並び順が未登録のタグ（「コピー」タブでは末尾の「その他」に表示）: ${missing.join('、')}`);
  }

  // タグの配色カテゴリ（data/tags.json）
  for (const [tag, c] of data.tagMap ?? []) {
    if (!TAG_CATEGORIES.includes(c)) errors.push(`tags.json "${tag}": "${c}" は使えません（${TAG_CATEGORIES.join(' / ')} のいずれか）`);
  }
  const unclassified = new Set();
  for (const w of works) {
    for (const t of workTagNames(w)) if (!data.tagMap?.has(t)) unclassified.add(t);
    if (w?.listTags != null) {
      if (!Array.isArray(w.listTags) || w.listTags.some((t) => typeof t !== 'string')) {
        errors.push(`works.json ${w.id}: listTags は文字列の配列で指定してください`);
      } else {
        const all = workTagNames(w);
        for (const t of w.listTags) if (!all.includes(t)) warnings.push(`works.json ${w.id}: listTags の "${t}" が tags / length / status にありません`);
      }
    }
  }
  if (unclassified.size) warnings.push(`未分類のタグ（共通色で表示。data/tags.json に分類を登録してください）: ${[...unclassified].join('、')}`);
  if (mermaid.mainVisualPosition != null) {
    const allowed = ['large', 'compact', 'compactPc', 'mobile', 'home'];
    for (const [k, val] of Object.entries(mermaid.mainVisualPosition)) {
      if (!allowed.includes(k)) errors.push(`mermaid.json mainVisualPosition: 未知の項目 "${k}"（${allowed.join(' / ')}）`);
      else if (!/^-?\d+(\.\d+)?%\s+-?\d+(\.\d+)?%$/.test(String(val))) errors.push(`mermaid.json mainVisualPosition.${k}: "横% 縦%" の形式で指定してください（例 "50% 22%"）`);
    }
  }

  // --- layout.json ---
  const ref = (where, id) => { if (!ids.has(id)) errors.push(`${where}: 存在しない作品ID "${id}"`); };
  if (!Array.isArray(layout.featured)) errors.push('layout.json: featured は配列です');
  (layout.featured ?? []).forEach((id) => ref('layout.json featured', id));
  if (new Set(layout.featured ?? []).size !== (layout.featured ?? []).length) warnings.push('layout.json featured: 同じ作品が重複しています');

  // トップページ「その他の小説」のピックアップ（作者が指定した順に表示。自動選出しない）
  if (layout.homePickups != null && !Array.isArray(layout.homePickups)) errors.push('layout.json: homePickups は配列です');
  for (const id of Array.isArray(layout.homePickups) ? layout.homePickups : []) {
    ref('layout.json homePickups', id);
    const w = data.workMap.get(id);
    if (w && !['other', 'spinoff'].includes(w.category)) warnings.push(`layout.json homePickups: "${id}" は「その他の小説」「スピンオフ」の作品ではありません（本編はトップのメイン連載カードで紹介します）`);
  }
  if (Array.isArray(layout.homePickups) && new Set(layout.homePickups).size !== layout.homePickups.length) warnings.push('layout.json homePickups: 同じ作品が重複しています');

  // 一覧ページ（スピンオフ・その他の小説）：「すべて」の掲載順（*Order）とグループ（*Groups）。
  // 1つの作品が複数のグループに所属するのは正常な仕様。通常グループに入っていない作品は警告し、公開画面では「その他」に表示する
  const groupIds = new Set();
  for (const key of LIST_KEYS) {
    const okey = ORDER_KEY[key];
    const cat = LIST_CATEGORY[key];
    const label = LIST_LABEL[key];
    const order = layout[okey] ?? [];
    if (!Array.isArray(order)) errors.push(`layout.json: ${okey} は配列です`);
    else {
      order.forEach((id) => {
        ref(`layout.json ${okey}`, id);
        const w = data.workMap.get(id);
        if (w && w.category !== cat) errors.push(`layout.json ${okey}: "${id}" は${label}（${cat}）の作品ではありません`);
      });
      if (new Set(order).size !== order.length) errors.push(`layout.json ${okey}: 同じ作品が重複しています`);
      for (const w of works) {
        if (w.category === cat && !order.includes(w.id)) warnings.push(`layout.json ${okey}: 作品 "${w.id}" が「すべて」の掲載順にありません（${label}一覧の末尾に表示します。掲載位置を指定してください）`);
      }
    }
    const groups = layout[key] ?? [];
    if (!Array.isArray(groups)) { errors.push(`layout.json: ${key} は配列です`); continue; }
    let unCount = 0;
    groups.forEach((g, i) => {
      const where = `layout.json ${key}[${i}]${g?.id ? ` (${g.id})` : ''}`;
      if (!g || typeof g !== 'object') return errors.push(`${where}: グループの形式ではありません`);
      if (!g.id) errors.push(`${where}: id は必須です`);
      else if (!ID_RE.test(g.id)) errors.push(`${where}: id は半角英小文字・数字・ハイフンのみ使用できます`);
      else if (groupIds.has(g.id)) errors.push(`${where}: グループIDが重複しています`);
      groupIds.add(g.id);
      if (typeof g.title !== 'string' || !g.title.trim()) errors.push(`${where}: title（タブに表示するグループ名）は必須です`);
      if (g.unassigned != null && typeof g.unassigned !== 'boolean') errors.push(`${where}: unassigned は true / false です`);
      if (g.unassigned === true) {
        unCount++;
        if (g.works != null) warnings.push(`${where}: 「その他」（unassigned）のグループの works は使いません（通常グループに入っていない作品を自動で表示します）`);
        return;
      }
      if (!Array.isArray(g.works)) return errors.push(`${where}: works は配列です`);
      if (new Set(g.works).size !== g.works.length) errors.push(`${where}: 同じグループ内で同じ作品が重複しています`);
      g.works.forEach((id) => {
        ref(where, id);
        const w = data.workMap.get(id);
        if (w && w.category !== cat) errors.push(`${where}: "${id}" は${label}（${cat}）の作品ではありません`);
      });
    });
    if (unCount > 1) errors.push(`layout.json ${key}: 「その他」（unassigned）のグループは1つだけにしてください`);
    if (Array.isArray(order)) {
      for (const id of resolveListing(layout, key, works).unassigned) {
        warnings.push(`作品 "${id}" は${label}一覧のどの通常グループにも入っていません（「すべて」と「その他」に表示します）`);
      }
    }
  }

  return { errors, warnings };
}

export function report({ errors, warnings }) {
  for (const w of warnings) console.warn(`  [警告] ${w}`);
  for (const e of errors) console.error(`  [エラー] ${e}`);
  console.log(`検証結果: エラー ${errors.length} 件 / 警告 ${warnings.length} 件`);
}
